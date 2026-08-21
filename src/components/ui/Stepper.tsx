import { cn } from "@/lib/cn";

export function Stepper({ steps, currentIndex }: { steps: string[]; currentIndex: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 text-sm">
      {steps.map((step, i) => (
        <li key={step} className="flex items-center gap-2">
          <span
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-full text-xs font-medium",
              i < currentIndex && "bg-primary text-on-primary",
              i === currentIndex && "bg-ink text-canvas",
              i > currentIndex && "bg-surface-card text-muted",
            )}
          >
            {i + 1}
          </span>
          <span className={cn(i === currentIndex ? "text-ink font-medium" : "text-muted")}>{step}</span>
          {i < steps.length - 1 && <span className="mx-1 h-px w-6 bg-hairline" />}
        </li>
      ))}
    </ol>
  );
}
