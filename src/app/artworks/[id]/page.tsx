import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { db } from "@/lib/db";
import { canViewArtwork } from "@/lib/access";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/Badge";
import { Alert } from "@/components/ui/Alert";
import { ARTWORK_STATUS_LABEL, ARTWORK_STATUS_TONE } from "@/lib/status-labels";
import { IssueAuthenticityCertificateButton } from "@/components/transfer/IssueAuthenticityCertificateButton";

export default async function ArtworkDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const { id } = await params;
  if (!user) redirect(`/login?next=/artworks/${id}`);

  const artwork = await db.artwork.findUnique({
    where: { id },
    include: {
      media: { include: { documentFile: { select: { id: true, kind: true } } } },
      nftToken: true,
      certificate: { include: { versions: { orderBy: { version: "desc" } } } },
      ownerships: { orderBy: { startedAt: "asc" }, include: { owner: { select: { displayName: true, email: true } } } },
      registrations: { orderBy: { version: "desc" }, include: { reviews: true, submittedBy: { select: { displayName: true } } } },
      transfers: { orderBy: { requestedAt: "desc" }, include: { authenticityCertificate: true } },
    },
  });
  if (!artwork) notFound();
  if (!(await canViewArtwork(user, id))) redirect("/dashboard");

  const currentOwnership = artwork.ownerships.find((o) => !o.endedAt);
  const isCurrentOwner = currentOwnership?.owner.email === user.email;
  const currentCert = artwork.certificate?.versions.find((v) => !v.supersededAt);
  const artworkImages = artwork.media.filter((m) => m.kind === "FRONT" || m.kind === "SIDE" || m.kind === "DETAIL");

  const myIssuableTransfer = artwork.transfers.find(
    (t) => t.status === "COMPLETED" && t.fromUserId === user.id && !t.authenticityCertificate,
  );
  const myViewableTransfer = artwork.transfers.find(
    (t) => t.status === "COMPLETED" && t.toUserId === user.id && t.authenticityCertificate,
  );
  const myWallet = myIssuableTransfer
    ? await db.walletConnection.findFirst({ where: { userId: user.id, disconnectedAt: null } })
    : null;

  return (
    <div className="mx-auto max-w-4xl px-6 py-16">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-code text-xs text-muted">{artwork.publicId}</p>
          <h1 className="font-display text-3xl text-ink">{artwork.title}</h1>
          <p className="mt-1 text-sm text-body">{artwork.artistName}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={artwork.status} labels={ARTWORK_STATUS_LABEL} tones={ARTWORK_STATUS_TONE} />
          {isRegistrar(user) && (
            <LinkButton href={`/admin/artworks/${id}`} variant="secondary" size="sm">
              관리자 보기
            </LinkButton>
          )}
        </div>
      </div>

      {artwork.reconciliationRequired && (
        <Alert tone="warning" >
          <>온체인 기록과 DB 소유자가 일치하지 않습니다. 관리자 확인이 필요합니다 (RECONCILIATION_REQUIRED).</>
        </Alert>
      )}

      {/* 1. 작품 표시부 */}
      <Card variant="plain" className="mt-8">
        <h2 className="mb-4 text-lg font-medium text-ink">작품 정보</h2>
        <dl className="grid grid-cols-2 gap-y-2 text-sm sm:grid-cols-3">
          <dt className="text-muted">제작연도</dt>
          <dd className="col-span-2 text-ink sm:col-span-2">{artwork.creationYear ?? "-"}</dd>
          <dt className="text-muted">재질/기법</dt>
          <dd className="col-span-2 text-ink sm:col-span-2">{artwork.medium ?? "-"}</dd>
          <dt className="text-muted">크기</dt>
          <dd className="col-span-2 text-ink sm:col-span-2">
            {artwork.widthCm && artwork.heightCm
              ? `${artwork.widthCm} × ${artwork.heightCm}${artwork.depthCm ? ` × ${artwork.depthCm}` : ""} ${artwork.dimensionUnit ?? "cm"}`
              : "-"}
          </dd>
          <dt className="text-muted">에디션</dt>
          <dd className="col-span-2 text-ink sm:col-span-2">{artwork.editionInfo ?? "-"}</dd>
        </dl>

        {artworkImages.length > 0 && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {artworkImages.map((m) => (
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
      </Card>

      {/* 2. 현재 권리 상태 */}
      <Card variant="plain" className="mt-6">
        <h2 className="mb-4 text-lg font-medium text-ink">현재 권리 상태</h2>
        <dl className="grid grid-cols-2 gap-y-2 text-sm sm:grid-cols-3">
          <dt className="text-muted">현재 소유자</dt>
          <dd className="col-span-2 text-ink sm:col-span-2">
            {currentOwnership ? `${currentOwnership.owner.displayName} (${currentOwnership.owner.email})` : "-"}
          </dd>
          {artwork.nftToken && (
            <>
              <dt className="text-muted">NFT Token ID</dt>
              <dd className="col-span-2 font-code text-ink sm:col-span-2">#{artwork.nftToken.tokenId}</dd>
              <dt className="text-muted">컨트랙트</dt>
              <dd className="col-span-2 break-all font-code text-xs text-ink sm:col-span-2">
                {artwork.nftToken.contractAddress}
              </dd>
            </>
          )}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          {artwork.status === "REGISTERED" && (
            <LinkButton href={`/artworks/${id}/certificate`} variant="secondary" size="sm">
              진품확인서 보기
            </LinkButton>
          )}
          {artwork.status === "REGISTERED" && myIssuableTransfer && (
            <IssueAuthenticityCertificateButton
              transferId={myIssuableTransfer.id}
              artworkId={id}
              defaultArtistName={artwork.artistName}
              defaultArtworkTitle={artwork.title}
              defaultPurchaseDate={
                (myIssuableTransfer.completedAt ?? new Date()).toISOString().slice(0, 10)
              }
              expectedAddress={myWallet?.address ?? null}
            />
          )}
          {artwork.status === "REGISTERED" && myViewableTransfer && (
            <LinkButton
              href={`/artworks/${id}/transfers/${myViewableTransfer.id}/authenticity-certificate`}
              variant="secondary"
              size="sm"
            >
              진품증명서 보기
            </LinkButton>
          )}
          {artwork.status === "REGISTERED" && isCurrentOwner && (
            <LinkButton href={`/artworks/${id}/transfer`} size="sm">
              소유권 이전
            </LinkButton>
          )}
          {artwork.status === "REGISTERED" && (
            <LinkButton href={`/verify/${artwork.publicId}`} variant="secondary" size="sm">
              공개 검증 페이지
            </LinkButton>
          )}
        </div>
      </Card>

      {/* 3. 소유권 이전 이력 */}
      <Card variant="plain" className="mt-6">
        <h2 className="mb-4 text-lg font-medium text-ink">소유권 이전 이력</h2>
        {artwork.ownerships.length === 0 ? (
          <p className="text-sm text-muted">이력이 없습니다.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {artwork.ownerships.map((o) => (
              <li key={o.id} className="flex justify-between border-b border-hairline-soft pb-2">
                <span className="text-ink">{o.owner.displayName}</span>
                <span className="text-muted">
                  {new Date(o.startedAt).toLocaleDateString("ko-KR")} ~{" "}
                  {o.endedAt ? new Date(o.endedAt).toLocaleDateString("ko-KR") : "현재"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* 4. 문서/검증 이력 */}
      <Card variant="plain" className="mt-6">
        <h2 className="mb-4 text-lg font-medium text-ink">문서 및 심사 이력</h2>
        <ul className="flex flex-col gap-3 text-sm">
          {artwork.registrations.map((r) => (
            <li key={r.id} className="border-b border-hairline-soft pb-3">
              <p className="text-ink">
                v{r.version} · {r.submittedBy.displayName} 제출 · {r.status}
              </p>
              {r.reviews.map((rev) => (
                <p key={rev.id} className="mt-1 text-xs text-muted">
                  {rev.decision === "APPROVED" ? "승인" : "반려"}
                  {rev.comment ? ` — ${rev.comment}` : ""}
                </p>
              ))}
            </li>
          ))}
          {currentCert && (
            <li className="pt-1 text-xs text-muted">
              현재 인증서 v{currentCert.version} · 해시{" "}
              <span className="font-code">{currentCert.documentHash.slice(0, 18)}…</span>
            </li>
          )}
        </ul>
      </Card>

      <p className="mt-8">
        <Link href="/dashboard" className="text-sm text-primary hover:underline">
          ← 대시보드로
        </Link>
      </p>
    </div>
  );
}
