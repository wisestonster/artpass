import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { assertTransferTransition, InvalidTransferTransitionError } from "@/lib/workflow/transfer";
import { logAudit, notify } from "@/lib/audit";

const schema = z.object({ note: z.string().trim().max(500).optional() });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  const { id } = await params;

  const transfer = await db.ownershipTransfer.findUnique({ where: { id }, include: { handoverConfirmations: true } });
  if (!transfer) return jsonError(404, "TRANSFER_NOT_FOUND");

  let role: "OWNER" | "TRANSFEREE";
  if (transfer.fromUserId === user.id) role = "OWNER";
  else if (transfer.toUserId === user.id) role = "TRANSFEREE";
  else return jsonError(403, "NOT_A_TRANSFER_PARTY");

  if (!["ACCEPTED", "HANDOVER_PENDING"].includes(transfer.status)) {
    return jsonError(409, "INVALID_TRANSITION", { status: transfer.status });
  }

  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonError(400, "INVALID_INPUT", { issues: parsed.error.issues });

  await db.handoverConfirmation.upsert({
    where: { transferId_role: { transferId: id, role } },
    update: { note: parsed.data.note, confirmedAt: new Date() },
    create: { transferId: id, role, confirmedByUserId: user.id, note: parsed.data.note },
  });

  const confirmations = await db.handoverConfirmation.findMany({ where: { transferId: id } });
  const hasOwner = confirmations.some((c) => c.role === "OWNER");
  const hasTransferee = confirmations.some((c) => c.role === "TRANSFEREE");
  const nextStatus = hasOwner && hasTransferee ? "READY_FOR_CHAIN" : "HANDOVER_PENDING";

  if (nextStatus !== transfer.status) {
    try {
      assertTransferTransition(transfer.status, nextStatus);
    } catch (err) {
      if (err instanceof InvalidTransferTransitionError) return jsonError(409, "INVALID_TRANSITION");
      throw err;
    }
  }

  const updateData: { status: string; ownerHandoverAt?: Date; transfereeHandoverAt?: Date; readyForChainAt?: Date } = {
    status: nextStatus,
  };
  if (role === "OWNER") updateData.ownerHandoverAt = new Date();
  if (role === "TRANSFEREE") updateData.transfereeHandoverAt = new Date();
  if (nextStatus === "READY_FOR_CHAIN") updateData.readyForChainAt = new Date();

  const updated = await db.ownershipTransfer.update({ where: { id }, data: updateData });

  await logAudit({ actorUserId: user.id, action: "TRANSFER_HANDOVER_CONFIRMED", targetType: "OWNERSHIP_TRANSFER", targetId: id, metadata: { role } });

  const otherPartyId = role === "OWNER" ? transfer.toUserId : transfer.fromUserId;
  if (otherPartyId) {
    await notify({ userId: otherPartyId, type: "TRANSFER_HANDOVER_CONFIRMED", payload: { transferId: id, role } });
  }

  return NextResponse.json(updated);
}
