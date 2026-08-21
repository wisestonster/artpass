import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAddress, isAddress } from "viem";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { verifyWalletNonce } from "@/lib/wallet-nonce";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { logAudit } from "@/lib/audit";

const schema = z.object({
  address: z.string().refine(isAddress, "유효한 지갑 주소가 아닙니다."),
  chainId: z.number().int().positive(),
  nonce: z.string().min(1),
  signature: z.string().regex(/^0x[0-9a-fA-F]+$/),
});

export async function POST(req: NextRequest) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "INVALID_INPUT", { issues: parsed.error.issues });
  const { address, chainId, nonce, signature } = parsed.data;

  const verification = await verifyWalletNonce({
    address,
    purpose: "CONNECT",
    nonce,
    signature: signature as `0x${string}`,
  });
  if (!verification.ok) return jsonError(400, "SIGNATURE_VERIFICATION_FAILED", { reason: verification.reason });

  const normalized = getAddress(address);

  const existingForUser = await db.walletConnection.findFirst({
    where: { userId: user.id, disconnectedAt: null },
  });
  if (existingForUser) {
    return jsonError(409, "WALLET_ALREADY_CONNECTED", {
      detail: "이미 연결된 지갑이 있습니다. 먼저 연결을 해제해주세요.",
    });
  }

  const existingForAddress = await db.walletConnection.findFirst({
    where: { address: normalized, disconnectedAt: null },
  });
  if (existingForAddress) {
    return jsonError(409, "ADDRESS_ALREADY_CONNECTED_TO_ANOTHER_ACCOUNT");
  }

  const connection = await db.walletConnection.create({
    data: { userId: user.id, address: normalized, chainId },
  });

  await logAudit({
    actorUserId: user.id,
    action: "WALLET_CONNECTED",
    targetType: "USER",
    targetId: user.id,
    metadata: { address: normalized, chainId },
  });

  return NextResponse.json({ id: connection.id, address: connection.address, chainId: connection.chainId });
}
