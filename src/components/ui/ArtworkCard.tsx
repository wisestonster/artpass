import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/Badge";
import { ARTWORK_STATUS_LABEL, ARTWORK_STATUS_TONE } from "@/lib/status-labels";

export function ArtworkCard({
  href,
  title,
  artistName,
  publicId,
  status,
  frontImageId,
  creationYear,
  medium,
  dimensions,
  actions,
}: {
  href: string;
  title: string;
  artistName: string;
  publicId: string;
  status: string;
  frontImageId?: string | null;
  creationYear?: number | null;
  medium?: string | null;
  dimensions?: { widthCm: number | null; heightCm: number | null; unit: string | null } | null;
  /** Optional per-card action row (e.g. a delete button), rendered outside the card's link so it stays independently clickable. */
  actions?: ReactNode;
}) {
  const meta = formatArtworkMeta({ creationYear, medium, dimensions });
  return (
    <Card variant="plain" className="h-full overflow-hidden p-0 transition-shadow hover:shadow-md">
      <Link href={href} className="group block">
        <div className="aspect-square w-full bg-surface-soft">
          {frontImageId ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/files/${frontImageId}`} alt={title} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs text-muted-soft">이미지 없음</div>
          )}
        </div>
        <div className="p-3.5">
          <h3 className="mb-1 truncate text-sm font-medium text-ink group-hover:underline">{title}</h3>
          <p className="mb-2.5 truncate text-xs text-muted">{artistName}</p>
          {meta && <p className="mb-2.5 truncate text-xs text-muted-soft">{meta}</p>}
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-code text-[11px] text-muted-soft">{publicId}</span>
            <StatusBadge status={status} labels={ARTWORK_STATUS_LABEL} tones={ARTWORK_STATUS_TONE} />
          </div>
        </div>
      </Link>
      {actions && <div className="border-t border-hairline-soft px-3.5 py-2.5">{actions}</div>}
    </Card>
  );
}

function formatArtworkMeta({
  creationYear,
  medium,
  dimensions,
}: {
  creationYear?: number | null;
  medium?: string | null;
  dimensions?: { widthCm: number | null; heightCm: number | null; unit: string | null } | null;
}): string | null {
  const parts: string[] = [];
  if (creationYear) parts.push(String(creationYear));
  if (medium) parts.push(medium);
  if (dimensions?.widthCm && dimensions.heightCm) {
    parts.push(`${dimensions.widthCm}×${dimensions.heightCm}${dimensions.unit ?? "cm"}`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function ArtworkCardGrid({ children, columns = 4 }: { children: React.ReactNode; columns?: 3 | 4 }) {
  return (
    <div
      className={
        columns === 3
          ? "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
          : "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4"
      }
    >
      {children}
    </div>
  );
}
