import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { jsonError } from "@/lib/api-route";
import { readStoredFile } from "@/lib/storage";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await params;

  const file = await db.documentFile.findUnique({ where: { id: fileId } });
  if (!file) return jsonError(404, "FILE_NOT_FOUND");

  if (file.accessLevel !== "PUBLIC") {
    const user = await getCurrentUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED");

    if (!isRegistrar(user)) {
      const isUploader = file.uploadedByUserId === user.id;
      const isArtworkCreator = file.artworkId
        ? !!(await db.artwork.findFirst({ where: { id: file.artworkId, createdByUserId: user.id } }))
        : false;
      if (!isUploader && !isArtworkCreator) return jsonError(403, "FORBIDDEN");
    }
  }

  const buffer = await readStoredFile(file.storagePath);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "content-type": file.mimeType,
      "cache-control": file.accessLevel === "PUBLIC" ? "public, max-age=31536000, immutable" : "private, no-store",
    },
  });
}
