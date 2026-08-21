import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  createPublicClient,
  createWalletClient,
  http,
  getContract,
  type Abi,
  type Log,
  decodeEventLog,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat } from "viem/chains";

interface Deployment {
  chainId: number;
  address: `0x${string}`;
  operatorAddress: `0x${string}`;
  abi: Abi;
}

let cachedDeployment: Deployment | null = null;

export function getDeployment(): Deployment {
  if (cachedDeployment) return cachedDeployment;
  const filePath = path.join(process.cwd(), "deployed-contracts.json");
  try {
    const raw = readFileSync(filePath, "utf-8");
    cachedDeployment = JSON.parse(raw) as Deployment;
    return cachedDeployment;
  } catch {
    throw new Error(
      `deployed-contracts.json not found or unreadable at ${filePath}. Run "npm run dev:deploy" against the local Hardhat node first.`,
    );
  }
}

const RPC_URL = process.env.CHAIN_RPC_URL ?? "http://127.0.0.1:8546";
const CHAIN_ID = Number(process.env.CHAIN_ID ?? 31337);

const localChain = { ...hardhat, id: CHAIN_ID, rpcUrls: { default: { http: [RPC_URL] } } };

let _publicClient: ReturnType<typeof createPublicClient> | null = null;
export function getPublicClient() {
  if (!_publicClient) {
    _publicClient = createPublicClient({ chain: localChain, transport: http(RPC_URL) });
  }
  return _publicClient;
}

let _operatorClient: ReturnType<typeof createWalletClient> | null = null;
export function getOperatorWalletClient() {
  if (!_operatorClient) {
    const key = process.env.OPERATOR_PRIVATE_KEY;
    if (!key) throw new Error("OPERATOR_PRIVATE_KEY is not set");
    const account = privateKeyToAccount(key as `0x${string}`);
    _operatorClient = createWalletClient({ account, chain: localChain, transport: http(RPC_URL) });
  }
  return _operatorClient;
}

export function getRegistryContract() {
  const deployment = getDeployment();
  return getContract({
    address: deployment.address,
    abi: deployment.abi,
    client: { public: getPublicClient(), wallet: getOperatorWalletClient() },
  });
}

interface MintResult {
  txHash: `0x${string}`;
  tokenId: string;
  blockNumber: string;
}

export async function registerArtworkOnChain(params: {
  artworkIdHash: `0x${string}`;
  documentHash: `0x${string}`;
  cid: string;
  to: `0x${string}`;
}): Promise<MintResult> {
  const contract = getRegistryContract();
  const deployment = getDeployment();
  const txHash = await contract.write.registerArtwork([
    params.artworkIdHash,
    params.documentHash,
    params.cid,
    params.to,
  ]);
  const receipt = await getPublicClient().waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") {
    throw new Error(`registerArtwork transaction reverted (tx ${txHash})`);
  }

  let tokenId: string | null = null;
  for (const log of receipt.logs as Log[]) {
    try {
      const decoded = decodeEventLog({ abi: deployment.abi, data: log.data, topics: log.topics });
      if (decoded.eventName === "ArtworkRegistered") {
        tokenId = String((decoded.args as unknown as { tokenId: bigint }).tokenId);
        break;
      }
    } catch {
      // not this contract's event, ignore
    }
  }
  if (!tokenId) throw new Error("ArtworkRegistered event not found in mint transaction receipt");

  return { txHash, tokenId, blockNumber: String(receipt.blockNumber) };
}

export async function updateCertificateOnChain(params: {
  tokenId: string;
  documentHash: `0x${string}`;
  cid: string;
}) {
  const contract = getRegistryContract();
  const txHash = await contract.write.updateCertificate([BigInt(params.tokenId), params.documentHash, params.cid]);
  const receipt = await getPublicClient().waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") throw new Error(`updateCertificate reverted (tx ${txHash})`);
  return { txHash, blockNumber: String(receipt.blockNumber) };
}

export async function setStatusOnChain(params: { tokenId: string; status: number }) {
  const contract = getRegistryContract();
  const txHash = await contract.write.setStatus([BigInt(params.tokenId), params.status]);
  const receipt = await getPublicClient().waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") throw new Error(`setStatus reverted (tx ${txHash})`);
  return { txHash, blockNumber: String(receipt.blockNumber) };
}

export async function serviceTransferOnChain(params: { tokenId: string; to: `0x${string}` }) {
  const contract = getRegistryContract();
  const txHash = await contract.write.serviceTransfer([BigInt(params.tokenId), params.to]);
  const receipt = await getPublicClient().waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") throw new Error(`serviceTransfer reverted (tx ${txHash})`);
  return { txHash, blockNumber: String(receipt.blockNumber) };
}

export async function exceptionalTransferOnChain(params: {
  tokenId: string;
  to: `0x${string}`;
  reasonHash: `0x${string}`;
}) {
  const contract = getRegistryContract();
  const txHash = await contract.write.exceptionalTransfer([BigInt(params.tokenId), params.to, params.reasonHash]);
  const receipt = await getPublicClient().waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") throw new Error(`exceptionalTransfer reverted (tx ${txHash})`);
  return { txHash, blockNumber: String(receipt.blockNumber) };
}

export async function getOwnerOf(tokenId: string): Promise<string> {
  const contract = getRegistryContract();
  return (await contract.read.ownerOf([BigInt(tokenId)])) as string;
}

export async function getArtworkRecordOnChain(tokenId: string) {
  const contract = getRegistryContract();
  return contract.read.getArtworkRecord([BigInt(tokenId)]);
}

export async function getRegistryLogsSince(fromBlock: bigint) {
  const deployment = getDeployment();
  const publicClient = getPublicClient();
  const latest = await publicClient.getBlockNumber();
  if (fromBlock > latest) return { logs: [] as Log[], latest };
  const logs = await publicClient.getLogs({
    address: deployment.address,
    fromBlock,
    toBlock: latest,
  });
  return { logs, latest };
}

export function decodeRegistryLog(log: Log) {
  const deployment = getDeployment();
  try {
    return decodeEventLog({ abi: deployment.abi, data: log.data, topics: log.topics });
  } catch {
    return null;
  }
}
