import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { buildCertificatePayload, hashCertificatePayload, canonicalJsonBuffer, type CertificateImageRef } from "@/lib/certificate";
import { saveGeneratedDocument } from "@/lib/storage";
import { updateCertificateOnChain } from "@/lib/chain";
import { logAudit } from "@/lib/audit";

/** Re-issues the certificate (new version), e.g. after correcting a typo post-mint. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  if (!isRegistrar(user)) return jsonError(403, "FORBIDDEN");
  const { id } = await params;

  const artwork = await db.artwork.findUnique({
    where: { id },
    include: {
      nftToken: true,
      certificate: { include: { versions: { orderBy: { version: "desc" }, take: 1 } } },
      media: { include: { documentFile: { select: { id: true, sha256: true } } } },
    },
  });
  if (!artwork) return jsonError(404, "ARTWORK_NOT_FOUND");
  if (!artwork.nftToken || !artwork.certificate) {
    return jsonError(409, "ARTWORK_NOT_MINTED");
  }

  const nextVersion = artwork.certificate.currentVersion + 1;
  const issuedAt = new Date();
  const frontMedia = artwork.media.find((m) => m.kind === "FRONT");
  const frontImage: CertificateImageRef | null = frontMedia
    ? { documentFileId: frontMedia.documentFile.id, sha256: frontMedia.documentFile.sha256 }
    : null;
  const payload = buildCertificatePayload(artwork, nextVersion, issuedAt, frontImage);
  const documentHash = hashCertificatePayload(payload);

  const documentFile = await saveGeneratedDocument({
    artworkId: id,
    documentVersion: nextVersion,
    kind: "CERTIFICATE",
    ext: "json",
    mimeType: "application/json",
    buffer: canonicalJsonBuffer(payload),
    accessLevel: "PUBLIC",
    uploadedByUserId: user.id,
  });

  const chainResult = await updateCertificateOnChain({
    tokenId: artwork.nftToken.tokenId,
    documentHash,
    cid: documentFile.cidLocal,
  });

  const previousVersion = artwork.certificate.versions[0];

  await db.$transaction([
    ...(previousVersion
      ? [db.certificateVersion.update({ where: { id: previousVersion.id }, data: { supersededAt: issuedAt } })]
      : []),
    db.certificateVersion.create({
      data: {
        certificateId: artwork.certificate.id,
        version: nextVersion,
        documentFileId: documentFile.id,
        documentHash,
        cidLocal: documentFile.cidLocal,
        issuedAt,
      },
    }),
    db.certificate.update({ where: { id: artwork.certificate.id }, data: { currentVersion: nextVersion } }),
    db.blockchainTransaction.create({
      data: {
        txHash: chainResult.txHash,
        kind: "CERT_UPDATE",
        status: "CONFIRMED",
        artworkId: id,
        blockNumber: chainResult.blockNumber,
        confirmedAt: new Date(),
      },
    }),
  ]);

  await logAudit({
    actorUserId: user.id,
    action: "CERTIFICATE_REISSUED",
    targetType: "ARTWORK",
    targetId: id,
    metadata: { version: nextVersion, txHash: chainResult.txHash },
  });

  return NextResponse.json({ artworkId: id, version: nextVersion, documentHash, txHash: chainResult.txHash });
}
