import Link from "next/link";
import { getCurrentUser, isRegistrar } from "@/lib/auth";
import { db } from "@/lib/db";
import { LinkButton } from "@/components/ui/Button";
import { UserMenu } from "@/components/ui/UserMenu";
import { MobileNav } from "@/components/ui/MobileNav";
import { visibleNavLinks } from "@/lib/nav-links";

export async function TopNav() {
  const user = await getCurrentUser();
  const unreadCount = user
    ? await db.notification.count({ where: { userId: user.id, readAt: null } })
    : 0;
  const links = visibleNavLinks({ isLoggedIn: !!user, isRegistrar: isRegistrar(user) });

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-hairline bg-canvas/95 backdrop-blur">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-6">
        <div className="flex items-center gap-3">
          <MobileNav links={links} />
          <Link href="/" className="flex items-center gap-2 font-display text-xl tracking-tight text-ink">
            <span aria-hidden className="text-primary">
              ✦
            </span>
            ARTPASS
          </Link>
        </div>

        <nav className="hidden items-center gap-6 text-sm font-medium text-body md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-ink">
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          {user ? (
            <UserMenu displayName={user.displayName} email={user.email} unreadCount={unreadCount} />
          ) : (
            <>
              <Link href="/login" className="text-sm font-medium text-ink hover:underline">
                로그인
              </Link>
              <LinkButton href="/signup" size="sm">
                회원가입
              </LinkButton>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
