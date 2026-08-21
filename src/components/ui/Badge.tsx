import { cn } from "@/lib/cn";

type Tone = "neutral" | "warning" | "success" | "error" | "coral";

const toneClasses: Record<Tone, string> = {
  neutral: "bg-surface-card text-ink",
  warning: "bg-warning/15 text-[#8a6a10]",
  success: "bg-success/15 text-[#2f6b40]",
  error: "bg-error/15 text-[#8a2e2e]",
  coral: "bg-primary text-on-primary",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-pill px-3 py-1 text-xs font-medium tracking-wide",
        toneClasses[tone],
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({
  status,
  labels,
  tones,
}: {
  status: string;
  labels: Record<string, string>;
  tones: Record<string, Tone>;
}) {
  return <Badge tone={tones[status] ?? "neutral"}>{labels[status] ?? status}</Badge>;
}
