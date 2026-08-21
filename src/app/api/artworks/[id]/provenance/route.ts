import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { jsonError } from "@/lib/api-route";
import { canViewArtwork } from "@/lib/access";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  const { id } = await params;

  const artwork = await db.artwork.findUnique({ where: { id } });
  if (!artwork) return jsonError(404, "ARTWORK_NOT_FOUND");
  if (!(await canViewArtwork(user, id))) return jsonError(403, "FORBIDDEN");

  const [ownerships, transfers, chainEvents, registrations] = await Promise.all([
    db.ownership.findMany({
      where: { artworkId: id },
      orderBy: { startedAt: "asc" },
      include: { owner: { select: { id: true, displayName: true, email: true } } },
    }),
    db.ownershipTransfer.findMany({
      where: { artworkId: id },
      orderBy: { requestedAt: "asc" },
      include: {
        from: { select: { id: true, displayName: true, email: true } },
        to: { select: { id: true, displayName: true, email: true } },
      },
    }),
    db.chainEvent.findMany({ where: { artworkId: id }, orderBy: [{ blockNumber: "asc" }, { logIndex: "asc" }] }),
    db.artworkRegistration.findMany({
      where: { artworkId: id },
      orderBy: { version: "asc" },
      include: { reviews: true, submittedBy: { select: { id: true, displayName: true, email: true } } },
    }),
  ]);

  return NextResponse.json({ ownerships, transfers, chainEvents, registrations });
}
