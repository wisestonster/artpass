import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAddress, isAddress } from "viem";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { verifyWalletNonce } from "@/lib/wallet-nonce";
import { checkCsrf, jsonError } from "@/lib/api-route";

const schema = z.object({
  address: z.string().refine(isAddress, "유효한 지갑 주소가 아닙니다."),
  nonce: z.string().min(1),
  signature: z.string().regex(/^0x[0-9a-fA-F]+$/),
});

export async function POST(req: NextRequest) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "INVALID_INPUT", { issues: parsed.error.issues });
  const { address, nonce, signature } = parsed.data;

  const connection = await db.walletConnection.findFirst({
    where: { address: getAddress(address), disconnectedAt: null },
  });
  if (!connection) return jsonError(404, "WALLET_NOT_CONNECTED", { detail: "연결된 지갑이 없습니다. 먼저 계정에서 지갑을 연결해주세요." });

  const verification = await verifyWalletNonce({
    address,
    purpose: "LOGIN",
    nonce,
    signature: signature as `0x${string}`,
  });
  if (!verification.ok) return jsonError(400, "SIGNATURE_VERIFICATION_FAILED", { reason: verification.reason });

  const user = await db.user.findUnique({ where: { id: connection.userId } });
  if (!user) return jsonError(404, "USER_NOT_FOUND");

  await createSession(user.id, req.headers.get("user-agent"));
  return NextResponse.json({ id: user.id, email: user.email, displayName: user.displayName });
}
