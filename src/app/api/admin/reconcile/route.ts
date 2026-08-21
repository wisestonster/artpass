import { NextResponse, type NextRequest } from "next/server";
import { getAddress } from "viem";
import { db } from "@/lib/db";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { getRegistryLogsSince, decodeRegistryLog, getOwnerOf } from "@/lib/chain";
import { logAudit, notify } from "@/lib/audit";

function serializeArgs(args: unknown): Record<string, unknown> {
  if (typeof args !== "object" || args === null) return {};
  return Object.fromEntries(
    Object.entries(args as Record<string, unknown>).map(([k, v]) => [k, typeof v === "bigint" ? v.toString() : v]),
  );
}

export async function POST(req: NextRequest) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  if (!isRegistrar(user)) return jsonError(403, "FORBIDDEN");

  const syncState = await db.chainSyncState.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1, lastProcessedBlock: "0" },
  });

  const { logs, latest } = await getRegistryLogsSince(BigInt(syncState.lastProcessedBlock));

  let upserted = 0;
  const touchedTokenIds = new Set<string>();

  for (const log of logs) {
    const decoded = decodeRegistryLog(log);
    if (!decoded || log.blockNumber === null || log.logIndex === null) continue;

    const args = serializeArgs(decoded.args);
    if (typeof args.tokenId === "string") touchedTokenIds.add(args.tokenId);

    const created = await db.chainEvent
      .upsert({
        where: { txHash_logIndex: { txHash: log.transactionHash!, logIndex: log.logIndex } },
        update: {},
        create: {
          txHash: log.transactionHash!,
          logIndex: log.logIndex,
          eventName: String(decoded.eventName ?? "Unknown"),
          blockNumber: String(log.blockNumber),
          blockTimestamp: new Date(),
          payload: JSON.stringify(args),
        },
      })
      .catch(() => null);
    if (created) upserted += 1;
  }

  const flagged: string[] = [];
  for (const tokenId of touchedTokenIds) {
    const nftToken = await db.nftToken.findFirst({ where: { tokenId } });
    if (!nftToken) continue;

    const onChainOwner = await getOwnerOf(tokenId).catch(() => null);
    if (!onChainOwner) continue;

    const dbOwnership = await db.ownership.findFirst({
      where: { artworkId: nftToken.artworkId, endedAt: null },
    });
    const dbOwnerWallet = dbOwnership
      ? await db.walletConnection.findFirst({ where: { userId: dbOwnership.ownerUserId, disconnectedAt: null } })
      : null;

    const mismatch = !dbOwnerWallet || getAddress(dbOwnerWallet.address) !== getAddress(onChainOwner);
    if (mismatch) {
      flagged.push(nftToken.artworkId);
      await db.artwork.update({ where: { id: nftToken.artworkId }, data: { reconciliationRequired: true } });
    }
  }

  await db.chainSyncState.update({ where: { id: 1 }, data: { lastProcessedBlock: String(latest) } });

  await logAudit({
    actorUserId: user.id,
    action: "CHAIN_RECONCILE_RUN",
    targetType: "SYSTEM",
    targetId: "chain-sync",
    metadata: { logsProcessed: logs.length, upserted, flagged },
  });

  if (flagged.length > 0) {
    const registrars = await db.userRole.findMany({ where: { role: "REGISTRAR" }, select: { userId: true } });
    for (const r of registrars) {
      await notify({ userId: r.userId, type: "RECONCILIATION_REQUIRED", payload: { artworkIds: flagged } });
    }
  }

  return NextResponse.json({ logsSeen: logs.length, upserted, flaggedArtworkIds: flagged, lastProcessedBlock: String(latest) });
}
