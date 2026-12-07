import type { EnvironmentThreadShell } from "@desk/client-runtime/state/models";
import { THREAD_STATUS_TEXT } from "@desk/client-runtime/state/thread-activity-announcement";
import {
  presentPendingBackgroundWork,
  presentProviderGoal,
} from "@desk/client-runtime/state/thread-execution";
import type { EnvironmentId } from "@desk/contracts";
import * as DateTime from "effect/DateTime";
import { msg } from "gt-react";

import type { MessageResolver } from "../i18n/messages";
import {
  filterSidebarV2VisibleThreads,
  resolveSidebarThreadStatus,
  resolveWorkingStartedAt,
  sortWorkingThreadsBySend,
  type SidebarThreadStatus,
} from "./Sidebar.logic";

export interface ThreadActivity {
  readonly needsYou: ReadonlyArray<EnvironmentThreadShell>;
  readonly working: ReadonlyArray<EnvironmentThreadShell>;
}

export function partitionThreadActivity(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  liveEnvironmentIds: ReadonlySet<EnvironmentId>,
  delegatedUnderParent: ReadonlySet<string>,
): ThreadActivity {
  const needsYou: EnvironmentThreadShell[] = [];
  const working: EnvironmentThreadShell[] = [];
  for (const thread of filterSidebarV2VisibleThreads(threads, null, delegatedUnderParent)) {
    if (!liveEnvironmentIds.has(thread.environmentId)) continue;
    switch (resolveSidebarThreadStatus(thread)) {
      case "approval":
      case "input":
      case "request":
        needsYou.push(thread);
        break;
      case "preparing":
      case "working":
      case "waiting":
        working.push(thread);
        break;
    }
  }
  return {
    needsYou: sortWorkingThreadsBySend(needsYou),
    working: sortWorkingThreadsBySend(working),
  };
}

function sameThreads(
  left: ReadonlyArray<EnvironmentThreadShell>,
  right: ReadonlyArray<EnvironmentThreadShell>,
): boolean {
  return left.length === right.length && left.every((thread, index) => thread === right[index]);
}

export function keepThreadActivity(previous: ThreadActivity, next: ThreadActivity): ThreadActivity {
  const needsYou = sameThreads(previous.needsYou, next.needsYou)
    ? previous.needsYou
    : next.needsYou;
  const working = sameThreads(previous.working, next.working) ? previous.working : next.working;
  return needsYou === previous.needsYou && working === previous.working
    ? previous
    : { needsYou, working };
}

export function threadActivitySummary(
  needsYou: number,
  working: number,
  resolve: MessageResolver,
): string | null {
  if (needsYou > 0 && working > 0) {
    return resolve(
      msg(
        "{needsYou, plural, one {{needsYou} thread needs you} other {{needsYou} threads need you}}, {working, plural, one {{working} working} other {{working} working}}",
        { needsYou, working },
      ),
    );
  }
  if (needsYou > 0) {
    return resolve(
      msg("{count, plural, one {{count} thread needs you} other {{count} threads need you}}", {
        count: needsYou,
      }),
    );
  }
  if (working > 0) {
    return resolve(
      msg("{count, plural, one {{count} thread working} other {{count} threads working}}", {
        count: working,
      }),
    );
  }
  return null;
}

export function threadActivityDetail(
  thread: EnvironmentThreadShell,
  status: SidebarThreadStatus,
  resolve: MessageResolver,
): string {
  switch (status) {
    case "approval":
      return resolve(THREAD_STATUS_TEXT.approval);
    case "input":
      return resolve(THREAD_STATUS_TEXT.input);
    case "request":
      return resolve(msg("Guest request"));
    case "preparing":
      return resolve(msg("Setting up"));
    case "waiting":
      return (
        presentPendingBackgroundWork(thread.pendingBackgroundTasks, resolve)?.title ??
        resolve(msg("Waiting", { $context: "thread status" }))
      );
    default:
      return thread.goal?.status === "active"
        ? `${presentProviderGoal(thread.goal, true, resolve).title} · ${thread.goal.objective}`
        : resolve(msg("Working", { $context: "thread status" }));
  }
}

export function threadActivitySince(
  thread: EnvironmentThreadShell,
  status: SidebarThreadStatus,
): number | null {
  const request = thread.source.pendingRuntimeRequest;
  const ownRequest = thread.hasPendingApprovals || thread.hasPendingUserInput;
  const since =
    status === "approval" || status === "input"
      ? ownRequest && request !== null
        ? DateTime.toEpochMillis(request.createdAt)
        : null
      : status === "preparing" || status === "working"
        ? Date.parse(resolveWorkingStartedAt(thread) ?? "")
        : status === "waiting"
          ? Date.parse(thread.latestRun?.completedAt ?? "")
          : null;
  return since !== null && Number.isFinite(since) ? since : null;
}
