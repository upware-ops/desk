import { CircleCheckIcon, CircleMinusIcon, PenLineIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { Kbd } from "~/components/ui/kbd-clean";
import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import { CheckboxMark } from "../ui/checkbox";

const ROW_COLUMNS = "grid-cols-[var(--composer-banner-icon-column,1.75rem)_minmax(0,1fr)_auto]";

const ROW = cn(
  "grid w-full min-w-0 items-start gap-x-1 rounded-(--clean-radius-row) py-1.5 pe-1.5 text-start outline-none transition-colors duration-150 motion-reduce:transition-none pointer-coarse:min-h-11 pointer-coarse:content-center",
  ROW_COLUMNS,
  "enabled:cursor-pointer enabled:hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40",
);

function Hint({ className, ...props }: ComponentProps<"p">) {
  return <p className={cn("text-xs text-muted-foreground", className)} {...props} />;
}

function Options({ className, ...props }: ComponentProps<"div">) {
  return (
    <div role="group" className={cn("mt-1 grid gap-px wrap-anywhere", className)} {...props} />
  );
}

function Option({
  mark,
  selected,
  label,
  description,
  shortcut,
  className,
  ...props
}: Omit<ComponentProps<"button">, "children" | "type"> & {
  mark: "radio" | "checkbox";
  selected: boolean;
  label: string;
  description?: string | undefined;
  shortcut?: number | undefined;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      data-question-option=""
      className={cn(
        ROW,
        "text-foreground aria-pressed:bg-foreground/[0.06] aria-pressed:enabled:hover:bg-foreground/[0.08]",
        className,
      )}
      {...props}
    >
      {/* The h-5 slots match the label's line box, so the mark and the key stay on its first line. */}
      <span className="pointer-events-none flex h-5 items-center justify-center">
        {mark === "checkbox" ? (
          <CheckboxMark checked={selected} variant="contrast" />
        ) : (
          <OptionRadio checked={selected} />
        )}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium" dir={textDirection(label)}>
          {label}
        </span>
        {description === undefined ? null : (
          <span className="text-xs text-muted-foreground" dir={textDirection(description)}>
            {description}
          </span>
        )}
      </span>
      {shortcut === undefined ? null : (
        <span className="flex h-5 items-center pointer-coarse:hidden">
          <Kbd>{shortcut}</Kbd>
        </span>
      )}
    </button>
  );
}

function Preview({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "ms-[calc(var(--composer-banner-icon-column,1.75rem)+--spacing(1))] me-1.5 mt-0.5 mb-1 rounded-(--clean-radius-row) border border-border/60 bg-muted/30 px-2.5 py-1.5",
        className,
      )}
      {...props}
    />
  );
}

function CustomAnswer({
  active,
  className,
  children,
  ...props
}: Omit<ComponentProps<"button">, "type"> & { active: boolean }) {
  return (
    <button
      type="button"
      data-active={active ? "" : undefined}
      className={cn(
        ROW,
        "text-muted-foreground data-active:bg-foreground/[0.06] data-active:text-foreground data-active:enabled:hover:bg-foreground/[0.08]",
        className,
      )}
      {...props}
    >
      <span className="pointer-events-none flex h-5 items-center justify-center">
        <PenLineIcon aria-hidden className="size-3.5" />
      </span>
      <span className="min-w-0 truncate text-sm font-medium">{children}</span>
    </button>
  );
}

function EarlierAnswers({ className, ...props }: ComponentProps<"ol">) {
  return (
    <ol
      className={cn("mt-1.5 grid gap-0.5 border-t border-border/50 pt-1.5 pb-1", className)}
      {...props}
    />
  );
}

function EarlierAnswer({
  header,
  skipped,
  className,
  children,
  ...props
}: ComponentProps<"li"> & { header: string; skipped: boolean; children: ReactNode }) {
  const Mark = skipped ? CircleMinusIcon : CircleCheckIcon;
  return (
    <li
      className={cn(
        "grid grid-cols-[var(--composer-banner-icon-column,1.75rem)_minmax(0,1fr)] items-center gap-x-1 pe-1.5 text-xs text-muted-foreground",
        className,
      )}
      {...props}
    >
      <span className="flex items-center justify-center">
        <Mark aria-hidden className="size-3.5" />
      </span>
      <span className="flex min-w-0 items-baseline gap-1.5">
        <span
          className="max-w-2/5 shrink-0 truncate font-medium text-foreground/80"
          dir={textDirection(header)}
        >
          {header}
        </span>
        <span className="min-w-0 truncate">{children}</span>
      </span>
    </li>
  );
}

// Drawn with ui/radio-group's look instead of using its Radio: Radio only checks inside a
// RadioGroup, whose arrow keys select options and would trip the single-select auto-advance.
function OptionRadio({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-flex size-4.5 shrink-0 items-center justify-center rounded-full border border-foreground/55 bg-background not-dark:bg-clip-padding sm:size-4 dark:bg-input/32",
        checked ? "shadow-none" : "shadow-xs/5",
      )}
    >
      {checked ? (
        <span className="-inset-px absolute flex items-center justify-center rounded-full bg-primary before:size-2 before:rounded-full before:bg-primary-foreground sm:before:size-1.5" />
      ) : null}
    </span>
  );
}

/** Desk's question card: the parts of "the agent asks you to choose", laid on the composer banner's icon column. */
export const QuestionCard = {
  Hint,
  Options,
  Option,
  Preview,
  CustomAnswer,
  EarlierAnswers,
  EarlierAnswer,
};
