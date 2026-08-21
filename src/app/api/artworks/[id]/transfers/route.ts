import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { logAudit, notify } from "@/lib/audit";

const schema = z.object({
  toEmail: z.string().trim().toLowerCase().email(),
  memo: z.string().trim().max(500).optional(),
});

const OPEN_TRANSFER_STATUSES = ["REQUESTED", "ACCEPTED", "HANDOVER_PENDING", "READY_FOR_CHAIN", "CHAIN_SUBMITTED"];

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  const { id } = await params;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "INVALID_INPUT", { issues: parsed.error.issues });
  const { toEmail, memo } = parsed.data;

  if (toEmail === user.email) return jsonError(400, "CANNOT_TRANSFER_TO_SELF");

  const artwork = await db.artwork.findUnique({ where: { id } });
  if (!artwork) return jsonError(404, "ARTWORK_NOT_FOUND");
  if (artwork.status !== "REGISTERED") return jsonError(409, "ARTWORK_NOT_TRANSFERABLE", { status: artwork.status });

  const ownership = await db.ownership.findFirst({ where: { artworkId: id, endedAt: null } });
  if (!ownership || ownership.ownerUserId !== user.id) return jsonError(403, "NOT_CURRENT_OWNER");

  const existingOpen = await db.ownershipTransfer.findFirst({
    where: { artworkId: id, status: { in: OPEN_TRANSFER_STATUSES } },
  });
  if (existingOpen) return jsonError(409, "TRANSFER_ALREADY_IN_PROGRESS");

  const toUser = await db.user.findUnique({ where: { email: toEmail } });

  const transfer = await db.ownershipTransfer.create({
    data: {
      artworkId: id,
      status: "REQUESTED",
      fromUserId: user.id,
      toEmail,
      toUserId: toUser?.id,
      requestedByUserId: user.id,
      memo,
    },
  });

  await logAudit({
    actorUserId: user.id,
    action: "TRANSFER_REQUESTED",
    targetType: "OWNERSHIP_TRANSFER",
    targetId: transfer.id,
    metadata: { artworkId: id, toEmail },
  });

  if (toUser) {
    await notify({ userId: toUser.id, type: "TRANSFER_REQUESTED", payload: { transferId: transfer.id, artworkId: id } });
  }

  return NextResponse.json(transfer, { status: 201 });
}
