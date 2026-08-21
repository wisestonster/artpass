import { redirect } from "next/navigation";
import { getCurrentUser, hasRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/Card";
import { NewArtworkForm } from "@/components/registration/NewArtworkForm";

export default async function NewRegistrationPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/register/new");

  let defaultArtistName: string | undefined;
  if (hasRole(user, "ARTIST")) {
    const artist = await db.artist.findUnique({ where: { userId: user.id } });
    defaultArtistName = artist?.name ?? user.displayName;
  }

  return (
    <div className="mx-auto max-w-lg px-6 py-16">
      <h1 className="font-display text-3xl text-ink">작품 등록</h1>
      <p className="mt-2 text-sm text-body">
        먼저 작품명과 작가명을 입력해 임시저장을 생성하면, 이어서 상세 정보와 이미지를 등록할 수 있습니다.
      </p>
      <Card variant="plain" className="mt-8">
        <NewArtworkForm defaultArtistName={defaultArtistName} />
      </Card>
    </div>
  );
}
