import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { verifyWalletNonce } from "@/lib/wallet-nonce";
import { assertTransferTransition, InvalidTransferTransitionError } from "@/lib/workflow/transfer";
import { logAudit, notify } from "@/lib/audit";

const schema = z.object({
  nonce: z.string().min(1),
  signature: z.string().regex(/^0x[0-9a-fA-F]+$/),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  const { id } = await params;

  const transfer = await db.ownershipTransfer.findUnique({ where: { id } });
  if (!transfer) return jsonError(404, "TRANSFER_NOT_FOUND");
  if (transfer.toEmail !== user.email) return jsonError(403, "NOT_THE_TRANSFEREE");

  const wallet = await db.walletConnection.findFirst({ where: { userId: user.id, disconnectedAt: null } });
  if (!wallet) return jsonError(409, "TRANSFEREE_WALLET_NOT_CONNECTED");

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "INVALID_INPUT", { issues: parsed.error.issues });

  const verification = await verifyWalletNonce({
    address: wallet.address,
    purpose: "TRANSFER_ACCEPT",
    nonce: parsed.data.nonce,
    signature: parsed.data.signature as `0x${string}`,
  });
  if (!verification.ok) return jsonError(400, "SIGNATURE_VERIFICATION_FAILED", { reason: verification.reason });

  try {
    assertTransferTransition(transfer.status, "ACCEPTED");
  } catch (err) {
    if (err instanceof InvalidTransferTransitionError) return jsonError(409, "INVALID_TRANSITION", { status: transfer.status });
    throw err;
  }

  const updated = await db.ownershipTransfer.update({
    where: { id },
    data: { status: "ACCEPTED", acceptedAt: new Date(), toUserId: user.id },
  });

  await logAudit({ actorUserId: user.id, action: "TRANSFER_ACCEPTED", targetType: "OWNERSHIP_TRANSFER", targetId: id });
  await notify({ userId: transfer.fromUserId, type: "TRANSFER_ACCEPTED", payload: { transferId: id } });

  return NextResponse.json(updated);
}
