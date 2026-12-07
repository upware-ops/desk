import type { EnvironmentProject } from "@desk/client-runtime/state/shell";
import {
  formatSubagentDisplayTitle,
  subagentDetailPreview,
} from "@desk/client-runtime/state/subagent-display";
import {
  workflowMemberModelSelection,
  type RuntimeSubagent,
  type SubagentWorkflowGroup,
} from "@desk/client-runtime/state/subagentRuntime";
import {
  orderWebThreadLineageRows,
  type ThreadRelationshipEdge,
  type ThreadRelationshipGraph,
  type ThreadRelationshipWalkRow,
} from "@desk/client-runtime/state/thread-relationships";
import {
  isOrchestrationV2WorkActive,
  isProviderNativeSubagentThread,
  type EnvironmentId,
  type OrchestrationV2RemoteTaskChild,
  type OrchestrationV2ShellThreadStatus,
  type OrchestrationV2Subagent,
  type OrchestrationV2ThreadShell,
  type OrchestrationV2TurnItemStatus,
  type ProviderDriverKind,
  type ProviderInstanceId,
  type ServerProvider,
  type ThreadId,
} from "@desk/contracts";
import * as DateTime from "effect/DateTime";

/** A task delegated to a linked environment. It has no thread here. */
export type RemoteSubagent = OrchestrationV2Subagent & {
  readonly remoteChild: OrchestrationV2RemoteTaskChild;
};

/** A subagent of this thread as its projection records it, keyed by its child thread. */
export type SubagentRecord = Omit<RuntimeSubagent, "id"> &
  Pick<
    OrchestrationV2Subagent,
    "id" | "threadId" | "runId" | "nativeTaskRef" | "driver" | "providerInstanceId" | "origin"
  > & {
    readonly nativeStatus: OrchestrationV2Subagent["status"];
    readonly modelSelection: OrchestrationV2Subagent["modelSelection"];
  };

export type SubagentStop =
  | {
      readonly kind: "subagent";
      readonly threadId: ThreadId;
      readonly agent: Pick<OrchestrationV2Subagent, "id" | "threadId">;
    }
  | { readonly kind: "workflow"; readonly subagentId: string };

/** What the hover card says about an agent its parent's projection records. */
export interface SubagentCard {
  readonly model: string | null;
  readonly providerInstanceId: ProviderInstanceId;
  readonly origin: OrchestrationV2Subagent["origin"];
  readonly modelSelection: OrchestrationV2Subagent["modelSelection"];
  readonly status: OrchestrationV2TurnItemStatus;
  readonly result: string | null;
  readonly progress: string | null;
}

export interface SubagentPhase {
  readonly key: string;
  readonly phase: SubagentWorkflowGroup["phases"][number];
  readonly members: ReadonlyArray<SubagentNode>;
}

export interface SubagentNode {
  readonly key: string;
  readonly title: string;
  readonly status: string | null;
  readonly request: "approval" | "input" | null;
  readonly detail: string | null;
  readonly timing: Pick<RuntimeSubagent, "status" | "startedAt" | "completedAt"> | null;
  readonly archived: boolean;
  /** The thread a click opens; null when it has none here. */
  readonly threadId: ThreadId | null;
  readonly remote: RemoteSubagent | null;
  readonly card: SubagentCard | null;
  readonly thread: OrchestrationV2ThreadShell | null;
  readonly provider: ServerProvider | undefined;
  readonly driver: ProviderDriverKind | undefined;
  readonly project: EnvironmentProject | undefined;
  readonly stop: SubagentStop | null;
  readonly workflow: SubagentWorkflowGroup | null;
  readonly phases: ReadonlyArray<SubagentPhase>;
  readonly children: ReadonlyArray<SubagentNode>;
  readonly childCount: number;
  readonly failedBelow: number;
  readonly asksBelow: boolean;
  readonly workingBelow: boolean;
}

export interface SubagentTree {
  readonly active: ReadonlyArray<SubagentNode>;
  readonly previous: ReadonlyArray<SubagentNode>;
  readonly previousFailedCount: number;
  readonly runningCount: number;
  /** Shells show a subagent below one of this thread's own. */
  readonly nested: boolean;
}

const FINISHED_STATUSES: ReadonlySet<string> = new Set([
  "completed",
  "failed",
  "error",
  "cancelled",
  "interrupted",
  "idle",
]);
const LIVE_RUN_STATUSES: ReadonlySet<string> = new Set([
  "preparing",
  "starting",
  "running",
  "waiting",
]);
const STOPPABLE_STATUSES: ReadonlySet<string> = new Set(["pending", "running", "waiting"]);
const NOTHING: ReadonlySet<string> = new Set();

const isFinished = (status: string | null) => FINISHED_STATUSES.has(status ?? "");
const isFailedAgentStatus = (status: string | null) => status === "failed" || status === "error";

function turnItemStatus(
  status: OrchestrationV2ShellThreadStatus | "queued",
): OrchestrationV2TurnItemStatus {
  return status === "preparing" || status === "starting" || status === "queued"
    ? "pending"
    : status === "rolled_back"
      ? "interrupted"
      : status;
}

function shellTiming(thread: OrchestrationV2ThreadShell) {
  const liveStatus = thread.activityRunStatus ?? (thread.status === "queued" ? "queued" : null);
  const startedAt = liveStatus ? thread.activityRunStartedAt : thread.latestRunStartedAt;
  const completedAt = liveStatus ? null : thread.latestRunCompletedAt;
  return {
    status: turnItemStatus(liveStatus ?? thread.status),
    startedAt: startedAt ? DateTime.formatIso(startedAt) : null,
    completedAt: completedAt ? DateTime.formatIso(completedAt) : null,
  };
}

/** A finished record whose child thread has run again since reads as that newer run. */
function currentSubagent<Agent extends RuntimeSubagent>(
  agent: Agent | undefined,
  childThread: OrchestrationV2ThreadShell | null,
): Agent | undefined {
  if (!agent || !childThread || isOrchestrationV2WorkActive(agent.status)) return agent;
  const live = childThread.activityRunStatus != null || childThread.status === "queued";
  const newerRun =
    childThread.latestRunRequestedAt &&
    DateTime.toEpochMillis(childThread.latestRunRequestedAt) >
      Date.parse(agent.completedAt ?? agent.startedAt ?? agent.updatedAt);
  if (!live && !newerRun) return agent;
  const timing = shellTiming(childThread);
  return {
    ...agent,
    status: timing.status,
    startedAt: timing.startedAt,
    completedAt: timing.completedAt,
    progress: null,
    result: null,
    error: null,
  };
}

// The rule client-runtime's threadShell.ts applies, privately, to a subagent asking its parent.
function childRequest(thread: OrchestrationV2ThreadShell | null): SubagentNode["request"] {
  const kind = thread?.pendingRuntimeRequest?.kind;
  if (
    thread === null ||
    kind === undefined ||
    kind === "auth_refresh" ||
    isProviderNativeSubagentThread(thread)
  ) {
    return null;
  }
  const live =
    thread.activityRunStatus !== undefined
      ? thread.activityRunStatus !== null
      : LIVE_RUN_STATUSES.has(thread.status);
  if (!live) return null;
  return kind === "user_input" ? "input" : "approval";
}

function canStopSubagent(agent: SubagentRecord | undefined): agent is SubagentRecord {
  return (
    agent !== undefined &&
    (agent.origin === "app_owned" ||
      (agent.origin === "provider_native" &&
        agent.driver === "claudeAgent" &&
        agent.runId != null &&
        agent.nativeTaskRef?.strength === "strong" &&
        agent.nativeTaskRef.nativeId !== null &&
        STOPPABLE_STATUSES.has(agent.nativeStatus))) &&
    agent.startedAt !== null &&
    STOPPABLE_STATUSES.has(agent.status)
  );
}

function summarize(
  node: Omit<SubagentNode, "childCount" | "failedBelow" | "asksBelow" | "workingBelow">,
): SubagentNode {
  const below = [...node.phases.flatMap((phase) => phase.members), ...node.children];
  return {
    ...node,
    childCount: below.length,
    failedBelow: below.reduce(
      (sum, child) => sum + (isFailedAgentStatus(child.status) ? 1 : 0) + child.failedBelow,
      0,
    ),
    asksBelow: below.some((child) => child.request !== null || child.asksBelow),
    workingBelow: below.some(
      (child) => !isFinished(child.status) || child.request !== null || child.workingBelow,
    ),
  };
}

function countRunning(nodes: ReadonlyArray<SubagentNode>): number {
  return nodes.reduce(
    (sum, node) =>
      sum +
      (node.status === "running" ? 1 : 0) +
      countRunning(node.phases.flatMap((phase) => phase.members)) +
      countRunning(node.children),
    0,
  );
}

/**
 * This thread's subagents as a tree: its own (`rows`, in display order, then `remotes`), each with
 * the subagents below it, workflows split into their phases. A level-1 agent stays out of
 * Previous agents while it or anything below it still works or asks.
 */
export function buildSubagentTree(input: {
  readonly threadId: ThreadId;
  readonly rows: ReadonlyArray<ThreadRelationshipWalkRow>;
  readonly remotes: ReadonlyArray<RemoteSubagent>;
  readonly graph: ThreadRelationshipGraph;
  readonly records: ReadonlyMap<ThreadId, SubagentRecord>;
  readonly workflows: ReadonlyMap<string, SubagentWorkflowGroup>;
  readonly titles: Readonly<Record<string, string>>;
  readonly isHidden: (threadId: ThreadId) => boolean;
  readonly providers: ReadonlyArray<ServerProvider> | undefined;
  readonly providersByEnvironment: ReadonlyMap<EnvironmentId, ReadonlyArray<ServerProvider>>;
  readonly projects: ReadonlyArray<EnvironmentProject>;
  readonly canOperateWorkflow: boolean;
  /** Title of a linked-environment task that has none. */
  readonly fallbackTitle: string;
}): SubagentTree {
  const { graph } = input;
  const childEdges = new Map<ThreadId, ThreadRelationshipEdge[]>();
  for (const edge of graph.edges) {
    if (edge.kind !== "subagent") continue;
    const edges = childEdges.get(edge.sourceThreadId);
    if (edges) edges.push(edge);
    else childEdges.set(edge.sourceThreadId, [edge]);
  }
  const visited = new Set<ThreadId>([input.threadId, ...input.rows.map((row) => row.threadId)]);
  let nested = false;

  const providerOf = (instanceId: ProviderInstanceId | undefined) =>
    input.providers?.find((entry) => entry.instanceId === instanceId);
  const projectOf = (thread: OrchestrationV2ThreadShell | null) =>
    input.projects.find((project) => project.id === thread?.projectId);
  const shellOf = (threadId: ThreadId) => graph.nodes.get(threadId)?.thread ?? null;

  const lineageChildren = (
    parentId: ThreadId,
    skip: ReadonlySet<string>,
  ): ReadonlyArray<SubagentNode> => {
    const rows = (childEdges.get(parentId) ?? []).flatMap((edge) =>
      visited.has(edge.targetThreadId) ||
      skip.has(edge.targetThreadId) ||
      input.isHidden(edge.targetThreadId)
        ? []
        : [{ threadId: edge.targetThreadId, fromThreadId: parentId, depth: 1, edge }],
    );
    for (const row of rows) visited.add(row.threadId);
    if (rows.length > 0) nested = true;
    return orderWebThreadLineageRows({
      graph,
      rows,
      currentThreadId: parentId,
      mergeTargetThreadId: null,
    }).map(shellNode);
  };

  function shellNode({ threadId, edge }: ThreadRelationshipWalkRow): SubagentNode {
    const thread = shellOf(threadId);
    const provider = providerOf(thread?.providerInstanceId);
    return summarize({
      key: threadId,
      title: formatSubagentDisplayTitle(thread?.title ?? threadId),
      status: edge.status,
      request: childRequest(thread),
      detail: isFailedAgentStatus(edge.status) ? (thread?.lastError ?? null) : null,
      timing: thread === null ? null : shellTiming(thread),
      archived: thread?.archivedAt != null,
      threadId,
      remote: null,
      card: null,
      thread,
      provider,
      driver: provider?.driver,
      project: projectOf(thread),
      stop: null,
      workflow: null,
      phases: [],
      children: lineageChildren(threadId, NOTHING),
    });
  }

  function memberNode(
    member: RuntimeSubagent,
    coordinator: Pick<SubagentNode, "provider" | "driver"> & {
      readonly providerInstanceId: ProviderInstanceId;
    },
  ): SubagentNode {
    const threadId = member.childThreadId as ThreadId | null;
    if (threadId !== null) visited.add(threadId);
    const thread = threadId === null ? null : shellOf(threadId);
    const result = member.result ?? member.error;
    return summarize({
      key: member.id,
      title: member.title,
      status: member.status,
      request: null,
      detail: subagentDetailPreview({ status: member.status, result, progress: member.progress }),
      timing: member,
      archived: thread?.archivedAt != null,
      threadId,
      remote: null,
      card: {
        model: member.model,
        providerInstanceId: coordinator.providerInstanceId,
        origin: "provider_native",
        modelSelection: workflowMemberModelSelection(member, coordinator.providerInstanceId),
        status: member.status,
        result,
        progress: member.progress,
      },
      thread,
      provider: coordinator.provider,
      driver: coordinator.driver,
      project: projectOf(thread),
      stop: null,
      workflow: null,
      phases: [],
      children: threadId === null ? [] : lineageChildren(threadId, NOTHING),
    });
  }

  function workflowParts(
    workflow: SubagentWorkflowGroup,
    coordinator: Parameters<typeof memberNode>[1],
  ) {
    const members = [
      ...workflow.phases.flatMap((phase) => phase.members),
      ...workflow.unphasedMembers,
    ];
    return {
      phases: workflow.phases
        .filter((phase) => phase.members.length > 0)
        .map((phase) => ({
          key: `${workflow.workflow.id}:phase:${phase.index}`,
          phase,
          members: phase.members.map((member) => memberNode(member, coordinator)),
        })),
      unphased: workflow.unphasedMembers.map((member) => memberNode(member, coordinator)),
      memberThreadIds: new Set(
        members.flatMap((member) => (member.childThreadId === null ? [] : [member.childThreadId])),
      ),
    };
  }

  function agentNode({ threadId, edge }: ThreadRelationshipWalkRow): SubagentNode {
    const thread = shellOf(threadId);
    const record = input.records.get(threadId);
    const workflow = record === undefined ? undefined : input.workflows.get(record.id);
    const agent = workflow ? record : currentSubagent(record, thread);
    const provider = providerOf(agent?.providerInstanceId ?? thread?.providerInstanceId);
    const driver = agent?.driver ?? provider?.driver;
    const parts =
      workflow === undefined || record === undefined
        ? null
        : workflowParts(workflow, {
            provider,
            driver,
            providerInstanceId: record.providerInstanceId,
          });
    const stop: SubagentStop | null =
      workflow !== undefined && record !== undefined
        ? input.canOperateWorkflow &&
          workflow.workflow.status === "running" &&
          record.origin === "provider_native" &&
          driver === "claudeAgent"
          ? { kind: "workflow", subagentId: record.id }
          : null
        : canStopSubagent(agent)
          ? { kind: "subagent", threadId, agent }
          : null;
    return summarize({
      key: threadId,
      title: formatSubagentDisplayTitle(
        workflow?.workflow.workflowName ??
          // Fresher than an archived snapshot's copy.
          (Object.hasOwn(input.titles, threadId) ? input.titles[threadId] : undefined) ??
          thread?.title ??
          agent?.title ??
          threadId,
      ),
      status: edge.status,
      request: childRequest(thread),
      detail:
        workflow !== undefined
          ? null
          : agent !== undefined
            ? subagentDetailPreview(agent)
            : isFailedAgentStatus(edge.status)
              ? (thread?.lastError ?? null)
              : null,
      timing: agent ?? (thread === null ? null : shellTiming(thread)),
      archived: thread?.archivedAt != null,
      threadId,
      remote: null,
      card:
        agent === undefined
          ? null
          : {
              model: agent.model,
              providerInstanceId: agent.providerInstanceId,
              origin: agent.origin,
              modelSelection: agent.modelSelection,
              status: agent.status,
              result: agent.result,
              progress: agent.progress,
            },
      thread,
      provider,
      driver,
      project: projectOf(thread),
      stop,
      workflow: workflow ?? null,
      phases: parts?.phases ?? [],
      children: [
        ...(parts?.unphased ?? []),
        ...lineageChildren(threadId, parts?.memberThreadIds ?? NOTHING),
      ],
    });
  }

  function remoteNode(remote: RemoteSubagent): SubagentNode {
    const provider = input.providersByEnvironment
      .get(remote.remoteChild.environmentId)
      ?.find((entry) => entry.instanceId === remote.providerInstanceId);
    return summarize({
      key: remote.id,
      title: formatSubagentDisplayTitle(remote.title ?? input.fallbackTitle),
      status: remote.status,
      request: null,
      detail: null,
      timing: {
        status: remote.status,
        startedAt: remote.startedAt ? DateTime.formatIso(remote.startedAt) : null,
        completedAt: remote.completedAt ? DateTime.formatIso(remote.completedAt) : null,
      },
      archived: false,
      threadId: null,
      remote,
      card: null,
      thread: null,
      provider,
      // The task's own driver here is only a "remote" label.
      driver: provider?.driver,
      project: undefined,
      stop: null,
      workflow: null,
      phases: [],
      children: [],
    });
  }

  const agents = [...input.rows.map(agentNode), ...input.remotes.map(remoteNode)];
  const isActive = (node: SubagentNode) =>
    !isFinished(node.status) || node.request !== null || node.workingBelow;
  const previous = agents.filter((node) => !isActive(node));
  return {
    active: agents.filter(isActive),
    previous,
    previousFailedCount: previous.filter((node) => isFailedAgentStatus(node.status)).length,
    runningCount: countRunning(agents),
    nested,
  };
}
