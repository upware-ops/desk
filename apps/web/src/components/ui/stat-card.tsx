import type { ComponentProps } from "react";

import { cn } from "~/lib/utils";
import { Card } from "./card-clean";

const pendingFade =
  "transition-opacity group-data-pending/stat-card:opacity-40 group-data-pending/stat-card:delay-150";

function Root({
  pending = false,
  className,
  ...props
}: ComponentProps<"dl"> & { readonly pending?: boolean }) {
  return (
    <Card>
      <dl
        data-pending={pending ? "" : undefined}
        className={cn("group/stat-card flex min-w-0 flex-1 flex-col gap-1", className)}
        {...props}
      />
    </Card>
  );
}

function Label({ className, ...props }: ComponentProps<"dt">) {
  return <dt className={cn("truncate text-xs text-muted-foreground", className)} {...props} />;
}

function Value({ className, ...props }: ComponentProps<"dd">) {
  return (
    <dd
      className={cn(
        "text-lg font-semibold text-foreground tabular-nums wrap-anywhere sm:text-2xl",
        pendingFade,
        className,
      )}
      {...props}
    />
  );
}

function Detail({ className, ...props }: ComponentProps<"dd">) {
  return (
    <dd
      className={cn("flex min-w-0 items-center gap-1 text-xs text-muted-foreground", className)}
      {...props}
    />
  );
}

const TREND_HEIGHT = 30;

function Trend({
  values,
  className,
  ...props
}: Omit<ComponentProps<"dd">, "children"> & { readonly values: readonly number[] }) {
  const peak = Math.max(0, ...values);
  const step = values.length < 2 ? 0 : 100 / (values.length - 1);
  const line =
    values.length < 2
      ? ""
      : values
          .map((value, index) => {
            const y =
              peak === 0 ? TREND_HEIGHT : TREND_HEIGHT - (value / peak) * (TREND_HEIGHT - 2);
            return `${index === 0 ? "M" : "L"}${(index * step).toFixed(2)},${y.toFixed(2)}`;
          })
          .join(" ");

  return (
    <dd
      aria-hidden
      className={cn("mt-auto h-10 pt-3 text-muted-foreground", pendingFade, className)}
      {...props}
    >
      {line === "" ? null : (
        <svg
          className="h-full w-full overflow-visible"
          viewBox={`0 0 100 ${TREND_HEIGHT}`}
          preserveAspectRatio="none"
        >
          <path
            d={`${line} L100,${TREND_HEIGHT} L0,${TREND_HEIGHT} Z`}
            fill="currentColor"
            fillOpacity={0.1}
          />
          <path
            d={line}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
    </dd>
  );
}

export const StatCard = { Root, Label, Value, Detail, Trend };
