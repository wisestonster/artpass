import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { RegistrationWizard } from "@/components/registration/RegistrationWizard";

export default async function ContinueRegistrationPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  const { id } = await params;
  if (!user) redirect(`/login?next=/register/${id}`);

  const artwork = await db.artwork.findUnique({
    where: { id },
    include: {
      media: true,
      registrations: { orderBy: { version: "desc" }, include: { reviews: { orderBy: { createdAt: "desc" } } } },
    },
  });
  if (!artwork) notFound();
  if (artwork.createdByUserId !== user.id) redirect(`/artworks/${id}`);
  if (!["DRAFT", "REJECTED"].includes(artwork.status)) redirect(`/artworks/${id}`);

  const latestRejection = artwork.registrations
    .flatMap((r) => r.reviews)
    .find((r) => r.decision === "REJECTED");

  return (
    <div className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="font-display text-3xl text-ink">작품 등록: {artwork.title}</h1>
      <p className="mt-2 text-sm text-body">공개 등록 ID {artwork.publicId}</p>

      <div className="mt-10">
        <RegistrationWizard
          artwork={{
            id: artwork.id,
            title: artwork.title,
            artistName: artwork.artistName,
            creationYear: artwork.creationYear,
            medium: artwork.medium,
            styleCategory: artwork.styleCategory,
            widthCm: artwork.widthCm,
            heightCm: artwork.heightCm,
            depthCm: artwork.depthCm,
            dimensionUnit: artwork.dimensionUnit,
            editionInfo: artwork.editionInfo,
            status: artwork.status,
          }}
          media={artwork.media.map((m) => ({ kind: m.kind, documentFileId: m.documentFileId }))}
          rejectionComment={latestRejection?.comment ?? null}
        />
      </div>
    </div>
  );
}
