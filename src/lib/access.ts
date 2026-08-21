import "server-only";
import { db } from "@/lib/db";
import { isRegistrar, type CurrentUser } from "@/lib/auth";

export async function canViewArtwork(user: CurrentUser, artworkId: string): Promise<boolean> {
  if (isRegistrar(user)) return true;
  const artwork = await db.artwork.findUnique({ where: { id: artworkId }, select: { createdByUserId: true } });
  if (artwork?.createdByUserId === user.id) return true;
  const owns = await db.ownership.findFirst({ where: { artworkId, ownerUserId: user.id, endedAt: null } });
  if (owns) return true;
  const inTransfer = await db.ownershipTransfer.findFirst({
    where: { artworkId, OR: [{ fromUserId: user.id }, { toUserId: user.id }] },
  });
  return !!inTransfer;
}
