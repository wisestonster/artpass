#!/usr/bin/env node
// Persistent local chain: `hardhat node` + a transaction journal on disk.
//
// `hardhat node` keeps chain state in memory only, so every restart (or
// machine reboot) used to wipe the deployed ArtworkRegistry and every tx
// the app's database still points at.
// (Same script as jervisbox/contracts/scripts/persistent-node.js.)
//
// This wrapper fixes that without swapping the toolchain:
//   - While running, every new block's signed transactions + timestamp are
//     appended to chain-data/journal.jsonl.
//   - On start, a fresh `hardhat node` is booted with the journal's genesis
//     timestamp, and every journaled block is re-mined with its original
//     txs and timestamp. Signed txs replay byte-for-byte, so tx hashes,
//     contract addresses, block numbers and block timestamps all come back
//     identical — tx hashes stored in the app's DB keep resolving.
//
// Usage:
//   node scripts/persistent-node.js                    run (what systemd calls)
//   node scripts/persistent-node.js --sync-only <url>  journal an already-running
//                                                      node once, then exit
// Env: PORT (default 8546), CHAIN_JOURNAL (default ../chain-data/journal.jsonl)
//
// To deliberately start from an empty chain: stop the service, move the
// journal file away, start it again, then `npm run dev:deploy`.

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { Transaction, Signature } = require('ethers');

const ROOT = path.join(__dirname, '..');
const PORT = Number(process.env.PORT || 8546);
const JOURNAL = process.env.CHAIN_JOURNAL || path.join(ROOT, 'chain-data', 'journal.jsonl');
const POLL_MS = 1000;

// ---------- JSON-RPC ----------
async function rpc(url, method, params = []) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  const body = await res.json();
  if (body.error) throw new Error(`${method}: ${body.error.message}`);
  return body.result;
}

// ---------- journal file ----------
function readJournal() {
  if (!fs.existsSync(JOURNAL)) return { genesis: null, blocks: [] };
  let genesis = null;
  const blocks = [];
  const lines = fs.readFileSync(JOURNAL, 'utf8').split('\n').filter(Boolean);
  lines.forEach((line, i) => {
    let entry;
    try {
      entry = JSON.parse(line);
    } catch (e) {
      // A torn final line (power loss mid-append) is recoverable: drop it.
      if (i === lines.length - 1) {
        console.warn(`[journal] ignoring truncated last line ${i + 1}`);
        return;
      }
      throw new Error(`journal line ${i + 1} is corrupt: ${e.message}`);
    }
    if (entry.type === 'genesis') genesis = entry;
    else if (entry.type === 'block') blocks.push(entry);
  });
  return { genesis, blocks };
}

function appendJournal(entries) {
  if (!entries.length) return;
  fs.mkdirSync(path.dirname(JOURNAL), { recursive: true });
  const fd = fs.openSync(JOURNAL, 'a');
  try {
    fs.writeSync(fd, entries.map((e) => JSON.stringify(e)).join('\n') + '\n');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

// Rebuild the exact signed raw bytes of a tx from its RPC representation.
// Checked against the original hash so a lossy rebuild can never be journaled.
function rawFromRpcTx(tx) {
  const type = Number(tx.type);
  const fields = {
    type,
    to: tx.to,
    nonce: Number(tx.nonce),
    gasLimit: tx.gas,
    data: tx.input,
    value: tx.value,
    chainId: tx.chainId,
  };
  if (type === 2) {
    fields.maxFeePerGas = tx.maxFeePerGas;
    fields.maxPriorityFeePerGas = tx.maxPriorityFeePerGas;
  } else {
    fields.gasPrice = tx.gasPrice;
  }
  if (type === 1 || type === 2) fields.accessList = tx.accessList || [];
  const v = tx.yParity != null && type !== 0 ? 27 + Number(tx.yParity) : tx.v;
  fields.signature = Signature.from({ r: tx.r, s: tx.s, v });
  const rebuilt = Transaction.from(fields);
  if (rebuilt.hash !== tx.hash) {
    throw new Error(`cannot rebuild raw tx ${tx.hash} (got ${rebuilt.hash}) — refusing to journal it`);
  }
  return rebuilt.serialized;
}

// Append every block newer than what the journal already holds.
let lastJournaled = null; // block number, or -1 when only genesis is written
async function syncJournal(url) {
  if (lastJournaled === null) {
    const { genesis, blocks } = readJournal();
    if (!genesis) {
      const g = await rpc(url, 'eth_getBlockByNumber', ['0x0', false]);
      appendJournal([{ type: 'genesis', timestamp: Number(g.timestamp), hash: g.hash }]);
      lastJournaled = 0;
    } else {
      lastJournaled = blocks.length ? blocks[blocks.length - 1].number : 0;
    }
  }
  const head = Number(await rpc(url, 'eth_blockNumber'));
  const entries = [];
  for (let n = lastJournaled + 1; n <= head; n++) {
    const b = await rpc(url, 'eth_getBlockByNumber', ['0x' + n.toString(16), true]);
    entries.push({
      type: 'block',
      number: n,
      timestamp: Number(b.timestamp),
      hash: b.hash,
      txs: b.transactions.map(rawFromRpcTx),
    });
  }
  appendJournal(entries);
  if (entries.length) lastJournaled = head;
  return entries.length;
}

// ---------- replay ----------
async function replay(url, { genesis, blocks }) {
  const g = await rpc(url, 'eth_getBlockByNumber', ['0x0', false]);
  if (Number(g.timestamp) !== genesis.timestamp) {
    throw new Error(`genesis timestamp mismatch (node ${Number(g.timestamp)}, journal ${genesis.timestamp})`);
  }
  if (!blocks.length) return;

  await rpc(url, 'evm_setAutomine', [false]);
  for (const b of blocks) {
    const expected = Number(await rpc(url, 'eth_blockNumber')) + 1;
    if (b.number !== expected) throw new Error(`journal gap: expected block ${expected}, found ${b.number}`);
    for (const raw of b.txs) await rpc(url, 'eth_sendRawTransaction', [raw]);
    await rpc(url, 'evm_mine', [b.timestamp]);
    const mined = await rpc(url, 'eth_getBlockByNumber', ['0x' + b.number.toString(16), false]);
    if (mined.transactions.length !== b.txs.length) {
      throw new Error(`block ${b.number}: replayed ${mined.transactions.length} of ${b.txs.length} txs`);
    }
  }
  await rpc(url, 'evm_setAutomine', [true]);

  // Blocks mined from here on should carry real wall-clock time, not
  // "genesis + uptime" (which is what initialDate would otherwise give).
  const last = blocks[blocks.length - 1].timestamp;
  const now = Math.floor(Date.now() / 1000);
  await rpc(url, 'evm_setNextBlockTimestamp', [Math.max(now, last + 1)]);

  const tail = blocks[blocks.length - 1];
  const head = await rpc(url, 'eth_getBlockByNumber', ['0x' + tail.number.toString(16), false]);
  console.log(
    `[replay] restored ${blocks.length} blocks, head #${tail.number}` +
      (head.hash === tail.hash ? ' (block hash identical)' : ` (block hash differs: ${head.hash} vs ${tail.hash})`)
  );
}

async function waitForNode(url, child) {
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw new Error(`hardhat node exited early (code ${child.exitCode})`);
    try {
      await rpc(url, 'eth_chainId');
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error('hardhat node did not come up within 60s');
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--sync-only') {
    const url = args[1] || `http://127.0.0.1:${PORT}`;
    const n = await syncJournal(url);
    console.log(`[journal] ${JOURNAL}: +${n} blocks (head #${lastJournaled})`);
    return;
  }

  const journal = readJournal();
  const env = { ...process.env };
  if (journal.genesis) env.CHAIN_GENESIS_TIMESTAMP = String(journal.genesis.timestamp);

  const child = spawn(path.join(ROOT, 'node_modules', '.bin', 'hardhat'), ['node', '--port', String(PORT)], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  child.on('exit', (code, signal) => {
    console.error(`[persistent-node] hardhat node exited (code ${code}, signal ${signal})`);
    process.exit(code || 1);
  });

  const url = `http://127.0.0.1:${PORT}`;
  try {
    await waitForNode(url, child);
    if (journal.genesis) await replay(url, journal);
    await syncJournal(url); // writes genesis on a brand-new chain
  } catch (e) {
    // Never keep running (and journaling) on top of a chain that diverged
    // from the journal — exit and let systemd retry; the journal is untouched.
    console.error(`[persistent-node] startup failed: ${e.message}`);
    child.kill('SIGTERM');
    process.exitCode = 1;
    return;
  }
  console.log(`[persistent-node] ready on ${url}, journaling to ${JOURNAL}`);

  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await syncJournal(url);
    } catch (e) {
      console.error(`[journal] sync failed: ${e.message}`);
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(tick, POLL_MS);

  const shutdown = async (sig) => {
    clearInterval(timer);
    while (busy) await new Promise((r) => setTimeout(r, 50));
    try {
      await syncJournal(url); // catch anything mined since the last poll
    } catch (e) {
      console.error(`[journal] final sync failed: ${e.message}`);
    }
    child.removeAllListeners('exit');
    child.kill(sig);
    process.exit(0);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
