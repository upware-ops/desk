import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { msg } from "gt-react";
import { OctagonAlertIcon, TriangleAlertIcon } from "lucide-react";
import type { ComponentProps } from "react";

import { m, type MessageResolver } from "~/i18n/messages";
import { cn } from "~/lib/utils";
import { Badge } from "./badge-clean";

export type LimitTone = "neutral" | "warning" | "danger";

export function limitTone(leftPercent: number): LimitTone {
  if (leftPercent <= 10) return "danger";
  if (leftPercent <= 20) return "warning";
  return "neutral";
}

export function limitStatusLabel(leftPercent: number, resolve: MessageResolver = m): string | null {
  const tone = limitTone(leftPercent);
  if (tone === "neutral") return null;
  if (leftPercent <= 0) {
    return resolve(msg("Limit reached", { $context: "state of a usage limit" }));
  }
  return tone === "danger"
    ? resolve(msg("Almost out", { $context: "state of a usage limit" }))
    : resolve(msg("Running low", { $context: "state of a usage limit" }));
}

const TONE_TEXT: Record<LimitTone, string> = {
  neutral: "text-foreground/80",
  warning: "text-warning-foreground",
  danger: "text-error-foreground",
};

const TONE_FILL: Record<LimitTone, string> = {
  neutral: "bg-muted-foreground",
  warning: "bg-warning",
  danger: "bg-error",
};

const TRACK = "bg-muted-foreground/25 dark:bg-muted-foreground/20 forced-colors:bg-[GrayText]";

function ToneGlyph({ tone }: { tone: LimitTone }) {
  if (tone === "neutral") return null;
  const Icon = tone === "danger" ? OctagonAlertIcon : TriangleAlertIcon;
  return <Icon aria-hidden className="size-3 shrink-0" />;
}

function List({
  aside = false,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { aside?: boolean }) {
  const grid = cn(
    "grid min-w-0 gap-x-3 text-xs",
    aside
      ? "grid-cols-[auto_minmax(3rem,1fr)_auto_auto] @max-sm/limit-meters:grid-cols-[auto_minmax(3rem,1fr)_auto]"
      : "grid-cols-[auto_minmax(3rem,1fr)_auto]",
  );
  if (!aside) {
    return (
      <div data-slot="limit-meter-list" className={cn(grid, className)} {...props}>
        {children}
      </div>
    );
  }
  return (
    <div
      data-slot="limit-meter-list"
      className={cn("@container/limit-meters min-w-0", className)}
      {...props}
    >
      <div className={grid}>{children}</div>
    </div>
  );
}

function Row({ render, ref, className, ...props }: useRender.ComponentProps<"div">) {
  const rowProps = {
    "data-slot": "limit-meter-row",
    className: cn(
      "group/limit-meter-row col-span-full grid min-h-8 cursor-default grid-cols-subgrid items-center gap-y-0.5 rounded-lg px-2.5 outline-none pointer-coarse:min-h-11 sm:pointer-fine:min-h-6 @max-sm/limit-meters:py-1",
      "hover:bg-black/[0.035] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-popup-open:bg-black/[0.035] dark:hover:bg-white/[0.08] dark:data-popup-open:bg-white/[0.08]",
      "[&:is(a)]:cursor-pointer [&:is(a)]:active:bg-black/[0.06] dark:[&:is(a)]:active:bg-white/[0.12]",
      className,
    ),
  };
  return useRender({
    defaultTagName: "div",
    render,
    ref,
    props: mergeProps<"div">(rowProps, props),
  });
}

function Label({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="limit-meter-label"
      className={cn(
        "max-w-28 min-w-0 truncate text-muted-foreground group-hover/limit-meter-row:text-foreground @sm/limit-meters:max-w-64",
        className,
      )}
      {...props}
    />
  );
}

function Bar({
  fill,
  mark = null,
  segments,
  tone = "neutral",
  className,
  ...props
}: ComponentProps<"span"> & {
  fill: number;
  mark?: number | null;
  segments?: number;
  tone?: LimitTone;
}) {
  const filled = Math.max(0, Math.min(100, fill));
  const fillClass = cn(TONE_FILL[tone], "forced-colors:bg-[CanvasText]");

  if (segments !== undefined) {
    const count = Math.round((filled / 100) * segments);
    return (
      <span
        data-slot="limit-meter-bar"
        className={cn("flex h-1.5 min-w-0 gap-1 forced-color-adjust-none", className)}
        {...props}
      >
        {Array.from({ length: segments }, (_, index) => (
          <span
            key={index}
            className={cn("flex-1 rounded-full", index < count ? fillClass : TRACK)}
          />
        ))}
      </span>
    );
  }

  return (
    <span
      data-slot="limit-meter-bar"
      className={cn(
        "relative block h-1.5 min-w-0 rounded-full forced-color-adjust-none",
        TRACK,
        className,
      )}
      {...props}
    >
      {filled > 0 ? (
        <span
          className={cn(
            "absolute inset-y-0 left-0 rounded-full transition-[width] duration-200 ease-out motion-reduce:transition-none",
            fillClass,
          )}
          style={{ width: `max(${filled}%, 6px)` }}
        />
      ) : null}
      {mark !== null ? (
        <span
          className="absolute top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground forced-colors:bg-[Highlight]"
          style={{ left: `clamp(1px, ${mark}%, calc(100% - 1px))` }}
        />
      ) : null}
    </span>
  );
}

function Value({
  tone = "neutral",
  muted = false,
  className,
  children,
  ...props
}: ComponentProps<"span"> & { tone?: LimitTone; muted?: boolean }) {
  return (
    <span
      data-slot="limit-meter-value"
      className={cn(
        "inline-flex items-center justify-end gap-1 text-end font-medium whitespace-nowrap tabular-nums",
        muted ? "text-muted-foreground" : TONE_TEXT[tone],
        className,
      )}
      {...props}
    >
      <ToneGlyph tone={tone} />
      {children}
    </span>
  );
}

function Aside({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="limit-meter-aside"
      className={cn(
        "flex items-center gap-x-1.5 whitespace-nowrap text-muted-foreground tabular-nums",
        "@max-sm/limit-meters:col-span-2 @max-sm/limit-meters:col-start-2 @max-sm/limit-meters:row-start-2 @max-sm/limit-meters:min-w-0 @max-sm/limit-meters:flex-wrap",
        className,
      )}
      {...props}
    />
  );
}

function Status({
  tone,
  variant = "inline",
  className,
  children,
  ...props
}: ComponentProps<"span"> & { tone: LimitTone; variant?: "inline" | "badge" }) {
  if (tone === "neutral") return null;
  if (variant === "badge") {
    return (
      <Badge tone={tone} icon={<ToneGlyph tone={tone} />} className={className} {...props}>
        {children}
      </Badge>
    );
  }
  return (
    <span
      data-slot="limit-meter-status"
      className={cn("font-medium", TONE_TEXT[tone], className)}
      {...props}
    >
      {children}
    </span>
  );
}

export const LimitMeter = {
  List,
  Row,
  Label,
  Bar,
  Value,
  Aside,
  Status,
};
