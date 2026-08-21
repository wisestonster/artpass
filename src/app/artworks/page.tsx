import { db } from "@/lib/db";
import { PUBLICLY_VISIBLE_STATUSES } from "@/lib/public-view";
import { Card } from "@/components/ui/Card";
import { ArtworkCard, ArtworkCardGrid } from "@/components/ui/ArtworkCard";
import { Pagination } from "@/components/ui/Pagination";

const PAGE_SIZE = 9;

export default async function ArtworksPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page: pageParam } = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);

  const where = { status: { in: PUBLICLY_VISIBLE_STATUSES } };
  const total = await db.artwork.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, totalPages);

  const artworks = await db.artwork.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    skip: (currentPage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    include: { media: { where: { kind: "FRONT" }, include: { documentFile: { select: { id: true } } } } },
  });

  return (
    <div className="mx-auto max-w-6xl px-6 py-16">
      <div>
        <h1 className="font-display text-3xl text-ink">등록된 작품</h1>
        <p className="mt-2 text-sm text-body">ARTPASS에 등기 완료된 모든 작품입니다. (전체 {total}건)</p>
      </div>

      {artworks.length === 0 ? (
        <Card variant="plain" className="mt-8 py-16 text-center">
          <p className="text-sm text-muted">아직 등기 완료된 작품이 없습니다.</p>
        </Card>
      ) : (
        <div className="mt-8">
          <ArtworkCardGrid columns={3}>
            {artworks.map((a) => (
              <ArtworkCard
                key={a.id}
                href={`/verify/${a.publicId}`}
                title={a.title}
                artistName={a.artistName}
                publicId={a.publicId}
                status={a.status}
                frontImageId={a.media[0]?.documentFile.id}
                creationYear={a.creationYear}
                medium={a.medium}
                dimensions={{ widthCm: a.widthCm, heightCm: a.heightCm, unit: a.dimensionUnit }}
              />
            ))}
          </ArtworkCardGrid>
          <Pagination currentPage={currentPage} totalPages={totalPages} basePath="/artworks" />
        </div>
      )}
    </div>
  );
}
