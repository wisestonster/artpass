import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api-route";
import { PUBLICLY_VISIBLE_STATUSES, toPublicArtworkView, truncateAddress } from "@/lib/public-view";
import { getOwnerOf } from "@/lib/chain";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;

  const artwork = await db.artwork.findUnique({
    where: { publicId },
    include: {
      nftToken: true,
      certificate: { include: { versions: { orderBy: { version: "desc" } } } },
      media: {
        where: { kind: { in: ["FRONT", "SIDE", "DETAIL"] } },
        include: { documentFile: { select: { id: true, kind: true, mimeType: true } } },
      },
      chainEvents: { orderBy: [{ blockNumber: "asc" }, { logIndex: "asc" }] },
    },
  });

  if (!artwork || !PUBLICLY_VISIBLE_STATUSES.includes(artwork.status)) {
    return jsonError(404, "NOT_FOUND_OR_NOT_YET_REGISTERED");
  }

  let currentOwnerAddressTruncated: string | null = null;
  if (artwork.nftToken) {
    try {
      const owner = await getOwnerOf(artwork.nftToken.tokenId);
      currentOwnerAddressTruncated = truncateAddress(owner);
    } catch {
      currentOwnerAddressTruncated = null;
    }
  }

  const currentCertificate = artwork.certificate?.versions.find((v) => !v.supersededAt) ?? null;

  const provenance = artwork.chainEvents.map((ev) => {
    const payload = ev.payload ? (JSON.parse(ev.payload) as Record<string, unknown>) : {};
    return {
      eventName: ev.eventName,
      txHash: ev.txHash,
      blockNumber: ev.blockNumber,
      occurredAt: ev.blockTimestamp,
      from: typeof payload.from === "string" ? truncateAddress(payload.from) : undefined,
      to: typeof payload.to === "string" ? truncateAddress(payload.to) : undefined,
    };
  });

  return NextResponse.json({
    artwork: toPublicArtworkView(artwork),
    images: artwork.media.map((m) => ({ kind: m.kind, fileId: m.documentFile.id })),
    nft: artwork.nftToken
      ? {
          tokenId: artwork.nftToken.tokenId,
          contractAddress: artwork.nftToken.contractAddress,
          chainId: artwork.nftToken.chainId,
          mintedAt: artwork.nftToken.mintedAt,
          currentOwnerAddressTruncated,
        }
      : null,
    certificate: currentCertificate
      ? {
          version: currentCertificate.version,
          documentHash: currentCertificate.documentHash,
          cidLocal: currentCertificate.cidLocal,
          issuedAt: currentCertificate.issuedAt,
        }
      : null,
    provenance,
  });
}
