import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { ChevronRightIcon, CircleAlertIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { tickTextContent } from "~/lib/tickTextContent";
import { cn } from "~/lib/utils";

export type StepTone = "working" | "input" | "quiet" | "done" | "failed" | "ended";

// The rail's centre is 10px in and a mark is centred in a 32px row; a sub-step's dot sits 39px in,
// centred in a 28px row. Coarse pointers take 36px and 32px. The rail and both branch curves are
// drawn for exactly these heights.

const RING: Record<StepTone, string> = {
  working: "stroke-info",
  input: "stroke-warning",
  quiet: "stroke-muted-foreground/60",
  done: "stroke-muted-foreground/45",
  failed: "stroke-destructive",
  ended: "stroke-muted-foreground/60",
};

const DOT: Record<Exclude<StepTone, "failed">, string> = {
  working: "border-info bg-info",
  input: "border-warning bg-warning",
  quiet: "border-muted-foreground/50 bg-background",
  done: "border-transparent bg-muted-foreground/45",
  ended: "border-muted-foreground/50 bg-background",
};

const VERB: Record<StepTone, string> = {
  working: "text-info-foreground",
  input: "text-warning-foreground",
  quiet: "text-muted-foreground",
  done: "text-muted-foreground",
  failed: "text-destructive",
  ended: "text-muted-foreground",
};

function Root(props: ComponentProps<"ol">) {
  return <ol {...props} />;
}

function Item({
  first,
  last,
  sub = false,
  className,
  children,
  ...props
}: ComponentProps<"li"> & {
  readonly first: boolean;
  readonly last: boolean;
  readonly sub?: boolean;
}) {
  return (
    <li className={cn("relative", className)} {...props}>
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute w-0.5 bg-border",
          sub ? "start-[13px]" : "start-[9px]",
          first
            ? sub
              ? "top-3.5 pointer-coarse:top-4"
              : "top-4 pointer-coarse:top-[18px]"
            : "top-0",
          last ? (sub ? "h-3.5 pointer-coarse:h-4" : "h-4 pointer-coarse:h-[18px]") : "bottom-0",
          first && last ? "hidden" : null,
        )}
      />
      {sub && last ? (
        <>
          <svg
            aria-hidden
            viewBox="0 0 32 14"
            className="pointer-events-none absolute -start-4 top-3.5 h-3.5 w-8 overflow-visible pointer-coarse:hidden"
          >
            <path
              d="M30 0Q30 7 24 7H7Q1 7 1 13V14"
              fill="none"
              strokeWidth={2}
              className="stroke-border"
            />
          </svg>
          <svg
            aria-hidden
            viewBox="0 0 32 16"
            className="pointer-events-none absolute -start-4 top-4 hidden h-4 w-8 overflow-visible pointer-coarse:block"
          >
            <path
              d="M30 0Q30 8 23 8H8Q1 8 1 15V16"
              fill="none"
              strokeWidth={2}
              className="stroke-border"
            />
          </svg>
          <span
            aria-hidden
            className="pointer-events-none absolute -start-4 top-7 bottom-0 w-0.5 bg-border pointer-coarse:top-8"
          />
        </>
      ) : null}
      {children}
    </li>
  );
}

function Branch({ hidden, className, ...props }: ComponentProps<"ol">) {
  return (
    <>
      {hidden ? null : (
        <>
          <svg
            aria-hidden
            viewBox="0 0 32 20"
            className="pointer-events-none absolute start-[9px] top-[26px] h-5 w-8 overflow-visible pointer-coarse:hidden"
          >
            <path
              d="M1 0V1Q1 7 7 7H24Q30 7 30 13V20"
              fill="none"
              strokeWidth={2}
              className="stroke-border"
            />
          </svg>
          <svg
            aria-hidden
            viewBox="0 0 32 24"
            className="pointer-events-none absolute start-[9px] top-[28px] hidden h-6 w-8 overflow-visible pointer-coarse:block"
          >
            <path
              d="M1 0V3Q1 10 8 10H23Q30 10 30 17V24"
              fill="none"
              strokeWidth={2}
              className="stroke-border"
            />
          </svg>
        </>
      )}
      <ol hidden={hidden} className={cn("relative ms-[9px] ps-4", className)} {...props} />
    </>
  );
}

function Row({
  sub = false,
  selected,
  arrives = false,
  className,
  children,
  ...props
}: Omit<useRender.ComponentProps<"div">, "render"> & {
  readonly sub?: boolean;
  readonly selected?: boolean;
  readonly arrives?: boolean;
}) {
  const action = props.onClick !== undefined;
  return useRender({
    defaultTagName: "div",
    render: action ? <button type="button" /> : undefined,
    props: mergeProps<"div">(
      {
        "aria-current": selected,
        className: cn(
          "group/step relative grid w-full min-w-0 grid-cols-[1.25rem_fit-content(60%)_minmax(0,1fr)_fit-content(40%)_minmax(3rem,auto)_auto] items-center gap-x-2.5 pe-2 text-start",
          sub ? "h-7 ps-1 pointer-coarse:h-8" : "h-8 pointer-coarse:h-9",
          action ? "cursor-pointer outline-none" : null,
          arrives ? "motion-safe:animate-step-in" : null,
          className,
        ),
        children: (
          <>
            <span
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-y-0 start-6 end-0 rounded-lg",
                selected ? "bg-accent" : action ? "group-hover/step:bg-accent/60" : null,
                action
                  ? "group-focus-visible/step:ring-2 group-focus-visible/step:ring-ring/70 group-focus-visible/step:ring-inset"
                  : null,
              )}
            />
            {children}
          </>
        ),
      },
      props,
    ),
  });
}

// `pulse` and `draw` never change for a step, so each plays once, when its part first appears.
function Mark({
  tone,
  sub = false,
  pulse = false,
  draw = false,
}: {
  readonly tone: StepTone;
  readonly sub?: boolean;
  readonly pulse?: boolean;
  readonly draw?: boolean;
}) {
  if (sub) {
    return (
      <span aria-hidden className="relative z-10 col-start-1 grid size-5 place-items-center">
        {tone === "failed" ? (
          <CircleAlertIcon className="size-3 fill-background text-destructive" />
        ) : (
          <span className={cn("size-2.5 rounded-full border-2", DOT[tone])} />
        )}
      </span>
    );
  }
  const live = tone === "working" || tone === "input";
  return (
    <span aria-hidden className="relative z-10 col-start-1 grid size-5 place-items-center">
      {live && pulse ? (
        <span
          className={cn(
            "absolute inset-0.5 rounded-full border-2 opacity-0 motion-safe:animate-step-ping",
            tone === "input" ? "border-warning" : "border-info",
          )}
        />
      ) : null}
      <svg viewBox="0 0 20 20" className="size-5 overflow-visible">
        <circle
          cx="10"
          cy="10"
          r="8.2"
          strokeWidth="1.6"
          strokeDasharray={tone === "input" ? "2.6 2.2" : undefined}
          className={cn("fill-background", RING[tone])}
        />
        {live || tone === "quiet" ? (
          <circle
            cx="10"
            cy="10"
            r="3.4"
            className={
              tone === "input"
                ? "fill-warning"
                : tone === "quiet"
                  ? "fill-muted-foreground/60"
                  : "fill-info"
            }
          />
        ) : tone === "done" ? (
          <path
            d="M6.3 10.3l2.5 2.4 4.9-5"
            fill="none"
            strokeWidth={1.8}
            strokeDasharray="12"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={cn(
              "stroke-muted-foreground",
              draw ? "motion-safe:animate-check-draw" : null,
            )}
          />
        ) : tone === "failed" ? (
          <path
            d="M10 6.2v4.6M10 13.6v.1"
            fill="none"
            strokeWidth={1.8}
            strokeLinecap="round"
            className="stroke-destructive"
          />
        ) : (
          <path
            d="M6.6 10h6.8"
            fill="none"
            strokeWidth={1.6}
            strokeLinecap="round"
            className="stroke-muted-foreground"
          />
        )}
      </svg>
    </span>
  );
}

function Name({
  lead,
  strong = false,
  className,
  children,
  ...props
}: ComponentProps<"span"> & {
  readonly lead?: ReactNode;
  readonly strong?: boolean;
}) {
  return (
    <span
      className={cn("relative col-start-2 flex min-w-0 items-center gap-1.5", className)}
      {...props}
    >
      {lead === undefined ? null : <span className="grid shrink-0 place-items-center">{lead}</span>}
      <span
        className={cn(
          "min-w-0 truncate text-sm",
          strong ? "font-medium text-foreground" : "text-foreground/75",
        )}
      >
        {children}
      </span>
    </span>
  );
}

function Fold({ open }: { readonly open: boolean }) {
  return (
    <ChevronRightIcon
      aria-hidden
      className={cn(
        "size-3.5 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none",
        open ? "rotate-90" : null,
      )}
    />
  );
}

function Aside({
  failed = false,
  className,
  ...props
}: ComponentProps<"span"> & { readonly failed?: boolean }) {
  return (
    <span
      className={cn(
        "relative col-start-3 min-w-0 truncate text-xs",
        failed ? "text-destructive" : "text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function Verb({
  tone,
  visuallyHidden = false,
  className,
  ...props
}: ComponentProps<"span"> & { readonly tone: StepTone; readonly visuallyHidden?: boolean }) {
  return (
    <span
      className={cn(
        visuallyHidden ? "sr-only" : ["relative col-start-4 min-w-0 truncate text-xs", VERB[tone]],
        className,
      )}
      {...props}
    />
  );
}

function Time({
  format,
  live,
  className,
  ...props
}: Omit<ComponentProps<"span">, "children" | "ref"> & {
  readonly format: (nowMs: number) => string;
  readonly live: boolean;
}) {
  return (
    <span
      ref={tickTextContent(format, live)}
      className={cn(
        "relative col-start-5 text-end text-xs text-muted-foreground tabular-nums",
        className,
      )}
      {...props}
    />
  );
}

function Pointer({
  shown,
  className,
  ...props
}: ComponentProps<"span"> & { readonly shown: "selected" | "current" | null }) {
  return (
    <span
      aria-hidden
      className={cn("relative col-start-6 grid w-3 place-items-center", className)}
      {...props}
    >
      {shown === null ? null : (
        <ChevronRightIcon
          className={cn(
            "size-3",
            shown === "selected" ? "text-foreground" : "text-muted-foreground",
          )}
        />
      )}
    </span>
  );
}

function Body({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("ms-8 mt-1 mb-2", className)} {...props} />;
}

function Tail({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden
      className={cn("ms-[9px] block h-5 w-0 border-s-2 border-dashed border-border", className)}
      {...props}
    />
  );
}

export const StepTrail = {
  Root,
  Item,
  Branch,
  Row,
  Mark,
  Name,
  Fold,
  Aside,
  Verb,
  Time,
  Pointer,
  Body,
  Tail,
};
