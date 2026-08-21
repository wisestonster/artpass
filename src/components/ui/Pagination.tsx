import Link from "next/link";
import { cn } from "@/lib/cn";

export function Pagination({
  currentPage,
  totalPages,
  basePath,
}: {
  currentPage: number;
  totalPages: number;
  basePath: string;
}) {
  if (totalPages <= 1) return null;
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <nav aria-label="페이지 네비게이션" className="mt-10 flex flex-wrap items-center justify-center gap-1.5">
      <PageLink href={`${basePath}?page=${currentPage - 1}`} disabled={currentPage <= 1}>
        이전
      </PageLink>
      {pages.map((p) => (
        <Link
          key={p}
          href={`${basePath}?page=${p}`}
          aria-current={p === currentPage ? "page" : undefined}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-md text-xs font-medium",
            p === currentPage ? "bg-primary text-on-primary" : "text-body hover:bg-surface-soft",
          )}
        >
          {p}
        </Link>
      ))}
      <PageLink href={`${basePath}?page=${currentPage + 1}`} disabled={currentPage >= totalPages}>
        다음
      </PageLink>
    </nav>
  );
}

function PageLink({ href, disabled, children }: { href: string; disabled: boolean; children: React.ReactNode }) {
  if (disabled) {
    return <span className="px-2 text-xs text-muted-soft">{children}</span>;
  }
  return (
    <Link href={href} className="px-2 text-xs font-medium text-body hover:text-ink">
      {children}
    </Link>
  );
}
