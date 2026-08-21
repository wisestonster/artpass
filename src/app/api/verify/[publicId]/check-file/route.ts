import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api-route";
import { sha256Hex } from "@/lib/storage";

export async function POST(req: NextRequest, { params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;

  const artwork = await db.artwork.findUnique({
    where: { publicId },
    include: { certificate: { include: { versions: { orderBy: { version: "desc" } } } } },
  });
  if (!artwork?.certificate) return jsonError(404, "CERTIFICATE_NOT_FOUND");

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return jsonError(400, "FILE_REQUIRED");

  const buffer = Buffer.from(await file.arrayBuffer());
  const uploadedHash = `0x${sha256Hex(buffer)}`;

  const currentVersion = artwork.certificate.versions.find((v) => !v.supersededAt);
  const matchedVersion = artwork.certificate.versions.find((v) => v.documentHash === uploadedHash);

  if (!matchedVersion) {
    return NextResponse.json({ result: "NO_MATCH", uploadedHash });
  }
  if (currentVersion && matchedVersion.id === currentVersion.id) {
    return NextResponse.json({ result: "MATCH_CURRENT", uploadedHash, version: matchedVersion.version });
  }
  return NextResponse.json({
    result: "MATCH_SUPERSEDED",
    uploadedHash,
    version: matchedVersion.version,
    supersededAt: matchedVersion.supersededAt,
  });
}
