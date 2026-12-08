import { useGT } from "gt-react";
import { CheckIcon, MinusIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useLayoutEffect, useRef } from "react";

import { cn } from "../../lib/utils";
import { AnimatedHeight } from "../AnimatedHeight";
import { DialogPopup, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "./dialog";
import { ScrollArea } from "./scroll-area";

export function WizardPopup({
  children,
  size = "default",
  ...props
}: Omit<ComponentProps<typeof DialogPopup>, "className" | "style"> & {
  readonly size?: "default" | "wide";
}) {
  return (
    <DialogPopup {...props} className={size === "wide" ? "max-w-3xl" : "max-w-xl"}>
      <ScrollArea className="*:data-[slot=scroll-area-scrollbar]:data-[orientation=vertical]:my-4">
        <div className="flex min-h-0 flex-col">{children}</div>
      </ScrollArea>
    </DialogPopup>
  );
}

export function WizardHeader({
  title,
  description,
  identity,
  children,
}: {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly identity?: ReactNode;
  readonly children?: ReactNode;
}) {
  return (
    <DialogHeader>
      <DialogTitle className={identity ? "sr-only" : undefined}>{title}</DialogTitle>
      {identity}
      {description ? <DialogDescription>{description}</DialogDescription> : null}
      {children}
    </DialogHeader>
  );
}

export function WizardFooter({
  children,
  leading,
}: {
  readonly children: ReactNode;
  readonly leading?: ReactNode;
}) {
  return (
    <DialogFooter variant="bare" className={leading ? "sm:justify-between" : undefined}>
      {leading}
      {leading ? (
        <div className="flex flex-col-reverse gap-2 sm:flex-row">{children}</div>
      ) : (
        children
      )}
    </DialogFooter>
  );
}

const STEP_MARK_CLASSES = {
  done: "bg-primary text-primary-foreground",
  current: "text-foreground ring-1 ring-primary ring-inset",
  upcoming: "text-muted-foreground ring-1 ring-(--aui-border-strong) ring-inset",
  skipped: "border border-dashed border-(--aui-border-strong) text-muted-foreground",
} as const;

export function WizardSteps({
  steps,
  currentStep,
  summaries,
  showSummaries = false,
  onStepChange,
  isStepDisabled,
  isStepSkipped,
}: {
  readonly steps: readonly string[];
  readonly currentStep: number;
  readonly summaries?: readonly (string | null)[];
  readonly showSummaries?: boolean;
  readonly isStepDisabled?: (step: number) => boolean;
  readonly isStepSkipped?: (step: number) => boolean;
  readonly onStepChange?: (step: number) => void;
}) {
  const gt = useGT();
  const Step = onStepChange ? "button" : "div";
  const current = steps[currentStep];
  return (
    <div className="grid gap-1.5">
      <ol
        className="grid auto-cols-fr grid-flow-col gap-1"
        role="list"
        aria-label={gt("Setup progress")}
      >
        {steps.map((step, index) => {
          const number = index + 1;
          const state =
            index === currentStep
              ? "current"
              : index > currentStep
                ? "upcoming"
                : isStepSkipped?.(index)
                  ? "skipped"
                  : "done";
          const summary = state === "done" ? (summaries?.[index] ?? null) : null;
          const note =
            state === "skipped"
              ? gt("Skipped", { $context: "wizard step the user passed over" })
              : showSummaries
                ? summary
                : null;
          return (
            <li key={step} className="min-w-0">
              <Step
                {...(onStepChange
                  ? { type: "button" as const, disabled: isStepDisabled?.(index) }
                  : {})}
                className={cn(
                  "flex w-full min-w-0 flex-col justify-center gap-2 rounded-lg px-1.5 pt-1.5 pb-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:min-h-11 max-sm:items-center",
                  onStepChange &&
                    "cursor-pointer enabled:hover:bg-foreground/4 disabled:cursor-default",
                )}
                aria-current={state === "current" ? "step" : undefined}
                aria-label={
                  state === "skipped"
                    ? gt("{step}, step {number}, skipped", { step, number })
                    : state !== "done"
                      ? gt("{step}, step {number}", { step, number })
                      : summary
                        ? gt("{step}, step {number}, done, {summary}", { step, number, summary })
                        : gt("{step}, step {number}, done", { step, number })
                }
                onClick={onStepChange ? () => onStepChange(index) : undefined}
              >
                <span
                  className={cn(
                    "h-0.75 w-full rounded-full transition-colors duration-200 motion-reduce:transition-none",
                    state === "done" || state === "current" ? "bg-primary" : "bg-foreground/10",
                  )}
                  aria-hidden
                />
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={cn(
                      "grid size-4.5 shrink-0 place-items-center rounded-full text-2xs font-medium tabular-nums",
                      STEP_MARK_CLASSES[state],
                    )}
                    aria-hidden
                  >
                    {state === "done" ? (
                      <CheckIcon className="size-3" />
                    ) : state === "skipped" ? (
                      <MinusIcon className="size-3" />
                    ) : (
                      number
                    )}
                  </span>
                  <span
                    className={cn(
                      "min-w-0 truncate text-[13px] max-sm:hidden",
                      state === "current" ? "font-medium text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {step}
                    {note ? (
                      <>
                        <span className="px-1 opacity-60" aria-hidden>
                          ·
                        </span>
                        <span className="opacity-80">{note}</span>
                      </>
                    ) : null}
                  </span>
                </span>
              </Step>
            </li>
          );
        })}
      </ol>
      {current === undefined ? null : (
        <p className="text-xs text-muted-foreground sm:hidden" aria-hidden>
          {gt("Step {number} of {count}: {step}", {
            number: currentStep + 1,
            count: steps.length,
            step: current,
          })}
        </p>
      )}
    </div>
  );
}

export function WizardPanel({
  children,
  holdHeight = false,
  className,
  label,
}: {
  readonly children: ReactNode;
  readonly holdHeight?: boolean;
  readonly className?: string;
  readonly label?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const shownLabelRef = useRef(label);

  // oxlint-disable-next-line desk/no-unreasoned-state-sync -- moves DOM focus to the panel when its step changes, inside the commit so Base UI's dialog does not return it to the popup
  useLayoutEffect(() => {
    if (shownLabelRef.current === label) return;
    shownLabelRef.current = label;

    const panel = panelRef.current;
    const active = document.activeElement;
    if (panel === null || panel.contains(active)) return;
    const inDialog = panel.closest('[data-slot="dialog-popup"]')?.contains(active) ?? false;
    if (active !== document.body && !inDialog) return;
    panel.focus({ preventScroll: true });
  }, [label]);

  return (
    <div
      ref={panelRef}
      data-slot="dialog-panel"
      {...(label === undefined ? {} : { role: "group", "aria-label": label, tabIndex: -1 })}
      className={cn(
        "min-w-0 space-y-4 bg-(--aui-surface) grain-xs px-5 py-5 ring-1 ring-(--aui-border) outline-none",
        className,
      )}
    >
      <AnimatedHeight holdHeight={holdHeight}>{children}</AnimatedHeight>
    </div>
  );
}
