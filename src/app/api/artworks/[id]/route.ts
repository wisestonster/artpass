import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { logAudit } from "@/lib/audit";
import { canViewArtwork } from "@/lib/access";
import { deleteArtworkStorage } from "@/lib/storage";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  const { id } = await params;

  const artwork = await db.artwork.findUnique({
    where: { id },
    include: {
      media: { include: { documentFile: { select: { id: true, kind: true, mimeType: true, accessLevel: true } } } },
      registrations: { orderBy: { version: "desc" }, include: { reviews: true } },
      nftToken: true,
      certificate: { include: { versions: { orderBy: { version: "desc" } } } },
      ownerships: { where: { endedAt: null }, include: { owner: { select: { id: true, displayName: true, email: true } } } },
    },
  });
  if (!artwork) return jsonError(404, "ARTWORK_NOT_FOUND");
  if (!(await canViewArtwork(user, id))) return jsonError(403, "FORBIDDEN");

  return NextResponse.json(artwork);
}

const patchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  artistName: z.string().trim().min(1).max(120).optional(),
  creationYear: z.number().int().min(1000).max(3000).nullable().optional(),
  medium: z.string().trim().max(200).nullable().optional(),
  styleCategory: z.string().trim().max(80).nullable().optional(),
  widthCm: z.number().positive().nullable().optional(),
  heightCm: z.number().positive().nullable().optional(),
  depthCm: z.number().positive().nullable().optional(),
  dimensionUnit: z.string().trim().max(10).nullable().optional(),
  editionInfo: z.string().trim().max(120).nullable().optional(),
  storageLocationNote: z.string().trim().max(300).nullable().optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  const { id } = await params;

  const artwork = await db.artwork.findUnique({ where: { id } });
  if (!artwork) return jsonError(404, "ARTWORK_NOT_FOUND");
  if (artwork.createdByUserId !== user.id && !isRegistrar(user)) return jsonError(403, "FORBIDDEN");
  if (!["DRAFT", "REJECTED"].includes(artwork.status)) {
    return jsonError(409, "ARTWORK_NOT_EDITABLE", { status: artwork.status });
  }

  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "INVALID_INPUT", { issues: parsed.error.issues });

  const updated = await db.artwork.update({
    where: { id },
    data: {
      ...parsed.data,
      status: artwork.status === "REJECTED" ? "DRAFT" : artwork.status,
    },
  });

  await logAudit({ actorUserId: user.id, action: "ARTWORK_UPDATED", targetType: "ARTWORK", targetId: id });

  return NextResponse.json(updated);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  const { id } = await params;

  const artwork = await db.artwork.findUnique({ where: { id } });
  if (!artwork) return jsonError(404, "ARTWORK_NOT_FOUND");
  if (artwork.createdByUserId !== user.id) return jsonError(403, "FORBIDDEN");
  if (artwork.status !== "DRAFT") {
    return jsonError(409, "ARTWORK_NOT_DELETABLE", { status: artwork.status });
  }

  const media = await db.artworkMedia.findMany({ where: { artworkId: id }, select: { documentFileId: true } });
  const documentFileIds = media.map((m) => m.documentFileId);

  await db.$transaction([
    db.artwork.delete({ where: { id } }),
    ...(documentFileIds.length > 0 ? [db.documentFile.deleteMany({ where: { id: { in: documentFileIds } } })] : []),
  ]);

  await deleteArtworkStorage(id).catch(() => undefined);

  await logAudit({
    actorUserId: user.id,
    action: "ARTWORK_DRAFT_DELETED",
    targetType: "ARTWORK",
    targetId: id,
    metadata: { title: artwork.title },
  });

  return NextResponse.json({ id });
}
