import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api-route";
import { readStoredFile } from "@/lib/storage";
import { renderCertificateHtml, renderQrSvg, verifyUrlForPublicId, type CertificatePayload } from "@/lib/certificate";

export async function GET(req: NextRequest, { params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;
  const format = req.nextUrl.searchParams.get("format") === "html" ? "html" : "json";

  const artwork = await db.artwork.findUnique({
    where: { publicId },
    include: {
      nftToken: true,
      certificate: { include: { versions: { orderBy: { version: "desc" } } } },
    },
  });
  if (!artwork?.certificate) return jsonError(404, "CERTIFICATE_NOT_FOUND");

  const current = artwork.certificate.versions.find((v) => !v.supersededAt) ?? artwork.certificate.versions[0];
  if (!current) return jsonError(404, "CERTIFICATE_NOT_FOUND");

  const documentFile = await db.documentFile.findUnique({ where: { id: current.documentFileId } });
  if (!documentFile) return jsonError(404, "CERTIFICATE_FILE_MISSING");

  const raw = await readStoredFile(documentFile.storagePath);

  if (format === "json") {
    return new NextResponse(new Uint8Array(raw), {
      headers: { "content-type": "application/json", "content-disposition": `attachment; filename="${publicId}-certificate-v${current.version}.json"` },
    });
  }

  const payload = JSON.parse(raw.toString("utf-8")) as CertificatePayload;
  const verifyUrl = verifyUrlForPublicId(publicId);
  const qrSvg = await renderQrSvg(verifyUrl);
  const html = renderCertificateHtml({
    payload,
    documentHash: current.documentHash as `0x${string}`,
    qrSvg,
    verifyUrl,
    onChain: artwork.nftToken
      ? {
          tokenId: artwork.nftToken.tokenId,
          contractAddress: artwork.nftToken.contractAddress,
          chainId: artwork.nftToken.chainId,
          mintTxHash: artwork.nftToken.mintTxHash,
        }
      : null,
  });

  return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
