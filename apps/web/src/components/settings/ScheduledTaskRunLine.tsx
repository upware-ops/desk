import { Toolbar } from "@base-ui/react/toolbar";
import { minuteTick } from "@desk/client-runtime/clock";
import { useGT, useMessages } from "gt-react";
import { Fragment, useSyncExternalStore } from "react";

import { useClientSettings } from "../../hooks/useSettings";
import { getDocumentActivity, subscribeDocumentActivity } from "../../lib/documentActivity";
import { cn } from "../../lib/utils";
import {
  formatDayAwareTimestamp,
  formatShortTimestamp,
  formatUpcomingTimestamp,
} from "../../timestampFormat";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import {
  relativeLabel,
  scheduledTaskRunLine,
  scheduledTaskTriggerId,
  type ScheduledTaskRunLineEntry,
} from "./scheduledTasksSettings.logic";

const subscribeNever = () => () => {};
const isDocumentVisible = () => getDocumentActivity().visible;
const alwaysVisible = () => true;

function useVisibleNowMs(): number {
  const visible = useSyncExternalStore(subscribeDocumentActivity, isDocumentVisible, alwaysVisible);
  const minute = useSyncExternalStore(
    visible ? minuteTick.subscribe : subscribeNever,
    minuteTick.getSnapshot,
    minuteTick.getSnapshot,
  );
  return Date.parse(`${minute}:00.000Z`);
}

const AXIS_TOP_PX = 40;
const LEVEL_STEP_PX = 10;

const MARK_GLYPH_CLASS = {
  next: "rounded-full border border-muted-foreground bg-card",
  running: "rounded-full bg-info ring-2 ring-info/30",
  succeeded: "rounded-full bg-success",
  failed: "rotate-45 rounded-[1px] bg-destructive",
} as const;

export function ScheduledTaskRunLine({
  entries,
  openKey,
  onOpen,
}: {
  readonly entries: ReadonlyArray<ScheduledTaskRunLineEntry>;
  readonly openKey: string | null;
  readonly onOpen: (key: string) => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const nowMs = useVisibleNowMs();
  const line = scheduledTaskRunLine(entries, nowMs);

  const offset = (atMs: number) =>
    `${((atMs - line.startMs) / (line.endMs - line.startMs)) * 100}%`;
  const taskName = (entry: ScheduledTaskRunLineEntry) =>
    entry.machine === null ? entry.task.title : `${entry.task.title} · ${entry.machine}`;
  const markLabel = (mark: (typeof line.marks)[number]) => {
    const task = taskName(mark.entry);
    const at = new Date(mark.atMs).toISOString();
    if (mark.kind === "next") {
      const time = formatUpcomingTimestamp(at, timestampFormat, nowMs, undefined, messages);
      return gt("{task}: next run {time}", { task, time });
    }
    const time = formatDayAwareTimestamp(at, timestampFormat, nowMs, undefined, messages);
    if (mark.kind === "running") return gt("{task}: running since {time}", { task, time });
    if (mark.kind === "succeeded") return gt("{task}: succeeded {time}", { task, time });
    return gt("{task}: failed {time}", { task, time });
  };

  return (
    <div className="@container/run-line px-3 pt-2.5 pb-3 sm:px-4">
      <div className="relative h-15">
        <span
          aria-hidden
          className="absolute top-3 left-0 h-7 rounded-s-md bg-muted/60"
          style={{ width: offset(nowMs) }}
        />
        <span aria-hidden className="absolute inset-x-0 top-10 h-px bg-border" />
        {line.hours.map((hour) => (
          <Fragment key={hour.atMs}>
            <span
              aria-hidden
              className="absolute top-10 h-1 w-px bg-border"
              style={{ left: offset(hour.atMs) }}
            />
            {hour.label === null ? null : (
              <span
                aria-hidden
                className={cn(
                  "absolute top-12 -translate-x-1/2 whitespace-nowrap text-2xs leading-3 text-muted-foreground tabular-nums",
                  hour.label === "wide" && "hidden @min-[28rem]/run-line:block",
                )}
                style={{ left: offset(hour.atMs) }}
              >
                {formatShortTimestamp(new Date(hour.atMs).toISOString(), timestampFormat)}
              </span>
            )}
          </Fragment>
        ))}
        <span
          aria-hidden
          className="absolute top-3 h-8 w-px -translate-x-1/2 bg-foreground/50"
          style={{ left: offset(nowMs) }}
        />
        <span
          aria-hidden
          className="absolute top-0 -translate-x-1/2 text-2xs leading-3 font-medium text-foreground"
          style={{ left: offset(nowMs) }}
        >
          {gt("Now", { $context: "the current time on the line of scheduled runs" })}
        </span>
        {line.marks.length > 0 ? (
          <Toolbar.Root aria-label={gt("Runs around now")} loopFocus className="absolute inset-0">
            {line.marks.map((mark) => {
              const label = markLabel(mark);
              return (
                <SharedTooltipTrigger
                  key={mark.key}
                  label={label}
                  render={
                    <Toolbar.Button
                      aria-label={label}
                      onClick={() => {
                        onOpen(mark.entry.key);
                        document.getElementById(scheduledTaskTriggerId(mark.entry.key))?.focus();
                      }}
                      className={cn(
                        "absolute flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:size-8",
                        mark.entry.key === openKey && "bg-foreground/12",
                      )}
                      style={{
                        left: offset(mark.atMs),
                        top: AXIS_TOP_PX - mark.level * LEVEL_STEP_PX,
                      }}
                    >
                      <span aria-hidden className={cn("size-2", MARK_GLYPH_CLASS[mark.kind])} />
                    </Toolbar.Button>
                  }
                />
              );
            })}
          </Toolbar.Root>
        ) : null}
      </div>
      <p className="truncate text-xs text-muted-foreground">
        {line.next === null
          ? gt("No upcoming runs")
          : gt("Next run: {task} {when}", {
              task: taskName(line.next),
              when: relativeLabel(line.next.task.nextRunAt, nowMs, messages),
            })}
      </p>
    </div>
  );
}
