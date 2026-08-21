import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/Card";
import { CertificateFrame } from "@/components/registration/CertificateFrame";

export default async function AuthenticityCertificatePage({
  params,
}: {
  params: Promise<{ id: string; transferId: string }>;
}) {
  const user = await getCurrentUser();
  const { id, transferId } = await params;
  if (!user) redirect(`/login?next=/artworks/${id}/transfers/${transferId}/authenticity-certificate`);

  const transfer = await db.ownershipTransfer.findUnique({
    where: { id: transferId },
    include: { authenticityCertificate: true },
  });
  if (!transfer || transfer.artworkId !== id) notFound();

  const canView = transfer.fromUserId === user.id || transfer.toUserId === user.id || isRegistrar(user);
  if (!canView) redirect(`/artworks/${id}`);
  if (!transfer.authenticityCertificate) redirect(`/artworks/${id}`);

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <Link href={`/artworks/${id}`} className="mb-4 inline-block text-sm text-primary hover:underline">
        ← 작품으로 돌아가기
      </Link>
      <h1 className="font-display text-3xl text-ink">진품증명서</h1>

      <Card variant="plain" className="mt-8 overflow-hidden p-0">
        <CertificateFrame src={`/api/transfers/${transferId}/authenticity-certificate`} />
      </Card>
    </div>
  );
}
