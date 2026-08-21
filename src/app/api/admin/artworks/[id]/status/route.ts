import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { assertArtworkTransition, InvalidTransitionError } from "@/lib/workflow/registration";
import { setStatusOnChain } from "@/lib/chain";
import { logAudit } from "@/lib/audit";

const ON_CHAIN_STATUS_CODE: Record<string, number> = { REGISTERED: 0, SUSPENDED: 1, LOST: 2, DESTROYED: 3 };

const schema = z.object({
  status: z.enum(["REGISTERED", "SUSPENDED", "LOST", "DESTROYED"]),
  reason: z.string().trim().max(500).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  if (!isRegistrar(user)) return jsonError(403, "FORBIDDEN");
  const { id } = await params;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "INVALID_INPUT", { issues: parsed.error.issues });
  const { status: nextStatus, reason } = parsed.data;

  const artwork = await db.artwork.findUnique({ where: { id }, include: { nftToken: true } });
  if (!artwork) return jsonError(404, "ARTWORK_NOT_FOUND");
  if (!artwork.nftToken) return jsonError(409, "ARTWORK_NOT_MINTED");

  try {
    assertArtworkTransition(artwork.status, nextStatus);
  } catch (err) {
    if (err instanceof InvalidTransitionError) return jsonError(409, "INVALID_TRANSITION", { status: artwork.status });
    throw err;
  }

  const chainResult = await setStatusOnChain({ tokenId: artwork.nftToken.tokenId, status: ON_CHAIN_STATUS_CODE[nextStatus] });

  await db.$transaction([
    db.artwork.update({ where: { id }, data: { status: nextStatus } }),
    db.blockchainTransaction.create({
      data: {
        txHash: chainResult.txHash,
        kind: "STATUS_CHANGE",
        status: "CONFIRMED",
        artworkId: id,
        blockNumber: chainResult.blockNumber,
        confirmedAt: new Date(),
      },
    }),
  ]);

  await logAudit({
    actorUserId: user.id,
    action: "ARTWORK_STATUS_CHANGED",
    targetType: "ARTWORK",
    targetId: id,
    metadata: { from: artwork.status, to: nextStatus, reason },
  });

  return NextResponse.json({ artworkId: id, status: nextStatus, txHash: chainResult.txHash });
}
