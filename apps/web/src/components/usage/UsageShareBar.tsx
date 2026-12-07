import { formatPercent } from "@desk/shared/usageFormat";
import { useMessages } from "gt-react";
import type { ReactNode } from "react";
import { cn } from "~/lib/utils";
import { Tooltip } from "../ui/tooltip-clean";

export interface ShareSegment {
  readonly label: string;
  readonly value: number;
  readonly color: string;
}

export function ShareSwatch({
  color,
  className,
}: {
  readonly color: string;
  readonly className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn("size-2 shrink-0 rounded-xs", className)}
      style={{ backgroundColor: color }}
    />
  );
}

/** Takes display-ready labels; a legend beside it carries every figure, as its tooltips are pointer-only. */
export function ShareStrip({
  segments,
  format,
  width,
}: {
  readonly segments: readonly ShareSegment[];
  readonly format: (value: number) => string;
  readonly width?: string;
}) {
  const visible = segments.filter((segment) => segment.value > 0);
  const total = visible.reduce((sum, segment) => sum + segment.value, 0);
  const scaled = width !== undefined;
  return (
    <div
      aria-hidden
      className={scaled ? "flex h-2 min-w-1 overflow-hidden rounded-full" : "flex h-2 gap-0.5"}
      style={scaled ? { width } : undefined}
    >
      {visible.map((segment) => (
        <Tooltip
          key={segment.label}
          content={`${segment.label} · ${format(segment.value)} · ${formatPercent(segment.value / total)}`}
        >
          <div
            className={
              scaled
                ? "h-full"
                : "h-full min-w-1 rounded-xs first-of-type:rounded-s-full last-of-type:rounded-e-full"
            }
            style={{ flex: `${segment.value / total} 1 0`, backgroundColor: segment.color }}
          />
        </Tooltip>
      ))}
    </div>
  );
}

export function UsageShareBar({
  label,
  segments,
  format,
  aside,
}: {
  readonly label: string;
  readonly segments: readonly ShareSegment[];
  readonly format: (value: number) => string;
  readonly aside?: ReactNode;
}) {
  const m = useMessages();
  const visible = segments
    .filter((segment) => segment.value > 0)
    .map((segment) => ({ ...segment, label: m(segment.label) }));
  const total = visible.reduce((sum, segment) => sum + segment.value, 0);
  if (total <= 0) return null;

  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium text-foreground">{label}</h3>
        {aside}
      </div>
      <ShareStrip segments={visible} format={format} />
      <ul aria-label={label} className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {visible.map((segment) => (
          <li key={segment.label} className="flex items-center gap-1.5">
            <ShareSwatch color={segment.color} />
            <span className="text-muted-foreground">{segment.label}</span>{" "}
            <span className="text-foreground tabular-nums">{format(segment.value)}</span>
            <span className="sr-only">, {formatPercent(segment.value / total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
