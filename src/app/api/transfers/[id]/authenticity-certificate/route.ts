import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { checkCsrf, jsonError } from "@/lib/api-route";
import { verifyWalletNonce } from "@/lib/wallet-nonce";
import { logAudit, notify } from "@/lib/audit";
import {
  buildAuthenticityCertificatePayload,
  hashAuthenticityCertificatePayload,
  renderAuthenticityCertificateHtml,
} from "@/lib/authenticity-certificate";
import type { CertificateImageRef } from "@/lib/certificate";

const schema = z.object({
  artistName: z.string().min(1).max(200),
  artworkTitle: z.string().min(1).max(300),
  purchaseDate: z.string().refine((s) => !isNaN(Date.parse(s)), "유효한 날짜가 아닙니다."),
  purchasePlace: z.string().min(1).max(300),
  warrantyContent: z.string().min(1).max(4000),
  otherInfo: z.string().max(4000).optional(),
  nonce: z.string().min(1),
  signature: z.string().regex(/^0x[0-9a-fA-F]+$/),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const csrfFail = checkCsrf(req);
  if (csrfFail) return csrfFail;

  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  const { id } = await params;

  const transfer = await db.ownershipTransfer.findUnique({
    where: { id },
    include: {
      to: true,
      artwork: {
        select: {
          id: true,
          publicId: true,
          media: { where: { kind: "FRONT" }, include: { documentFile: { select: { id: true, sha256: true } } } },
        },
      },
    },
  });
  if (!transfer) return jsonError(404, "TRANSFER_NOT_FOUND");
  if (transfer.fromUserId !== user.id) return jsonError(403, "NOT_THE_SELLER");
  if (transfer.status !== "COMPLETED") return jsonError(409, "TRANSFER_NOT_COMPLETED");
  if (!transfer.toUserId || !transfer.to) return jsonError(409, "TRANSFER_NOT_COMPLETED");

  const existing = await db.authenticityCertificate.findUnique({ where: { transferId: id } });
  if (existing) return jsonError(409, "ALREADY_ISSUED");

  const wallet = await db.walletConnection.findFirst({ where: { userId: user.id, disconnectedAt: null } });
  if (!wallet) return jsonError(409, "WALLET_NOT_CONNECTED");

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "INVALID_INPUT", { issues: parsed.error.issues });
  const { artistName, artworkTitle, purchaseDate, purchasePlace, warrantyContent, otherInfo, nonce, signature } = parsed.data;

  const verification = await verifyWalletNonce({
    address: wallet.address,
    purpose: "CERTIFICATE_ISSUE",
    nonce,
    signature: signature as `0x${string}`,
  });
  if (!verification.ok) return jsonError(400, "SIGNATURE_VERIFICATION_FAILED", { reason: verification.reason });

  const issuedAt = new Date();
  const frontMedia = transfer.artwork.media[0];
  const frontImage: CertificateImageRef | null = frontMedia
    ? { documentFileId: frontMedia.documentFile.id, sha256: frontMedia.documentFile.sha256 }
    : null;
  const payload = buildAuthenticityCertificatePayload({
    transferId: transfer.id,
    artworkId: transfer.artwork.id,
    artworkPublicId: transfer.artwork.publicId,
    artistName,
    artworkTitle,
    purchaseDate: new Date(purchaseDate),
    purchasePlace,
    warrantyContent,
    otherInfo: otherInfo ?? null,
    issuedByAddress: wallet.address,
    issuedByName: user.displayName,
    issuedToName: transfer.to.displayName,
    issuedAt,
    frontImage,
  });
  const documentHash = hashAuthenticityCertificatePayload(payload);

  const certificate = await db.authenticityCertificate.create({
    data: {
      transferId: transfer.id,
      artworkId: transfer.artwork.id,
      issuedByUserId: user.id,
      issuedToUserId: transfer.toUserId,
      artistName,
      artworkTitle,
      purchaseDate: new Date(purchaseDate),
      purchasePlace,
      warrantyContent,
      otherInfo: otherInfo ?? null,
      frontImageFileId: frontImage?.documentFileId ?? null,
      frontImageSha256: frontImage?.sha256 ?? null,
      walletAddress: wallet.address,
      signature,
      signedMessage: verification.message,
      documentHash,
      issuedAt,
    },
  });

  await logAudit({
    actorUserId: user.id,
    action: "AUTHENTICITY_CERTIFICATE_ISSUED",
    targetType: "OWNERSHIP_TRANSFER",
    targetId: transfer.id,
    metadata: { artworkId: transfer.artwork.id, documentHash },
  });
  await notify({
    userId: transfer.toUserId,
    type: "AUTHENTICITY_CERTIFICATE_ISSUED",
    payload: { artworkId: transfer.artwork.id, transferId: transfer.id },
  });

  return NextResponse.json({ id: certificate.id });
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED");
  const { id } = await params;

  const transfer = await db.ownershipTransfer.findUnique({
    where: { id },
    include: {
      artwork: { select: { id: true, publicId: true } },
      authenticityCertificate: { include: { issuedBy: { select: { displayName: true } }, issuedTo: { select: { displayName: true } } } },
    },
  });
  if (!transfer) return jsonError(404, "TRANSFER_NOT_FOUND");

  const canView = transfer.fromUserId === user.id || transfer.toUserId === user.id || isRegistrar(user);
  if (!canView) return jsonError(403, "FORBIDDEN");

  const certificate = transfer.authenticityCertificate;
  if (!certificate) return jsonError(404, "CERTIFICATE_NOT_ISSUED");

  const payload = buildAuthenticityCertificatePayload({
    transferId: transfer.id,
    artworkId: transfer.artwork.id,
    artworkPublicId: transfer.artwork.publicId,
    artistName: certificate.artistName,
    artworkTitle: certificate.artworkTitle,
    purchaseDate: certificate.purchaseDate,
    purchasePlace: certificate.purchasePlace,
    warrantyContent: certificate.warrantyContent,
    otherInfo: certificate.otherInfo,
    issuedByAddress: certificate.walletAddress,
    issuedByName: certificate.issuedBy.displayName,
    issuedToName: certificate.issuedTo.displayName,
    issuedAt: certificate.issuedAt,
    frontImage:
      certificate.frontImageFileId && certificate.frontImageSha256
        ? { documentFileId: certificate.frontImageFileId, sha256: certificate.frontImageSha256 }
        : null,
  });

  const artworkPageUrl = new URL(`/artworks/${transfer.artwork.id}`, req.nextUrl.origin).toString();
  const html = renderAuthenticityCertificateHtml({
    payload,
    documentHash: certificate.documentHash as `0x${string}`,
    signature: certificate.signature,
    artworkPageUrl,
  });

  return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
