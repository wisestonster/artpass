import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getAddress } from "viem";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { exceptionalTransferOnChain } from "@/lib/chain";
import { logAudit, notify } from "@/lib/audit";

const schema = z.object({
  toEmail: z.string().trim().toLowerCase().email(),
  reason: z.string().trim().min(10, "사유를 10자 이상 입력해주세요.").max(1000),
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
  const { toEmail, reason } = parsed.data;

  const artwork = await db.artwork.findUnique({ where: { id }, include: { nftToken: true } });
  if (!artwork) return jsonError(404, "ARTWORK_NOT_FOUND");
  if (!artwork.nftToken) return jsonError(409, "ARTWORK_NOT_MINTED");

  const toUser = await db.user.findUnique({ where: { email: toEmail } });
  if (!toUser) return jsonError(404, "RECIPIENT_USER_NOT_FOUND");
  const toWallet = await db.walletConnection.findFirst({ where: { userId: toUser.id, disconnectedAt: null } });
  if (!toWallet) return jsonError(409, "RECIPIENT_WALLET_NOT_CONNECTED");

  const reasonHash = `0x${createHash("sha256").update(reason, "utf-8").digest("hex")}` as `0x${string}`;

  const chainResult = await exceptionalTransferOnChain({
    tokenId: artwork.nftToken.tokenId,
    to: getAddress(toWallet.address),
    reasonHash,
  });

  const now = new Date();
  const openOwnership = await db.ownership.findFirst({ where: { artworkId: id, endedAt: null } });

  await db.$transaction([
    ...(openOwnership ? [db.ownership.update({ where: { id: openOwnership.id }, data: { endedAt: now } })] : []),
    db.ownership.create({ data: { artworkId: id, ownerUserId: toUser.id, startedAt: now } }),
    db.blockchainTransaction.create({
      data: {
        txHash: chainResult.txHash,
        kind: "EXCEPTIONAL_TRANSFER",
        status: "CONFIRMED",
        artworkId: id,
        blockNumber: chainResult.blockNumber,
        confirmedAt: now,
      },
    }),
    db.chainEvent.create({
      data: {
        txHash: chainResult.txHash,
        logIndex: 0,
        eventName: "ExceptionalTransfer",
        blockNumber: chainResult.blockNumber,
        blockTimestamp: now,
        artworkId: id,
        payload: JSON.stringify({ to: toWallet.address, reasonHash }),
      },
    }),
  ]);

  await logAudit({
    actorUserId: user.id,
    action: "ARTWORK_EXCEPTIONAL_TRANSFER",
    targetType: "ARTWORK",
    targetId: id,
    metadata: { toEmail, reason, txHash: chainResult.txHash },
  });
  await notify({ userId: toUser.id, type: "EXCEPTIONAL_TRANSFER_RECEIVED", payload: { artworkId: id } });

  return NextResponse.json({ artworkId: id, txHash: chainResult.txHash });
}
