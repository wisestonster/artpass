import { redirect } from "next/navigation";
import { getCurrentUser, hasRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { WalletPanel } from "@/components/account/WalletPanel";
import { LogoutButton } from "@/components/account/LogoutButton";
import { EditProfileForm } from "@/components/account/EditProfileForm";
import { ChangePasswordForm } from "@/components/account/ChangePasswordForm";

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [wallet, artist] = await Promise.all([
    db.walletConnection.findFirst({ where: { userId: user.id, disconnectedAt: null } }),
    hasRole(user, "ARTIST") ? db.artist.findUnique({ where: { userId: user.id } }) : Promise.resolve(null),
  ]);

  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-3xl text-ink">마이페이지</h1>
          <p className="mt-2 text-sm text-body">{user.email}</p>
        </div>
        <LogoutButton />
      </div>

      <Card variant="plain" className="mt-8">
        <h2 className="mb-1 text-lg font-medium text-ink">{user.displayName}</h2>
        <div className="mb-4 flex gap-2">
          {user.roles.length === 0 && <Badge>일반 회원</Badge>}
          {user.roles.map((r) => (
            <Badge key={r} tone="coral">
              {roleLabel(r)}
            </Badge>
          ))}
        </div>
      </Card>

      <Card variant="plain" className="mt-6">
        <h2 className="mb-4 text-lg font-medium text-ink">프로필 변경</h2>
        <EditProfileForm
          initialDisplayName={user.displayName}
          isArtist={hasRole(user, "ARTIST")}
          initialArtistBio={artist?.bio ?? undefined}
        />
      </Card>

      <Card variant="plain" className="mt-6">
        <h2 className="mb-4 text-lg font-medium text-ink">비밀번호 변경</h2>
        <ChangePasswordForm />
      </Card>

      <Card variant="plain" className="mt-6">
        <h2 className="mb-4 text-lg font-medium text-ink">메타마스크 지갑 연결</h2>
        <WalletPanel initialAddress={wallet?.address ?? null} />
      </Card>
    </div>
  );
}

function roleLabel(role: string) {
  return { ARTIST: "작가", GALLERY: "화랑", REGISTRAR: "등록관리자" }[role] ?? role;
}
