import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { ArtworkCard, ArtworkCardGrid } from "@/components/ui/ArtworkCard";
import { ReconcileButton } from "@/components/admin/ReconcileButton";

const MEDIA_FRONT_INCLUDE = { media: { where: { kind: "FRONT" }, include: { documentFile: { select: { id: true } } } } } as const;

export default async function AdminDashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  if (!isRegistrar(user)) redirect("/dashboard");

  const [reviewQueue, mintQueue, completed, flagged] = await Promise.all([
    db.artwork.findMany({
      where: { status: { in: ["SUBMITTED", "UNDER_REVIEW"] } },
      orderBy: { updatedAt: "asc" },
      include: MEDIA_FRONT_INCLUDE,
    }),
    db.artwork.findMany({ where: { status: "APPROVED" }, orderBy: { updatedAt: "asc" }, include: MEDIA_FRONT_INCLUDE }),
    db.artwork.findMany({
      where: { status: { in: ["REGISTERED", "SUSPENDED", "LOST", "DESTROYED"] } },
      orderBy: { updatedAt: "desc" },
      take: 100,
      include: MEDIA_FRONT_INCLUDE,
    }),
    db.artwork.findMany({ where: { reconciliationRequired: true } }),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-6 py-16">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl text-ink">관리자 콘솔</h1>
        <div className="flex gap-2">
          <LinkButton href="/admin/audit-log" variant="secondary" size="sm">
            감사 로그
          </LinkButton>
          <ReconcileButton />
        </div>
      </div>

      {flagged.length > 0 && (
        <Card variant="coral" className="mt-6">
          <p className="font-medium">정합성 확인 필요 (RECONCILIATION_REQUIRED)</p>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {flagged.map((a) => (
              <li key={a.id}>
                <Link href={`/admin/artworks/${a.id}`} className="underline">
                  {a.title}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card variant="plain" className="mt-8">
        <h2 className="mb-4 text-lg font-medium text-ink">심사 대기 ({reviewQueue.length})</h2>
        <ArtworkQueueGrid artworks={reviewQueue} emptyText="심사 대기중인 작품이 없습니다." />
      </Card>

      <Card variant="plain" className="mt-6">
        <h2 className="mb-4 text-lg font-medium text-ink">발행 대기 ({mintQueue.length})</h2>
        <ArtworkQueueGrid artworks={mintQueue} emptyText="발행 대기중인 작품이 없습니다." />
      </Card>

      <Card variant="plain" className="mt-6">
        <h2 className="mb-4 text-lg font-medium text-ink">발행 완료 ({completed.length})</h2>
        <ArtworkQueueGrid artworks={completed} emptyText="발행 완료된 작품이 없습니다." />
      </Card>
    </div>
  );
}

function ArtworkQueueGrid({
  artworks,
  emptyText,
}: {
  artworks: {
    id: string;
    title: string;
    artistName: string;
    status: string;
    publicId: string;
    media: { documentFile: { id: string } }[];
  }[];
  emptyText: string;
}) {
  if (artworks.length === 0) return <p className="text-sm text-muted">{emptyText}</p>;
  return (
    <ArtworkCardGrid>
      {artworks.map((a) => (
        <ArtworkCard
          key={a.id}
          href={`/admin/artworks/${a.id}`}
          title={a.title}
          artistName={a.artistName}
          publicId={a.publicId}
          status={a.status}
          frontImageId={a.media[0]?.documentFile.id}
        />
      ))}
    </ArtworkCardGrid>
  );
}
