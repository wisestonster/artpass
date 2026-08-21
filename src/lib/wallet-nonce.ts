import "server-only";
import { randomBytes } from "node:crypto";
import { getAddress, verifyMessage } from "viem";
import { db } from "@/lib/db";

const NONCE_TTL_MS = 1000 * 60 * 5; // 5 minutes
const DOMAIN = "ARTPASS Local Prototype";

export type WalletPurpose = "CONNECT" | "LOGIN" | "TRANSFER_ACCEPT" | "CERTIFICATE_ISSUE";

function buildMessage(params: {
  address: string;
  purpose: WalletPurpose;
  chainId: number;
  nonce: string;
  issuedAt: Date;
  expiresAt: Date;
}) {
  const { address, purpose, chainId, nonce, issuedAt, expiresAt } = params;
  return [
    `${DOMAIN} wants you to sign this request.`,
    `Address: ${getAddress(address)}`,
    `Purpose: ${purpose}`,
    `Chain ID: ${chainId}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt.toISOString()}`,
    `Expires At: ${expiresAt.toISOString()}`,
  ].join("\n");
}

export async function issueWalletNonce(address: string, purpose: WalletPurpose, chainId: number) {
  const nonce = randomBytes(16).toString("hex");
  const issuedAt = new Date();
  const expiresAt = new Date(issuedAt.getTime() + NONCE_TTL_MS);

  await db.walletNonce.create({
    data: { address: getAddress(address), purpose, nonce, chainId, expiresAt },
  });

  const message = buildMessage({ address, purpose, chainId, nonce, issuedAt, expiresAt });
  return { nonce, message, expiresAt };
}

/**
 * Verifies the signature against the exact message the server generated for this nonce,
 * marks the nonce consumed (single-use), and returns the recovered address on success.
 */
export async function verifyWalletNonce(params: {
  address: string;
  purpose: WalletPurpose;
  nonce: string;
  signature: `0x${string}`;
}): Promise<{ ok: true; message: string } | { ok: false; reason: string }> {
  const { address, purpose, nonce, signature } = params;

  const record = await db.walletNonce.findUnique({ where: { nonce } });
  if (!record) return { ok: false, reason: "NONCE_NOT_FOUND" };
  if (record.consumedAt) return { ok: false, reason: "NONCE_ALREADY_USED" };
  if (record.expiresAt < new Date()) return { ok: false, reason: "NONCE_EXPIRED" };
  if (record.purpose !== purpose) return { ok: false, reason: "PURPOSE_MISMATCH" };
  if (getAddress(record.address) !== getAddress(address)) return { ok: false, reason: "ADDRESS_MISMATCH" };

  // Reconstruct the exact signed message from stored nonce fields (issuedAt derives from
  // expiresAt - TTL since we don't persist issuedAt separately).
  const issuedAt = new Date(record.expiresAt.getTime() - NONCE_TTL_MS);
  const message = buildMessage({
    address,
    purpose,
    chainId: record.chainId,
    nonce,
    issuedAt,
    expiresAt: record.expiresAt,
  });

  const valid = await verifyMessage({ address: getAddress(address), message, signature });
  if (!valid) return { ok: false, reason: "INVALID_SIGNATURE" };

  // Consume atomically-ish: guard against a concurrent double-consume race.
  const consumed = await db.walletNonce.updateMany({
    where: { id: record.id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  if (consumed.count === 0) return { ok: false, reason: "NONCE_ALREADY_USED" };

  return { ok: true, message };
}
