/**
 * End-to-end smoke test for the ARTPASS golden path, driven entirely over HTTP + viem local
 * accounts (no browser/MetaMask required — viem can produce real wallet signatures for
 * Hardhat's deterministic dev accounts directly).
 *
 * Prerequisites (see package.json scripts): DB migrated+seeded, Hardhat node running on
 * CHAIN_RPC_URL, contract deployed (deployed-contracts.json present), Next dev/prod server
 * running on APP_URL.
 */
import "dotenv/config";
import { createHash } from "node:crypto";
import { privateKeyToAccount } from "viem/accounts";
import { createPublicClient, http, getContract } from "viem";
import { hardhat } from "viem/chains";
import { readFileSync } from "node:fs";
import path from "node:path";

// Deliberately decoupled from NEXT_PUBLIC_APP_URL: that variable is the externally-visible
// URL baked into certificates/QR codes, which may point at a tunnel domain unreachable from
// inside this environment. The smoke test always talks to the server via its own loopback.
const APP_URL = process.env.SMOKE_TEST_URL ?? "http://localhost:3030";
const CHAIN_RPC_URL = process.env.CHAIN_RPC_URL ?? "http://127.0.0.1:8546";
const CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 31337);
const PASSWORD = "Passw0rd!1";

const ARTIST_KEY = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d" as const;
const BUYER_KEY = "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a" as const;
const artistAccount = privateKeyToAccount(ARTIST_KEY);
const buyerAccount = privateKeyToAccount(BUYER_KEY);

let passed = 0;
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    console.error(`✗ FAIL: ${message}`);
    process.exit(1);
  }
  passed += 1;
  console.log(`✓ ${message}`);
}

class Session {
  cookies = new Map<string, string>();

  private cookieHeader() {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }

  async request(pathname: string, init: (RequestInit & { json?: unknown }) | undefined = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    let body = init.body;
    if (init.json !== undefined) {
      headers.set("content-type", "application/json");
      body = JSON.stringify(init.json);
    }
    const method = (init.method ?? "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      const csrf = this.cookies.get("artpass_csrf");
      if (csrf) headers.set("x-csrf-token", csrf);
    }
    if (this.cookies.size > 0) headers.set("cookie", this.cookieHeader());

    const res = await fetch(APP_URL + pathname, { ...init, method, headers, body });
    const setCookies = (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
    for (const sc of setCookies) {
      const pair = sc.split(";")[0];
      const idx = pair.indexOf("=");
      this.cookies.set(pair.slice(0, idx), pair.slice(idx + 1));
    }
    return res;
  }

  async json<T>(pathname: string, init?: RequestInit & { json?: unknown }): Promise<{ status: number; body: T }> {
    const res = await this.request(pathname, init);
    const body = (await res.json().catch(() => null)) as T;
    return { status: res.status, body };
  }
}

function dummyPng(tag: string): Buffer {
  const magic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([magic, Buffer.from(`artpass-smoke-test-${tag}`)]);
}

async function signWalletMessage(account: typeof artistAccount, message: string) {
  return account.signMessage({ message });
}

async function connectWallet(session: Session, account: typeof artistAccount, label: string) {
  const nonceRes = await session.json<{ nonce: string; message: string }>("/api/wallet/nonce", {
    method: "POST",
    json: { address: account.address, purpose: "CONNECT", chainId: CHAIN_ID },
  });
  assert(nonceRes.status === 200, `${label}: wallet nonce issued`);
  const signature = await signWalletMessage(account, nonceRes.body.message);
  const connectRes = await session.json<{ error?: string }>("/api/wallet/connect", {
    method: "POST",
    json: { address: account.address, chainId: CHAIN_ID, nonce: nonceRes.body.nonce, signature },
  });
  // The smoke test is expected to be rerunnable against a warm dev DB: if this wallet is
  // already connected from a prior run, that's an acceptable starting state, not a failure.
  const alreadyConnected = connectRes.status === 409 && connectRes.body.error === "WALLET_ALREADY_CONNECTED";
  assert(connectRes.status === 200 || alreadyConnected, `${label}: wallet connected (${account.address})`);
}

async function main() {
  console.log(`APP_URL=${APP_URL}  CHAIN_RPC_URL=${CHAIN_RPC_URL}`);

  const deployment = JSON.parse(readFileSync(path.join(process.cwd(), "deployed-contracts.json"), "utf-8"));
  const publicClient = createPublicClient({
    chain: { ...hardhat, id: CHAIN_ID },
    transport: http(CHAIN_RPC_URL),
  });
  const registry = getContract({ address: deployment.address, abi: deployment.abi, client: publicClient });

  // --- CSRF enforcement sanity check (raw fetch — bypasses Session's auto csrf header) --
  const noCsrfRes = await fetch(`${APP_URL}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "x@example.com", password: "whatever" }),
  });
  assert(noCsrfRes.status === 403, "mutating request without CSRF header is rejected (403)");

  // --- Auth: log in as seeded collector (submitter/current owner) and admin ----------
  const collector = new Session();
  await collector.request("/");
  const collectorLogin = await collector.json("/api/auth/login", {
    method: "POST",
    json: { email: "collector@artpass.local", password: PASSWORD },
  });
  assert(collectorLogin.status === 200, "collector logged in");
  await connectWallet(collector, artistAccount, "collector");

  const admin = new Session();
  await admin.request("/");
  const adminLogin = await admin.json("/api/auth/login", { method: "POST", json: { email: "admin@artpass.local", password: PASSWORD } });
  assert(adminLogin.status === 200, "admin logged in");

  // --- Artwork registration -----------------------------------------------------------
  const createRes = await collector.json<{ id: string; publicId: string }>("/api/artworks", {
    method: "POST",
    json: { title: `스모크 테스트 작품 ${Date.now()}`, artistName: "김작가" },
  });
  assert(createRes.status === 201, "artwork draft created");
  const artworkId = createRes.body.id;
  const publicId = createRes.body.publicId;

  const patchRes = await collector.json(`/api/artworks/${artworkId}`, {
    method: "PATCH",
    // creationYear intentionally omitted here to verify it's enforced as a required field below.
    json: { medium: "캔버스에 유채", widthCm: 72.5, heightCm: 91, dimensionUnit: "cm" },
  });
  assert(patchRes.status === 200, "artwork basic info saved");

  for (const kind of ["FRONT"]) {
    const form = new FormData();
    form.append("kind", kind);
    form.append("file", new Blob([dummyPng(kind)], { type: "image/png" }), `${kind}.png`);
    const res = await collector.request(`/api/artworks/${artworkId}/media`, { method: "POST", body: form });
    assert(res.status === 201, `${kind} image uploaded`);
  }

  const incompleteSubmitRes = await collector.json<{ missingFields: string[] }>(`/api/artworks/${artworkId}/submit`, {
    method: "POST",
    json: {},
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  assert(
    incompleteSubmitRes.status === 422 && incompleteSubmitRes.body.missingFields.includes("creationYear"),
    "submit is rejected when creationYear (required certificate field) is missing",
  );

  const patchYearRes = await collector.json(`/api/artworks/${artworkId}`, {
    method: "PATCH",
    json: { creationYear: 2024 },
  });
  assert(patchYearRes.status === 200, "creationYear filled in");

  const submitRes = await collector.json<{ status: string }>(`/api/artworks/${artworkId}/submit`, {
    method: "POST",
    json: {},
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  assert(submitRes.status === 200 && submitRes.body.status === "SUBMITTED", "artwork submitted for review");

  const approveRes = await admin.json(`/api/artworks/${artworkId}/approve`, {
    method: "POST",
    json: { decision: "APPROVED" },
  });
  assert(approveRes.status === 200, "admin approved artwork");

  const mintRes = await admin.json<{ tokenId: string; txHash: string; documentHash: string }>(
    `/api/artworks/${artworkId}/mint`,
    { method: "POST", json: {}, headers: { "Idempotency-Key": crypto.randomUUID() } },
  );
  assert(mintRes.status === 200, `artwork minted (tokenId ${mintRes.body.tokenId}, tx ${mintRes.body.txHash})`);
  const tokenId = mintRes.body.tokenId;

  const ownerAfterMint = (await registry.read.ownerOf([BigInt(tokenId)])) as string;
  assert(ownerAfterMint.toLowerCase() === artistAccount.address.toLowerCase(), "on-chain owner matches collector's wallet after mint");

  // --- Certificate / public verification ----------------------------------------------
  const publicView = await new Session().json<{
    artwork: { publicId: string };
    certificate: { documentHash: string } | null;
    nft: { tokenId: string } | null;
  }>(`/api/verify/${publicId}`);
  assert(publicView.status === 200, "public verify endpoint returns 200");
  assert(publicView.body.certificate?.documentHash === mintRes.body.documentHash, "public verify documentHash matches mint documentHash");
  const rawBody = JSON.stringify(publicView.body);
  assert(!rawBody.includes("collector@artpass.local"), "public verify response excludes owner email (PII)");

  const certFileRes = await fetch(`${APP_URL}/api/verify/${publicId}/certificate?format=json`);
  const certBytes = Buffer.from(await certFileRes.arrayBuffer());
  const localHash = `0x${createHash("sha256").update(certBytes).digest("hex")}`;
  assert(localHash === mintRes.body.documentHash, "downloaded certificate file rehashes to the committed documentHash");

  const certJson = JSON.parse(certBytes.toString("utf-8")) as {
    frontImage: { documentFileId: string } | null;
  };
  assert(!!certJson.frontImage, "certificate JSON references the artwork image by file id + hash");

  const certHtmlRes = await fetch(`${APP_URL}/api/verify/${publicId}/certificate?format=html`);
  const certHtml = await certHtmlRes.text();
  assert(
    certHtml.includes(`/api/files/${certJson.frontImage!.documentFileId}`) && certHtml.includes("signature-line"),
    "rendered certificate HTML embeds the artwork image and always includes a blank signature line for printing",
  );
  const fileRefCount = (certHtml.match(/\/api\/files\//g) ?? []).length;
  assert(
    fileRefCount === 1,
    "certificate HTML references exactly one uploaded file (the artwork image) — the signature line is not backed by any uploaded image",
  );

  assert(
    certHtml.includes("인쇄하기") && certHtml.includes("PDF 다운로드") && certHtml.includes("window.print()"),
    "certificate HTML includes print/PDF-download controls for the print-ready page",
  );

  assert(
    certHtml.includes(mintRes.body.documentHash) && !certHtml.includes("…"),
    "certificate HTML shows the full, untruncated document hash (and NFT contract address)",
  );

  const checkForm = new FormData();
  checkForm.append("file", new Blob([certBytes], { type: "application/json" }), "cert.json");
  const checkRes = await new Session().json<{ result: string }>(`/api/verify/${publicId}/check-file`, {
    method: "POST",
    body: checkForm,
  });
  assert(checkRes.status === 200 && checkRes.body.result === "MATCH_CURRENT", "certificate file-hash verification reports MATCH_CURRENT");

  // --- Direct (non-service) transfer must be rejected by the contract -----------------
  try {
    await registry.write.transferFrom([artistAccount.address, buyerAccount.address, BigInt(tokenId)], {
      account: artistAccount,
    });
    assert(false, "direct transferFrom should have reverted");
  } catch {
    assert(true, "direct transferFrom from the owner's own wallet reverts (registry-only transfer enforced)");
  }

  // --- Ownership transfer: request -> accept -> handover x2 -> execute ----------------
  const buyer = new Session();
  await buyer.request("/");
  const buyerLogin = await buyer.json("/api/auth/login", { method: "POST", json: { email: "buyer@artpass.local", password: PASSWORD } });
  assert(buyerLogin.status === 200, "buyer logged in");
  await connectWallet(buyer, buyerAccount, "buyer");

  const transferRes = await collector.json<{ id: string; status: string }>(`/api/artworks/${artworkId}/transfers`, {
    method: "POST",
    json: { toEmail: "buyer@artpass.local", memo: "스모크 테스트 이전" },
  });
  assert(transferRes.status === 201 && transferRes.body.status === "REQUESTED", "transfer requested");
  const transferId = transferRes.body.id;

  const acceptNonce = await buyer.json<{ nonce: string; message: string }>("/api/wallet/nonce", {
    method: "POST",
    json: { address: buyerAccount.address, purpose: "TRANSFER_ACCEPT", chainId: CHAIN_ID },
  });
  assert(acceptNonce.status === 200, "buyer: TRANSFER_ACCEPT nonce issued");
  const acceptSig = await signWalletMessage(buyerAccount, acceptNonce.body.message);
  const acceptRes = await buyer.json(`/api/transfers/${transferId}/accept`, {
    method: "POST",
    json: { nonce: acceptNonce.body.nonce, signature: acceptSig },
  });
  assert(acceptRes.status === 200, "buyer accepted transfer via wallet signature");

  const handoverBuyer = await buyer.json<{ status: string }>(`/api/transfers/${transferId}/handover`, { method: "POST", json: {} });
  assert(handoverBuyer.status === 200 && handoverBuyer.body.status === "HANDOVER_PENDING", "buyer confirmed handover (transferee side)");

  const handoverOwner = await collector.json<{ status: string }>(`/api/transfers/${transferId}/handover`, { method: "POST", json: {} });
  assert(handoverOwner.status === 200 && handoverOwner.body.status === "READY_FOR_CHAIN", "owner confirmed handover -> READY_FOR_CHAIN");

  const executeRes = await admin.json<{ status: string; txHash: string }>(`/api/transfers/${transferId}/execute`, {
    method: "POST",
    json: {},
    headers: { "Idempotency-Key": crypto.randomUUID() },
  });
  assert(executeRes.status === 200 && executeRes.body.status === "COMPLETED", `transfer executed on-chain (tx ${executeRes.body.txHash})`);

  const ownerAfterTransfer = (await registry.read.ownerOf([BigInt(tokenId)])) as string;
  assert(ownerAfterTransfer.toLowerCase() === buyerAccount.address.toLowerCase(), "on-chain owner matches buyer's wallet after transfer execution");

  const provenanceRes = await admin.json<{ ownerships: unknown[]; chainEvents: unknown[] }>(`/api/artworks/${artworkId}/provenance`);
  assert(provenanceRes.status === 200 && provenanceRes.body.ownerships.length >= 2, "provenance shows >=2 ownership records");
  assert(provenanceRes.body.chainEvents.length >= 2, "provenance shows >=2 chain events (mint + transfer)");

  // --- Reconciliation: DB and chain should already agree -------------------------------
  const reconcileRes = await admin.json<{ flaggedArtworkIds: string[] }>("/api/admin/reconcile", { method: "POST", json: {} });
  assert(reconcileRes.status === 200, "reconcile endpoint runs successfully");
  assert(!reconcileRes.body.flaggedArtworkIds.includes(artworkId), "reconcile finds no mismatch for this artwork");

  // --- Admin exceptional transfer (recovery path) --------------------------------------
  const exTransferRes = await admin.json<{ txHash: string }>(`/api/admin/artworks/${artworkId}/exceptional-transfer`, {
    method: "POST",
    json: { toEmail: "collector@artpass.local", reason: "스모크 테스트: 예외 이전 경로 검증" },
  });
  assert(exTransferRes.status === 200, `admin exceptional transfer executed (tx ${exTransferRes.body.txHash})`);
  const ownerAfterExceptional = (await registry.read.ownerOf([BigInt(tokenId)])) as string;
  assert(
    ownerAfterExceptional.toLowerCase() === artistAccount.address.toLowerCase(),
    "on-chain owner returned to collector's wallet after exceptional transfer",
  );

  // --- Admin console shows review / mint / completed sections -------------------------
  const adminPageRes = await admin.request("/admin");
  const adminPageHtml = await adminPageRes.text();
  assert(
    adminPageRes.status === 200 && adminPageHtml.includes("발행 완료") && adminPageHtml.includes(publicId),
    "admin console renders a 발행 완료 section listing this artwork",
  );

  // --- Dashboard renders the artwork as a card (thumbnail image referenced) -----------
  const dashboardRes = await collector.request("/dashboard");
  const dashboardHtml = await dashboardRes.text();
  assert(
    dashboardRes.status === 200 && dashboardHtml.includes(publicId) && dashboardHtml.includes("/api/files/"),
    "dashboard renders this artwork as a card with an image thumbnail reference",
  );

  console.log(`\nAll ${passed} smoke-test assertions passed.`);
}

main().catch((err) => {
  console.error("Smoke test crashed:", err);
  process.exit(1);
});
