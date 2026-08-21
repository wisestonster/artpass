import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { db } from "@/lib/db";
import { canViewArtwork } from "@/lib/access";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";
import { ReissueCertificateButton } from "@/components/registration/ReissueCertificateButton";
import { CertificateFrame } from "@/components/registration/CertificateFrame";

export default async function CertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const { id } = await params;
  if (!user) redirect(`/login?next=/artworks/${id}/certificate`);

  const artwork = await db.artwork.findUnique({ where: { id }, include: { certificate: true } });
  if (!artwork) notFound();
  if (!(await canViewArtwork(user, id))) redirect("/dashboard");
  if (!artwork.certificate) redirect(`/artworks/${id}`);

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <Link href={`/artworks/${id}`} className="mb-4 inline-block text-sm text-primary hover:underline">
        ← 작품으로 돌아가기
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl text-ink">진품확인서</h1>
        <div className="flex gap-2">
          <LinkButton href={`/api/verify/${artwork.publicId}/certificate?format=json`} variant="secondary" size="sm">
            JSON 다운로드
          </LinkButton>
          {isRegistrar(user) && <ReissueCertificateButton artworkId={id} />}
        </div>
      </div>

      <Card variant="plain" className="mt-8 overflow-hidden p-0">
        <CertificateFrame src={`/api/verify/${artwork.publicId}/certificate?format=html`} />
      </Card>
    </div>
  );
}
