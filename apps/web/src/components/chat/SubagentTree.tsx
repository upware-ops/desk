import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentProject } from "@desk/client-runtime/state/shell";
import type { SideThreadOpenIntent } from "@desk/client-runtime/side-thread";
import { summarizeSubagentStatuses } from "@desk/client-runtime/state/subagent-display";
import type { SubagentWorkflowGroup } from "@desk/client-runtime/state/subagentRuntime";
import { THREAD_STATUS_TEXT } from "@desk/client-runtime/state/thread-activity-announcement";
import {
  approvalTextParts,
  PUSH_HOOKS_APPROVAL_QUESTION,
} from "@desk/client-runtime/state/thread-requests";
import type {
  EnvironmentId,
  OrchestrationV2ThreadShell,
  ProviderRequestKind,
  ScopedThreadRef,
  ServerProvider,
  ThreadId,
} from "@desk/contracts";
import { msg, T, useGT, useMessages, Var } from "gt-react";
import { BotIcon, ChevronDownIcon, SquareIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { useSideThreadTrigger } from "../../hooks/useSideThreadTrigger";
import type { MessageResolver } from "../../i18n/messages";
import { cn } from "../../lib/utils";
import type { ProviderInstanceEntry } from "../../providerInstances";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { useLinkedThreadOpener } from "../../state/linkedThreadView";
import { useEnvironmentShellStatus } from "../../state/shell";
import { childThreadApprovalsAtom, threadFamilies } from "../../state/threads";
import { isThreadRouteSnapshotAuthoritative } from "../../threadRoutes";
import { ThreadHoverCardPopup } from "../ThreadHoverCard";
import { Badge, type BadgeTone } from "../ui/badge-clean";
import { CollapsibleSectionHeader, SectionHeaderStatus } from "../ui/collapsible-section-header";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Spinner } from "../ui/spinner";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import { AgentElapsed } from "./AgentElapsed";
import { SubagentTooltipContent } from "./SubagentTooltipContent";
import type { SubagentNode, SubagentPhase, SubagentStop } from "./subagentTree.logic";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import { ThreadRelationshipIcon, threadRelationshipStatusLabel } from "./ThreadRelationshipIcon";
import {
  THREAD_DETAILS_PANEL_SPLIT_GROUP_CLASS,
  THREAD_DETAILS_PANEL_SPLIT_SEPARATOR_CLASS,
} from "./threadDetailsPanelStyles";

/** What every row of one thread's subagent tree shares. */
export interface SubagentTreeShared {
  /** The thread whose details show the tree: side tabs open in its panel. */
  readonly panelRef: ScopedThreadRef;
  readonly providers: ReadonlyArray<ServerProvider> | undefined;
  readonly providerEntries: ReadonlyArray<ProviderInstanceEntry>;
  readonly anyInstanceBadge: boolean;
  readonly parentThread: Pick<OrchestrationV2ThreadShell, "projectId" | "worktreePath"> | undefined;
  readonly parentProject: EnvironmentProject | undefined;
  readonly onOpenThread: (threadId: ThreadId, intent: SideThreadOpenIntent) => void;
  readonly onStop: (stop: SubagentStop) => void;
  readonly stoppingId: string | null;
}

/** The full title, since the row truncates it, with what a click does. */
export function LineageTooltipContent(props: {
  readonly title: string;
  readonly hint: string | null;
}) {
  return (
    <>
      <span className="block font-medium">{props.title}</span>
      {props.hint === null ? null : (
        <span className="block text-muted-foreground">{props.hint}</span>
      )}
    </>
  );
}

/** Loads the idle subagents shells leave out, while this thread's lineage shows nesting. */
export function SubagentFamilyRead(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly enabled: boolean;
}) {
  const { environmentId, threadId } = props;
  const live = isThreadRouteSnapshotAuthoritative(useEnvironmentShellStatus(environmentId));
  const mount = props.enabled && live;
  // oxlint-disable-next-line desk/no-unreasoned-state-sync -- holds the thread's family in the thread family registry while its lineage shows nested subagents
  useEffect(() => {
    if (!mount) return;
    return threadFamilies.mount(appAtomRegistry, environmentId, threadId);
  }, [mount, environmentId, threadId]);
  return null;
}

const APPROVAL_KIND_LABEL = {
  command: msg("Command approval"),
  "file-change": msg("File change approval"),
  "file-read": msg("File read approval"),
  permission: msg("App permission approval"),
  "mcp-elicitation": msg("App access approval"),
} satisfies Record<ProviderRequestKind, string>;

/** One line of what a child waiting for approval asks, as the approval card shows it. */
function SubagentApprovalLine(props: {
  readonly panelRef: ScopedThreadRef;
  readonly threadId: ThreadId;
}) {
  const m = useMessages();
  const approval = useAtomValue(childThreadApprovalsAtom(props.panelRef)).find(
    (entry) => entry.thread.threadId === props.threadId,
  )?.approval;
  if (approval === undefined) return null;
  if (approval.pushHooks) return m(PUSH_HOOKS_APPROVAL_QUESTION);
  const line = approval.detail?.split(/\r?\n/u, 1)[0]?.trim();
  if (!line) return m(APPROVAL_KIND_LABEL[approval.requestKind]);
  return approvalTextParts(line).parts.map((part, index) =>
    part.named ? (
      // oxlint-disable-next-line react/no-array-index-key -- parts never reorder and two may read alike
      <span key={index} className="rounded-xs bg-warning-surface text-warning-foreground">
        {part.text}
      </span>
    ) : (
      part.text
    ),
  );
}

function statusText(node: SubagentNode, resolve: MessageResolver): string {
  if (node.request === "approval") return resolve(THREAD_STATUS_TEXT.approval);
  if (node.request === "input") return resolve(THREAD_STATUS_TEXT.input);
  if (node.status === "running" || node.status === "in_progress") {
    return resolve(THREAD_STATUS_TEXT.working);
  }
  return threadRelationshipStatusLabel(node.status, resolve);
}

function statusTone(node: SubagentNode): BadgeTone {
  if (node.request !== null) return "warning";
  switch (node.status) {
    case "running":
    case "in_progress":
    case "preparing":
    case "starting":
      return "info";
    case "completed":
      return "success";
    case "failed":
    case "error":
      return "danger";
    default:
      return "neutral";
  }
}

function workflowSummary(workflow: SubagentWorkflowGroup, resolve: MessageResolver) {
  const statuses = [
    ...workflow.phases.flatMap((phase) => phase.members),
    ...workflow.unphasedMembers,
  ].map((member) => member.status);
  return statuses.length === 0 ? null : summarizeSubagentStatuses(statuses, resolve);
}

function AgentRowContent(props: {
  readonly node: SubagentNode;
  readonly shared: SubagentTreeShared;
}) {
  const { node, shared } = props;
  const gt = useGT();
  const m = useMessages();
  const summary = node.workflow === null ? null : workflowSummary(node.workflow, m);
  return (
    <>
      <ThreadRelationshipIcon
        driver={node.driver}
        provider={node.provider}
        {...(node.remote === null ? { providerEntries: shared.providerEntries } : {})}
        anyInstanceBadge={shared.anyInstanceBadge}
        fallbackIcon={BotIcon}
        status={node.status}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span
          dir="auto"
          className="block truncate text-left text-sm font-medium leading-4 text-foreground/85"
        >
          {node.title}
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="flex shrink-0 items-center gap-1">
            <Badge tone={statusTone(node)}>{statusText(node, m)}</Badge>
            {node.archived ? <Badge>{gt("Archived", { $context: "thread state" })}</Badge> : null}
          </span>
          <span dir="auto" className="min-w-0 truncate text-xs font-normal text-muted-foreground">
            {node.request === "approval" && node.threadId !== null ? (
              <SubagentApprovalLine panelRef={shared.panelRef} threadId={node.threadId} />
            ) : node.remote !== null ? (
              <T>
                on <Var>{node.remote.remoteChild.label}</Var>
              </T>
            ) : node.workflow !== null ? (
              (summary ?? <T>No agents yet</T>)
            ) : (
              node.detail
            )}
          </span>
        </span>
      </span>
      {node.timing !== null || node.stop !== null ? (
        <span
          className={cn(
            "shrink-0 self-start text-2xs font-normal tabular-nums text-muted-foreground",
            node.stop !== null &&
              "min-w-6 text-end group-hover/row:opacity-0 group-focus-within/row:opacity-0 pointer-coarse:opacity-0 [@media(hover:none)]:opacity-0",
          )}
        >
          {node.timing === null ? null : <AgentElapsed agent={node.timing} compact />}
        </span>
      ) : null}
    </>
  );
}

function LocalAgentRow(props: {
  readonly node: SubagentNode;
  readonly shared: SubagentTreeShared;
  readonly branch: boolean;
}) {
  const { node, shared } = props;
  const gt = useGT();
  const trigger = useSideThreadTrigger();
  const threadId = node.archived ? null : node.threadId;
  const card = node.card;
  return (
    <Tooltip>
      <TooltipTrigger
        delay={200}
        render={
          <ThreadDetailsControl
            size="sm"
            variant="ghost"
            part={props.branch ? "primary" : "row"}
            multiline
            aria-disabled={threadId === null || undefined}
            {...(threadId === null
              ? {}
              : trigger((intent) => shared.onOpenThread(threadId, intent)))}
          />
        }
      >
        <AgentRowContent node={node} shared={shared} />
      </TooltipTrigger>
      {card === null ? (
        <TooltipPopup side="left">
          <LineageTooltipContent
            title={node.title}
            hint={threadId === null ? null : gt("Open subagent")}
          />
        </TooltipPopup>
      ) : (
        <ThreadHoverCardPopup side="left">
          <SubagentTooltipContent
            title={node.title}
            model={card.model}
            providerInstanceId={card.providerInstanceId}
            origin={card.origin}
            modelSelection={card.modelSelection}
            provider={node.provider}
            providers={shared.providers}
            driver={node.driver}
            elapsed={node.timing === null ? null : <AgentElapsed agent={node.timing} />}
            status={card.status}
            result={card.result}
            progress={card.progress}
            parentThread={shared.parentThread}
            childThread={node.thread ?? undefined}
            parentProject={shared.parentProject}
            childProject={node.project}
          />
        </ThreadHoverCardPopup>
      )}
    </Tooltip>
  );
}

/**
 * A task delegated to a linked environment. It has no thread here, so it opens the thread there:
 * in place when this client is connected to that environment, else read-only through this one.
 */
function RemoteAgentRow(props: {
  readonly node: SubagentNode;
  readonly remote: NonNullable<SubagentNode["remote"]>;
  readonly shared: SubagentTreeShared;
}) {
  const { node, remote, shared } = props;
  const gt = useGT();
  const opener = useLinkedThreadOpener(shared.panelRef, remote.remoteChild, node.title);
  const trigger = useSideThreadTrigger();
  const { label } = remote.remoteChild;
  return (
    <Tooltip>
      <TooltipTrigger
        delay={200}
        render={
          <ThreadDetailsControl
            size="sm"
            variant="ghost"
            part="row"
            multiline
            {...(opener ? trigger(opener.open, { panel: opener.mode === "linked" }) : {})}
          />
        }
      >
        <AgentRowContent node={node} shared={shared} />
      </TooltipTrigger>
      <TooltipPopup side="left">
        <LineageTooltipContent
          title={node.title}
          hint={
            opener?.mode === "linked"
              ? gt("Read the thread on {label}", { label })
              : gt("Open on {label}", { label })
          }
        />
      </TooltipPopup>
    </Tooltip>
  );
}

function SubagentStopButton(props: {
  readonly title: string;
  readonly stop: SubagentStop;
  readonly shared: SubagentTreeShared;
}) {
  const { stop, shared } = props;
  const gt = useGT();
  const stopping =
    shared.stoppingId === (stop.kind === "subagent" ? stop.threadId : stop.subagentId);
  return (
    <div className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover/row:pointer-events-auto group-hover/row:opacity-100 group-focus-within/row:pointer-events-auto group-focus-within/row:opacity-100 pointer-coarse:pointer-events-auto pointer-coarse:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100">
      <SharedTooltipTrigger
        render={
          <ThreadDetailsControl
            size="icon-xs"
            variant="ghost"
            part="icon"
            tone="destructive"
            aria-label={
              stop.kind === "subagent"
                ? gt("Stop subagent {threadTitle}", { threadTitle: props.title })
                : gt("Stop workflow {label}", { label: props.title })
            }
            disabled={shared.stoppingId !== null}
            onClick={() => shared.onStop(stop)}
          />
        }
        label={stop.kind === "subagent" ? <T>Stop subagent</T> : <T>Stop entire workflow</T>}
        side="left"
      >
        {stopping ? (
          <Spinner aria-hidden size="xs" />
        ) : (
          <SquareIcon aria-hidden className="size-3 fill-current" />
        )}
      </SharedTooltipTrigger>
    </div>
  );
}

function phaseElapsed(phase: SubagentPhase["phase"]) {
  const instants = (key: "startedAt" | "completedAt") =>
    phase.members
      .map((member) => member[key])
      .filter((value) => value !== null)
      .sort();
  const running = phase.state === "running";
  const startedAt = instants("startedAt")[0] ?? null;
  const completedAt = running ? null : (instants("completedAt").at(-1) ?? null);
  return {
    status: running ? ("running" as const) : ("completed" as const),
    startedAt: running || completedAt !== null ? startedAt : null,
    completedAt,
  };
}

const PHASE_STATUS_LABEL = {
  running: msg("running", { $context: "workflow phase status" }),
  failed: msg("failed", { $context: "workflow phase status" }),
  stopped: msg("stopped", { $context: "workflow phase status" }),
  done: msg("done", { $context: "workflow phase status" }),
  "not started": msg("not started", { $context: "workflow phase status" }),
} satisfies Record<ReturnType<typeof phaseStatusLabel>, string>;

function phaseStatusLabel(phase: SubagentPhase["phase"]) {
  if (phase.state === "running") return "running";
  if (phase.members.some((member) => member.status === "failed")) return "failed";
  if (
    phase.members.some((member) => member.status === "cancelled" || member.status === "interrupted")
  ) {
    return "stopped";
  }
  return phase.state === "done" ? "done" : "not started";
}

function SubagentPhaseItem(props: {
  readonly entry: SubagentPhase;
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly shared: SubagentTreeShared;
}) {
  const { phase } = props.entry;
  const gt = useGT();
  const m = useMessages();
  const listId = useId();
  const status = phaseStatusLabel(phase);
  const words = { title: phase.title, status: m(PHASE_STATUS_LABEL[status]) };
  return (
    <li>
      <CollapsibleSectionHeader
        variant="panel"
        tone={phase.state === "running" ? "emphasized" : "muted"}
        expanded={props.open}
        aria-controls={props.open ? listId : undefined}
        aria-label={
          props.open
            ? gt("Collapse {title} phase, {status}", words)
            : gt("Expand {title} phase, {status}", words)
        }
        onClick={props.onToggle}
        accessory={
          <>
            {status === "failed" ? (
              <SectionHeaderStatus>
                <T context="workflow phase status">Failed</T>
              </SectionHeaderStatus>
            ) : null}
            <span className="shrink-0 text-2xs font-normal tabular-nums">
              {gt(
                "{count, plural, one {{settled}/{count} agent} other {{settled}/{count} agents}}",
                { count: phase.members.length, settled: phase.settledCount },
              )}
            </span>
            <span className="shrink-0 text-2xs font-normal tabular-nums empty:hidden">
              <AgentElapsed agent={phaseElapsed(phase)} />
            </span>
          </>
        }
      >
        {phase.title}
      </CollapsibleSectionHeader>
      {props.open ? (
        <ul id={listId} className="m-0 list-none p-0">
          {props.entry.members.map((member) => (
            <SubagentTreeItem key={member.key} node={member} shared={props.shared} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * One subagent and, behind its own Expand button, the subagents below it. The row opens its
 * thread; Stop and the Expand button sit beside it, as the workflow row always had them.
 */
export function SubagentTreeItem(props: {
  readonly node: SubagentNode;
  readonly shared: SubagentTreeShared;
}) {
  const { node, shared } = props;
  const gt = useGT();
  const listId = useId();
  const [toggled, setToggled] = useState<boolean | null>(null);
  const [phaseOpen, setPhaseOpen] = useState<ReadonlyMap<number, boolean>>(() => new Map());
  const branch = node.childCount > 0;
  const expanded = toggled ?? node.asksBelow;
  return (
    <li data-branch-expanded={branch && expanded ? "" : undefined}>
      <div className={cn("flex w-full", branch && THREAD_DETAILS_PANEL_SPLIT_GROUP_CLASS)}>
        <div className="group/row relative flex min-w-0 flex-1">
          {node.remote === null ? (
            <LocalAgentRow node={node} shared={shared} branch={branch} />
          ) : (
            <RemoteAgentRow node={node} remote={node.remote} shared={shared} />
          )}
          {node.stop === null ? null : (
            <SubagentStopButton title={node.title} stop={node.stop} shared={shared} />
          )}
        </div>
        {branch ? (
          <>
            <span aria-hidden="true" className={THREAD_DETAILS_PANEL_SPLIT_SEPARATOR_CLASS} />
            <ThreadDetailsControl
              size="sm"
              variant="ghost"
              part="secondary"
              className="w-auto min-w-8"
              aria-expanded={expanded}
              aria-controls={expanded ? listId : undefined}
              aria-label={
                expanded
                  ? gt("Collapse {label}", { label: node.title })
                  : gt("Expand {label}", { label: node.title })
              }
              onClick={() => setToggled(!expanded)}
            >
              <span className="flex items-center gap-1 px-1.5">
                {expanded ? null : (
                  <>
                    {node.failedBelow > 0 ? (
                      <SectionHeaderStatus>
                        <T>
                          <Var>{node.failedBelow}</Var> failed
                        </T>
                      </SectionHeaderStatus>
                    ) : null}
                    <span className="text-xs font-normal tabular-nums text-muted-foreground">
                      {node.childCount}
                    </span>
                  </>
                )}
                <ChevronDownIcon
                  aria-hidden
                  className={cn(
                    "size-3.5 text-muted-foreground transition-transform motion-reduce:transition-none",
                    !expanded && "-rotate-90",
                  )}
                />
              </span>
            </ThreadDetailsControl>
          </>
        ) : null}
      </div>
      {branch && expanded ? (
        <ul id={listId} className="m-0 ms-4.5 list-none border-s border-border/60 p-0 ps-2">
          {node.phases.map((entry) => (
            <SubagentPhaseItem
              key={entry.key}
              entry={entry}
              open={phaseOpen.get(entry.phase.index) ?? entry.phase.state === "running"}
              onToggle={() =>
                setPhaseOpen((open) =>
                  new Map(open).set(
                    entry.phase.index,
                    !(open.get(entry.phase.index) ?? entry.phase.state === "running"),
                  ),
                )
              }
              shared={shared}
            />
          ))}
          {node.children.map((child) => (
            <SubagentTreeItem key={child.key} node={child} shared={shared} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}
