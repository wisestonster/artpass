import { NextResponse, type NextRequest } from "next/server";
import { getAddress } from "viem";
import { db } from "@/lib/db";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { withIdempotency } from "@/lib/idempotency";
import { assertTransferTransition, InvalidTransferTransitionError } from "@/lib/workflow/transfer";
import { serviceTransferOnChain } from "@/lib/chain";
import { logAudit, notify } from "@/lib/audit";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  if (!isRegistrar(user)) return jsonError(403, "FORBIDDEN");
  const { id } = await params;

  const idempotencyKey = req.headers.get("idempotency-key");
  if (!idempotencyKey) return jsonError(400, "IDEMPOTENCY_KEY_REQUIRED");

  const result = await withIdempotency(idempotencyKey, "transfers.execute", { id }, async (): Promise<{
    status: number;
    body: Record<string, unknown>;
  }> => {
    const transfer = await db.ownershipTransfer.findUnique({ where: { id }, include: { artwork: { include: { nftToken: true } } } });
    if (!transfer) return { status: 404, body: { error: "TRANSFER_NOT_FOUND" } };

    if (transfer.status === "COMPLETED") {
      return { status: 200, body: { transferId: id, status: "COMPLETED", alreadyCompleted: true } };
    }
    // CHAIN_FAILED is a retryable entry point: it steps back through READY_FOR_CHAIN below.
    if (!["READY_FOR_CHAIN", "CHAIN_FAILED"].includes(transfer.status)) {
      return { status: 409, body: { error: "TRANSFER_NOT_READY", status: transfer.status } };
    }
    if (!transfer.toUserId) return { status: 409, body: { error: "TRANSFEREE_UNRESOLVED" } };
    if (!transfer.artwork.nftToken) return { status: 409, body: { error: "ARTWORK_NOT_MINTED" } };

    if (transfer.status === "CHAIN_FAILED") {
      assertTransferTransition(transfer.status, "READY_FOR_CHAIN");
      await db.ownershipTransfer.update({ where: { id }, data: { status: "READY_FOR_CHAIN" } });
    }

    const toWallet = await db.walletConnection.findFirst({ where: { userId: transfer.toUserId, disconnectedAt: null } });
    if (!toWallet) return { status: 409, body: { error: "TRANSFEREE_WALLET_NOT_CONNECTED" } };

    try {
      assertTransferTransition(transfer.status, "CHAIN_SUBMITTED");
    } catch (err) {
      if (err instanceof InvalidTransferTransitionError) return { status: 409, body: { error: "INVALID_TRANSITION" } };
      throw err;
    }
    await db.ownershipTransfer.update({ where: { id }, data: { status: "CHAIN_SUBMITTED", chainSubmittedAt: new Date() } });

    try {
      const chainResult = await serviceTransferOnChain({
        tokenId: transfer.artwork.nftToken.tokenId,
        to: getAddress(toWallet.address),
      });

      const now = new Date();
      const openOwnership = await db.ownership.findFirst({ where: { artworkId: transfer.artworkId, endedAt: null } });

      await db.$transaction([
        ...(openOwnership ? [db.ownership.update({ where: { id: openOwnership.id }, data: { endedAt: now } })] : []),
        db.ownership.create({ data: { artworkId: transfer.artworkId, ownerUserId: transfer.toUserId!, startedAt: now } }),
        db.ownershipTransfer.update({ where: { id }, data: { status: "COMPLETED", completedAt: now, txHash: chainResult.txHash } }),
        db.blockchainTransaction.create({
          data: {
            txHash: chainResult.txHash,
            kind: "TRANSFER",
            status: "CONFIRMED",
            artworkId: transfer.artworkId,
            blockNumber: chainResult.blockNumber,
            confirmedAt: now,
          },
        }),
        db.chainEvent.create({
          data: {
            txHash: chainResult.txHash,
            logIndex: 0,
            eventName: "Transfer",
            blockNumber: chainResult.blockNumber,
            blockTimestamp: now,
            artworkId: transfer.artworkId,
            payload: JSON.stringify({ from: transfer.fromUserId, to: toWallet.address }),
          },
        }),
      ]);

      await logAudit({
        actorUserId: user.id,
        action: "TRANSFER_EXECUTED",
        targetType: "OWNERSHIP_TRANSFER",
        targetId: id,
        metadata: { txHash: chainResult.txHash },
      });
      await notify({ userId: transfer.fromUserId, type: "TRANSFER_COMPLETED", payload: { transferId: id } });
      await notify({ userId: transfer.toUserId!, type: "TRANSFER_COMPLETED", payload: { transferId: id } });

      return { status: 200, body: { transferId: id, status: "COMPLETED", txHash: chainResult.txHash } };
    } catch (err) {
      await db.ownershipTransfer.update({ where: { id }, data: { status: "CHAIN_FAILED" } });
      await db.blockchainTransaction.create({
        data: {
          kind: "TRANSFER",
          status: "FAILED",
          artworkId: transfer.artworkId,
          errorMessage: err instanceof Error ? err.message : String(err),
        },
      });
      await logAudit({
        actorUserId: user.id,
        action: "TRANSFER_EXECUTE_FAILED",
        targetType: "OWNERSHIP_TRANSFER",
        targetId: id,
        metadata: { error: err instanceof Error ? err.message : String(err) },
      });
      return { status: 502, body: { error: "CHAIN_TX_FAILED", detail: err instanceof Error ? err.message : String(err) } };
    }
  });

  return NextResponse.json(result.body, { status: result.status });
}
