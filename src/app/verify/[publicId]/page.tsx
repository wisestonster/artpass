import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PUBLICLY_VISIBLE_STATUSES, toPublicArtworkView, truncateAddress } from "@/lib/public-view";
import { getOwnerOf } from "@/lib/chain";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { CheckFileForm } from "@/components/verify/CheckFileForm";

export default async function PublicVerifyPage({ params }: { params: Promise<{ publicId: string }> }) {
  const { publicId } = await params;

  const artwork = await db.artwork.findUnique({
    where: { publicId },
    include: {
      nftToken: true,
      certificate: { include: { versions: { orderBy: { version: "desc" } } } },
      media: { where: { kind: { in: ["FRONT", "SIDE", "DETAIL"] } }, include: { documentFile: { select: { id: true, kind: true } } } },
      chainEvents: { orderBy: [{ blockNumber: "asc" }, { logIndex: "asc" }] },
    },
  });

  if (!artwork || !PUBLICLY_VISIBLE_STATUSES.includes(artwork.status)) notFound();

  let ownerTruncated: string | null = null;
  if (artwork.nftToken) {
    ownerTruncated = await getOwnerOf(artwork.nftToken.tokenId).then(truncateAddress).catch(() => null);
  }
  const view = toPublicArtworkView(artwork);
  const currentCert = artwork.certificate?.versions.find((v) => !v.supersededAt);

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <span className="rounded-pill bg-success/15 px-3 py-1 text-xs font-medium text-[#2f6b40]">등록된 작품입니다</span>
      <h1 className="mt-4 font-display text-3xl text-ink">{view.title}</h1>
      <p className="mt-1 text-sm text-body">{view.artistName}</p>
      <p className="mt-1 font-code text-xs text-muted">{view.publicId}</p>

      {artwork.media.length > 0 && (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {artwork.media.map((m) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={m.id}
              src={`/api/files/${m.documentFile.id}`}
              alt={m.kind}
              className="aspect-square w-full rounded-md border border-hairline object-cover"
            />
          ))}
        </div>
      )}

      <Card variant="plain" className="mt-8">
        <h2 className="mb-4 text-lg font-medium text-ink">등록 정보</h2>
        <dl className="flex flex-col gap-y-2.5 text-sm sm:grid sm:grid-cols-3 sm:gap-y-2">
          <div className="flex items-baseline justify-between gap-3 sm:contents">
            <dt className="shrink-0 text-muted">제작연도</dt>
            <dd className="text-right text-ink sm:col-span-2 sm:text-left">{view.creationYear ?? "-"}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 sm:contents">
            <dt className="shrink-0 text-muted">재질/기법</dt>
            <dd className="text-right text-ink sm:col-span-2 sm:text-left">{view.medium ?? "-"}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 sm:contents">
            <dt className="shrink-0 text-muted">크기</dt>
            <dd className="text-right text-ink sm:col-span-2 sm:text-left">
              {view.dimensions.widthCm && view.dimensions.heightCm
                ? `${view.dimensions.widthCm} × ${view.dimensions.heightCm} ${view.dimensions.unit ?? "cm"}`
                : "-"}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 sm:contents">
            <dt className="shrink-0 text-muted">현재 소유자 지갑</dt>
            <dd className="text-right font-code text-ink sm:col-span-2 sm:text-left">{ownerTruncated ?? "-"}</dd>
          </div>
          {artwork.nftToken && (
            <div className="flex items-baseline justify-between gap-3 sm:contents">
              <dt className="shrink-0 text-muted">NFT Token ID</dt>
              <dd className="text-right font-code text-ink sm:col-span-2 sm:text-left">#{artwork.nftToken.tokenId}</dd>
            </div>
          )}
        </dl>
        {currentCert && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <LinkButton href={`/api/verify/${publicId}/certificate?format=html`} variant="secondary" size="sm">
              진품확인서 보기
            </LinkButton>
            <LinkButton href={`/api/verify/${publicId}/certificate?format=json`} variant="secondary" size="sm">
              문서 다운로드
            </LinkButton>
          </div>
        )}
      </Card>

      <Card variant="plain" className="mt-6">
        <h2 className="mb-4 text-lg font-medium text-ink">등록·이전 이력</h2>
        {artwork.chainEvents.length === 0 ? (
          <p className="text-sm text-muted">이력이 없습니다.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {artwork.chainEvents.map((ev) => (
              <li
                key={ev.id}
                className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-hairline-soft pb-2"
              >
                <span className="text-ink">{ev.eventName}</span>
                <span className="shrink-0 font-code text-xs text-muted">
                  {new Date(ev.blockTimestamp).toLocaleString("ko-KR")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card variant="plain" className="mt-6">
        <h2 className="mb-2 text-lg font-medium text-ink">인증서 파일 검증</h2>
        <p className="mb-4 text-sm text-muted">다운로드한 인증서 파일을 업로드하면 온체인 문서 해시와 대조합니다.</p>
        <CheckFileForm publicId={publicId} />
      </Card>
    </div>
  );
}
