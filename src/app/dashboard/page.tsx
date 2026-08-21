import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/Badge";
import { ArtworkCard, ArtworkCardGrid } from "@/components/ui/ArtworkCard";
import { Pagination } from "@/components/ui/Pagination";
import { DeleteDraftArtworkButton } from "@/components/registration/DeleteDraftArtworkButton";
import { TRANSFER_STATUS_LABEL, TRANSFER_STATUS_TONE } from "@/lib/status-labels";

const PAGE_SIZE = 9;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const { page: pageParam } = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);

  const owned = await db.ownership.findMany({ where: { ownerUserId: user.id, endedAt: null }, select: { artworkId: true } });
  const ownedIds = owned.map((o) => o.artworkId);
  const artworksWhere = { OR: [{ createdByUserId: user.id }, { id: { in: ownedIds } }] };

  const totalArtworks = await db.artwork.count({ where: artworksWhere });
  const totalPages = Math.max(1, Math.ceil(totalArtworks / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);

  const artworks = await db.artwork.findMany({
    where: artworksWhere,
    orderBy: { updatedAt: "desc" },
    skip: (currentPage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    include: { media: { where: { kind: "FRONT" }, include: { documentFile: { select: { id: true } } } } },
  });

  const transfers = await db.ownershipTransfer.findMany({
    where: {
      OR: [{ fromUserId: user.id }, { toUserId: user.id }, { toEmail: user.email }],
      status: { in: ["REQUESTED", "ACCEPTED", "HANDOVER_PENDING", "READY_FOR_CHAIN", "CHAIN_SUBMITTED"] },
    },
    include: { artwork: { select: { id: true, title: true, publicId: true } } },
    orderBy: { requestedAt: "desc" },
  });

  return (
    <div className="mx-auto max-w-6xl px-6 py-16">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-ink">대시보드</h1>
          <p className="mt-2 text-sm text-body">{user.displayName}님, 안녕하세요.</p>
        </div>
        <div className="flex gap-2">
          {isRegistrar(user) && (
            <LinkButton href="/admin" variant="secondary">
              관리자 콘솔
            </LinkButton>
          )}
          <LinkButton href="/register/new">새 작품 등록</LinkButton>
        </div>
      </div>

      {transfers.length > 0 && (
        <Card variant="plain" className="mt-8">
          <h2 className="mb-4 text-lg font-medium text-ink">진행중인 소유권 이전</h2>
          <ul className="flex flex-col gap-3">
            {transfers.map((t) => (
              <li key={t.id} className="flex items-center justify-between rounded-md border border-hairline-soft px-4 py-3">
                <div>
                  <Link href={`/artworks/${t.artwork.id}/transfer`} className="text-sm font-medium text-ink hover:underline">
                    {t.artwork.title}
                  </Link>
                  <p className="text-xs text-muted">{t.fromUserId === user.id ? "내가 양도인" : "내가 양수인"}</p>
                </div>
                <StatusBadge status={t.status} labels={TRANSFER_STATUS_LABEL} tones={TRANSFER_STATUS_TONE} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card variant="plain" className="mt-8">
        <h2 className="mb-4 text-lg font-medium text-ink">내 작품 ({totalArtworks})</h2>
        {artworks.length === 0 ? (
          <p className="text-sm text-muted">등록된 작품이 없습니다. 새 작품을 등록해보세요.</p>
        ) : (
          <>
            <ArtworkCardGrid columns={3}>
              {artworks.map((a) => (
                <ArtworkCard
                  key={a.id}
                  href={["DRAFT", "REJECTED"].includes(a.status) ? `/register/${a.id}` : `/artworks/${a.id}`}
                  title={a.title}
                  artistName={a.artistName}
                  publicId={a.publicId}
                  status={a.status}
                  frontImageId={a.media[0]?.documentFile.id}
                  creationYear={a.creationYear}
                  medium={a.medium}
                  dimensions={{ widthCm: a.widthCm, heightCm: a.heightCm, unit: a.dimensionUnit }}
                  actions={a.status === "DRAFT" ? <DeleteDraftArtworkButton artworkId={a.id} title={a.title} /> : undefined}
                />
              ))}
            </ArtworkCardGrid>
            <Pagination currentPage={currentPage} totalPages={totalPages} basePath="/dashboard" />
          </>
        )}
      </Card>
    </div>
  );
}
