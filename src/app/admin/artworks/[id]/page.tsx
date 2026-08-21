import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/Badge";
import { ARTWORK_STATUS_LABEL, ARTWORK_STATUS_TONE, TRANSFER_STATUS_LABEL, TRANSFER_STATUS_TONE } from "@/lib/status-labels";
import { ReviewDecisionPanel } from "@/components/admin/ReviewDecisionPanel";
import { MintPanel } from "@/components/admin/MintPanel";
import { StatusChangePanel } from "@/components/admin/StatusChangePanel";
import { ExceptionalTransferPanel } from "@/components/admin/ExceptionalTransferPanel";
import { ExecuteTransferButton } from "@/components/admin/ExecuteTransferButton";

export default async function AdminArtworkPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!isRegistrar(user)) redirect("/dashboard");
  const { id } = await params;

  const artwork = await db.artwork.findUnique({
    where: { id },
    include: {
      media: { include: { documentFile: { select: { id: true, kind: true, accessLevel: true } } } },
      nftToken: true,
      registrations: { orderBy: { version: "desc" }, take: 1, include: { submittedBy: { select: { displayName: true, email: true } } } },
      transfers: { where: { status: { in: ["READY_FOR_CHAIN", "CHAIN_FAILED", "CHAIN_SUBMITTED"] } }, orderBy: { requestedAt: "desc" }, take: 1 },
    },
  });
  if (!artwork) notFound();

  const latestRegistration = artwork.registrations[0];
  const submitterWallet = latestRegistration
    ? await db.walletConnection.findFirst({ where: { userId: latestRegistration.submittedByUserId, disconnectedAt: null } })
    : null;
  const pendingTransfer = artwork.transfers[0];

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-code text-xs text-muted">{artwork.publicId}</p>
          <h1 className="font-display text-3xl text-ink">{artwork.title}</h1>
          <p className="text-sm text-body">{artwork.artistName}</p>
        </div>
        <StatusBadge status={artwork.status} labels={ARTWORK_STATUS_LABEL} tones={ARTWORK_STATUS_TONE} />
      </div>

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

      <Card variant="plain" className="mt-6">
        <h2 className="mb-4 text-sm font-medium text-muted">작품 상세 정보</h2>
        <dl className="grid grid-cols-2 gap-y-2 text-sm sm:grid-cols-3">
          <dt className="text-muted">제작연도</dt>
          <dd className="col-span-1 text-ink sm:col-span-2">{artwork.creationYear ?? "-"}</dd>
          <dt className="text-muted">재질/기법</dt>
          <dd className="col-span-1 text-ink sm:col-span-2">{artwork.medium ?? "-"}</dd>
          <dt className="text-muted">장르/스타일</dt>
          <dd className="col-span-1 text-ink sm:col-span-2">{artwork.styleCategory ?? "-"}</dd>
          <dt className="text-muted">크기</dt>
          <dd className="col-span-1 text-ink sm:col-span-2">
            {artwork.widthCm && artwork.heightCm
              ? `${artwork.widthCm} × ${artwork.heightCm}${artwork.depthCm ? ` × ${artwork.depthCm}` : ""} ${artwork.dimensionUnit ?? "cm"}`
              : "-"}
          </dd>
          <dt className="text-muted">에디션 정보</dt>
          <dd className="col-span-1 text-ink sm:col-span-2">{artwork.editionInfo ?? "-"}</dd>
        </dl>
      </Card>

      {latestRegistration && (
        <Card variant="plain" className="mt-6">
          <h2 className="mb-2 text-sm font-medium text-muted">제출 정보</h2>
          <p className="text-sm text-ink">
            {latestRegistration.submittedBy.displayName} ({latestRegistration.submittedBy.email})
          </p>
          <p className="text-xs text-muted">
            지갑 연결: {submitterWallet ? <span className="font-code">{submitterWallet.address}</span> : "미연결"}
          </p>
        </Card>
      )}

      {["SUBMITTED", "UNDER_REVIEW"].includes(artwork.status) && (
        <Card variant="plain" className="mt-6">
          <h2 className="mb-4 text-lg font-medium text-ink">심사</h2>
          <ReviewDecisionPanel artworkId={id} />
        </Card>
      )}

      {artwork.status === "APPROVED" && (
        <Card variant="plain" className="mt-6">
          <h2 className="mb-4 text-lg font-medium text-ink">NFT 발행</h2>
          <MintPanel artworkId={id} submitterWalletConnected={!!submitterWallet} />
        </Card>
      )}

      {artwork.nftToken && (
        <Card variant="plain" className="mt-6">
          <h2 className="mb-4 text-lg font-medium text-ink">등기 상태 변경</h2>
          <StatusChangePanel artworkId={id} currentStatus={artwork.status} />
        </Card>
      )}

      {pendingTransfer && (
        <Card variant="plain" className="mt-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-medium text-ink">진행중인 소유권 이전</h2>
            <StatusBadge status={pendingTransfer.status} labels={TRANSFER_STATUS_LABEL} tones={TRANSFER_STATUS_TONE} />
          </div>
          {["READY_FOR_CHAIN", "CHAIN_FAILED"].includes(pendingTransfer.status) ? (
            <ExecuteTransferButton transferId={pendingTransfer.id} />
          ) : (
            <p className="text-sm text-muted">체인 처리중입니다.</p>
          )}
        </Card>
      )}

      {artwork.nftToken && (
        <Card variant="plain" className="mt-6">
          <h2 className="mb-4 text-lg font-medium text-ink">관리자 예외 이전</h2>
          <p className="mb-3 text-xs text-muted-soft">
            분실 회수 등 실물 인도 확인 절차를 생략해야 하는 예외 상황에서만 사용하세요. 모든 실행은 감사 로그에 기록됩니다.
          </p>
          <ExceptionalTransferPanel artworkId={id} />
        </Card>
      )}

      <p className="mt-8 flex gap-4 text-sm">
        <Link href={`/artworks/${id}`} className="text-primary hover:underline">
          등기부 보기 →
        </Link>
        <Link href="/admin" className="text-muted hover:underline">
          ← 관리자 콘솔
        </Link>
      </p>
    </div>
  );
}
