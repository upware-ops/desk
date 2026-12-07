import { useAtomValue } from "@effect/atom-react";
import { toServerClock } from "@desk/client-runtime/clock";
import {
  formatWorkingDurationLabel,
  type EnvironmentThreadShell,
} from "@desk/client-runtime/state/models";
import { Link } from "@tanstack/react-router";
import * as Option from "effect/Option";
import { Atom } from "effect/reactivity";
import { msg, useMessages } from "gt-react";
import {
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotDashedIcon,
  HandIcon,
  MessageCircleQuestionIcon,
  ShieldQuestionIcon,
  UserRoundIcon,
} from "lucide-react";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";

import { useDeadlinePassed } from "../hooks/useDeadline";
import { useThreadRouteRef } from "../hooks/useThreadRouteTarget";
import { observeResize } from "../lib/observeResize";
import { tickTextContent } from "../lib/tickTextContent";
import { cn } from "../lib/utils";
import { useProjects } from "../state/entities";
import { liveShellEnvironmentIdsAtom } from "../state/shell";
import { environmentThreadShells } from "../state/threads";
import {
  resolveSidebarRowAccessibility,
  resolveSidebarThreadStatus,
  type SidebarThreadStatus,
} from "./Sidebar.logic";
import {
  keepThreadActivity,
  partitionThreadActivity,
  threadActivityDetail,
  threadActivitySince,
  threadActivitySummary,
  type ThreadActivity,
} from "./ThreadActivityPill.logic";
import { Button } from "./ui/button";
import { EmptyState } from "./ui/empty-state-clean";
import { Popover } from "./ui/popover-clean";
import { SharedTooltipTrigger } from "./ui/shared-tooltip";
import { SidebarMenuButton, useSidebar } from "./ui/sidebar";

type ThreadActivitySurface = "titlebar" | "sidebar";

const threadActivityAtom = Atom.make((get) => {
  const next = partitionThreadActivity(
    get(environmentThreadShells.quietThreadShellsAtom),
    get(liveShellEnvironmentIdsAtom),
    get(environmentThreadShells.delegatedUnderParentAtom),
  );
  const previous = Option.getOrNull(get.self<ThreadActivity>());
  return previous === null ? next : keepThreadActivity(previous, next);
}).pipe(Atom.withLabel("thread-activity"));

// The Working shelf's exit grace: a run can end moments before its continuation starts.
const EXIT_GRACE_MS = 2_000;
const NO_THREADS: ReadonlyArray<EnvironmentThreadShell> = [];

const EMPTY_LABEL = {
  titlebar: msg("No thread is working or needs you."),
  sidebar: msg("Nothing waits on you."),
} as const;

const GROUP_LABEL = {
  "needs-you": msg("Needs you", { $context: "group of threads that wait on the user" }),
  working: msg("Working", { $context: "sidebar section" }),
} as const;

const TITLEBAR_STATUS_WIDTH = "--workspace-titlebar-status-width";

function useShownThreadActivity(needsYouOnly: boolean): ThreadActivity | null {
  const activity = useAtomValue(threadActivityAtom);
  const needsYou = activity.needsYou;
  const working = needsYouOnly ? NO_THREADS : activity.working;
  const empty = needsYou.length === 0 && working.length === 0;
  const [held, setHeld] = useState<ThreadActivity & { readonly emptiedAt: number | null }>(() => ({
    needsYou,
    working,
    emptiedAt: empty ? 0 : null,
  }));
  if (
    !empty &&
    (held.needsYou !== needsYou || held.working !== working || held.emptiedAt !== null)
  ) {
    setHeld({ needsYou, working, emptiedAt: null });
  } else if (empty && held.emptiedAt === null) {
    setHeld((current) => ({ ...current, emptiedAt: Date.now() }));
  }
  const graceOver = useDeadlinePassed(
    held.emptiedAt === null ? null : held.emptiedAt + EXIT_GRACE_MS,
  );
  if (!empty) return { needsYou, working };
  return graceOver ? null : held;
}

// Page headers pad past the sidebar toggle by this much more while the pill sits beside it.
function reserveTitlebarRoom(pill: HTMLSpanElement | null) {
  const wrapper = pill?.closest<HTMLElement>('[data-slot="sidebar-wrapper"]');
  if (!pill || !wrapper) return;
  const stop = observeResize(pill, ([entry]) => {
    const width = entry?.borderBoxSize[0]?.inlineSize ?? 0;
    if (width > 0) {
      wrapper.style.setProperty(
        TITLEBAR_STATUS_WIDTH,
        `calc(${width}px + var(--workspace-titlebar-control-gap))`,
      );
    } else {
      wrapper.style.removeProperty(TITLEBAR_STATUS_WIDTH);
    }
  });
  return () => {
    if (pill.contains(document.activeElement)) {
      wrapper
        .querySelector<HTMLElement>('[data-sidebar-control] [data-sidebar="trigger"]')
        ?.focus({ preventScroll: true });
    }
    stop();
    wrapper.style.removeProperty(TITLEBAR_STATUS_WIDTH);
  };
}

function keepFocusInSidebarHeader(pill: HTMLSpanElement | null) {
  if (pill === null) return;
  return () => {
    if (pill.contains(document.activeElement)) {
      pill.previousElementSibling
        ?.querySelector<HTMLElement>("input")
        ?.focus({ preventScroll: true });
    }
  };
}

function moveRowFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const rows = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>("[data-thread-activity-row]"),
  );
  if (rows.length === 0) return;
  const index = rows.findIndex((row) => row === document.activeElement);
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? rows.length - 1
        : event.key === "ArrowDown"
          ? (index + 1) % rows.length
          : (index <= 0 ? rows.length : index) - 1;
  event.preventDefault();
  rows[next]?.focus();
}

function keepFocusInList(row: HTMLAnchorElement | null) {
  if (row === null) return;
  return () => {
    if (row === document.activeElement) {
      row.closest<HTMLElement>("[popover]")?.focus({ preventScroll: true });
    }
  };
}

function rowLook(status: SidebarThreadStatus) {
  switch (status) {
    case "approval":
      return { Icon: ShieldQuestionIcon, toneClassName: "text-warning-foreground" };
    case "input":
      return { Icon: MessageCircleQuestionIcon, toneClassName: "text-warning-foreground" };
    case "request":
      return { Icon: UserRoundIcon, toneClassName: "text-warning-foreground" };
    case "waiting":
      return { Icon: CircleDotDashedIcon, toneClassName: "text-muted-foreground" };
    default:
      return { Icon: CircleDashedIcon, toneClassName: "text-info-foreground" };
  }
}

function ThreadActivityRow(props: {
  readonly thread: EnvironmentThreadShell;
  readonly projectTitle: string | null;
  readonly isActive: boolean;
  readonly onNavigate: () => void;
}) {
  const m = useMessages();
  const { thread } = props;
  const status = resolveSidebarThreadStatus(thread);
  const detail = threadActivityDetail(thread, status, m);
  const since = threadActivitySince(thread, status);
  const look = rowLook(status);
  const accessibility = resolveSidebarRowAccessibility({
    title: thread.title,
    statusLabel: detail,
    projectDisplayName: props.projectTitle,
    isActive: props.isActive,
  });
  return (
    <li>
      <Link
        ref={keepFocusInList}
        to="/$environmentId/$threadId"
        params={{ environmentId: thread.environmentId, threadId: thread.id }}
        data-thread-activity-row=""
        aria-label={accessibility.label}
        aria-current={accessibility.current}
        onClick={props.onNavigate}
        className="flex h-12 items-center gap-2.5 rounded-md px-2 text-start outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-[current=page]:bg-accent"
      >
        <look.Icon aria-hidden className={cn("size-4 shrink-0", look.toneClassName)} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-baseline gap-2">
            <span
              dir="auto"
              className="min-w-0 flex-1 truncate text-sm font-medium text-foreground"
            >
              {thread.title}
            </span>
            {since === null ? null : (
              <span
                aria-hidden
                ref={tickTextContent(
                  (nowMs) =>
                    formatWorkingDurationLabel(
                      toServerClock(thread.environmentId, nowMs) - since,
                      m,
                    ),
                  true,
                )}
                className="shrink-0 text-xs tabular-nums text-muted-foreground"
              />
            )}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {[props.projectTitle, detail].filter(Boolean).join(" · ")}
          </span>
        </span>
      </Link>
    </li>
  );
}

function ThreadActivityList(props: {
  readonly activity: ThreadActivity | null;
  readonly emptyLabel: string;
  readonly listId: string;
  readonly onNavigate: () => void;
}) {
  const m = useMessages();
  const projects = useProjects();
  const routeRef = useThreadRouteRef();
  const { activity } = props;
  const groups = (
    [
      { key: "needs-you", threads: activity?.needsYou ?? NO_THREADS },
      { key: "working", threads: activity?.working ?? NO_THREADS },
    ] as const
  ).filter((group) => group.threads.length > 0);
  if (groups.length === 0) {
    return <EmptyState bare icon={<CircleCheckIcon />} title={props.emptyLabel} />;
  }
  const projectTitleByKey = new Map(
    projects.map((project) => [`${project.environmentId}:${project.id}`, project.title] as const),
  );
  return (
    <div className="-mx-1.5 flex max-h-[min(24rem,60dvh)] flex-col gap-2 overflow-y-auto overscroll-contain">
      {groups.map((group) => {
        const headingId = `${props.listId}-${group.key}`;
        return (
          <div key={group.key}>
            <p
              id={headingId}
              className="flex items-center gap-2 px-2 pb-1 text-xs font-medium text-muted-foreground"
            >
              {m(GROUP_LABEL[group.key])}
              <span aria-hidden className="ms-auto tabular-nums">
                {group.threads.length}
              </span>
            </p>
            <ul aria-labelledby={headingId} className="flex flex-col">
              {group.threads.map((thread) => (
                <ThreadActivityRow
                  key={`${thread.environmentId}:${thread.id}`}
                  thread={thread}
                  projectTitle={
                    projectTitleByKey.get(`${thread.environmentId}:${thread.projectId}`) ?? null
                  }
                  isActive={
                    routeRef?.environmentId === thread.environmentId &&
                    routeRef.threadId === thread.id
                  }
                  onNavigate={props.onNavigate}
                />
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

export function ThreadActivityPill({ surface }: { readonly surface: ThreadActivitySurface }) {
  const m = useMessages();
  const shown = useShownThreadActivity(surface === "sidebar");
  const [open, setOpen] = useState(false);
  const listId = useId();
  const { isMobile, setOpenMobile } = useSidebar();
  if (shown === null && !open) return null;

  const needsYou = shown?.needsYou.length ?? 0;
  const working = shown?.working.length ?? 0;
  const emptyLabel = m(EMPTY_LABEL[surface]);
  const label = threadActivitySummary(needsYou, working, m) ?? emptyLabel;
  const triggerProps = {
    "aria-label": label,
    "aria-haspopup": "dialog" as const,
    "aria-expanded": open,
    "aria-controls": open ? listId : undefined,
    onClick: () => setOpen((value) => !value),
  };
  const counts: ReactNode = (
    <>
      {needsYou > 0 ? (
        <span className="inline-flex items-center gap-1 tabular-nums text-warning-foreground">
          <HandIcon aria-hidden className="size-3.5 text-current" />
          {needsYou}
        </span>
      ) : null}
      {working > 0 ? (
        <span
          className={cn(
            "inline-flex items-center gap-1 tabular-nums",
            needsYou > 0 && "ms-1 max-sm:hidden",
          )}
        >
          <CircleDashedIcon aria-hidden className="size-3.5 text-info-foreground" />
          {working}
        </span>
      ) : null}
      {needsYou === 0 && working === 0 ? (
        <CircleCheckIcon aria-hidden className="size-3.5 text-current" />
      ) : null}
    </>
  );

  return (
    <span
      ref={surface === "titlebar" ? reserveTitlebarRoom : keepFocusInSidebarHeader}
      className={cn(
        "relative flex shrink-0 transition-opacity duration-150 ease-out starting:opacity-0 motion-reduce:transition-none",
        surface === "titlebar" && "pointer-events-auto [-webkit-app-region:no-drag]",
      )}
    >
      <SharedTooltipTrigger
        disabled={open}
        label={label}
        {...(surface === "titlebar" ? { side: "bottom" as const } : {})}
        render={
          surface === "titlebar" ? (
            <Button variant="ghost" size="sm-pill" {...triggerProps} />
          ) : (
            <SidebarMenuButton
              size="sm"
              className="relative w-auto shrink-0 overflow-visible pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2"
              {...triggerProps}
            />
          )
        }
      >
        {counts}
      </SharedTooltipTrigger>
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        side="bottom"
        align="start"
        width={320}
        id={listId}
        aria-label={label}
        className="[-webkit-app-region:no-drag]"
        onKeyDown={moveRowFocus}
      >
        <ThreadActivityList
          activity={shown}
          emptyLabel={emptyLabel}
          listId={listId}
          onNavigate={() => {
            setOpen(false);
            if (surface === "sidebar" && isMobile) setOpenMobile(false);
          }}
        />
      </Popover>
    </span>
  );
}
