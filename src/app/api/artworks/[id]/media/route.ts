import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { saveArtworkImage, InvalidFileError } from "@/lib/storage";
import { logAudit } from "@/lib/audit";

const MEDIA_KINDS = ["FRONT", "SIDE", "DETAIL"] as const;
type MediaKind = (typeof MEDIA_KINDS)[number];

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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

  const form = await req.formData().catch(() => null);
  if (!form) return jsonError(400, "INVALID_FORM_DATA");

  const kind = form.get("kind");
  const file = form.get("file");
  if (typeof kind !== "string" || !MEDIA_KINDS.includes(kind as MediaKind)) {
    return jsonError(400, "INVALID_KIND", { allowed: MEDIA_KINDS });
  }
  if (!(file instanceof File)) return jsonError(400, "FILE_REQUIRED");

  const buffer = Buffer.from(await file.arrayBuffer());
  const documentVersion = (await db.artworkRegistration.count({ where: { artworkId: id } })) + 1;

  let documentFile;
  try {
    documentFile = await saveArtworkImage({
      artworkId: id,
      documentVersion,
      kind: kind as MediaKind,
      mimeType: file.type,
      buffer,
      accessLevel: "PUBLIC",
      uploadedByUserId: user.id,
    });
  } catch (err) {
    if (err instanceof InvalidFileError) return jsonError(400, "INVALID_FILE", { detail: err.message });
    throw err;
  }

  // A given media kind is single-slot per artwork: replace the prior upload for this kind.
  const media = await db.artworkMedia.upsert({
    where: { artworkId_kind: { artworkId: id, kind } },
    update: { documentFileId: documentFile.id },
    create: { artworkId: id, kind, documentFileId: documentFile.id },
  });

  await logAudit({
    actorUserId: user.id,
    action: "ARTWORK_MEDIA_UPLOADED",
    targetType: "ARTWORK",
    targetId: id,
    metadata: { kind, documentFileId: documentFile.id },
  });

  return NextResponse.json(media, { status: 201 });
}
