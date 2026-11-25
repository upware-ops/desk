import { describe, expect, it } from "vite-plus/test";

import {
  DESK_MCP_TOOL_NAMES,
  resolveDeskMcpSummaryAction,
  resolveDeskMcpToolDefinition,
  resolveDeskMcpToolPresentation,
} from "./deskMcpToolPresentation.ts";

describe("resolveDeskMcpToolPresentation", () => {
  it("recognizes every Desk tool across provider prefixes and completion suffixes", () => {
    for (const tool of DESK_MCP_TOOL_NAMES) {
      const presentation = resolveDeskMcpToolPresentation(tool);
      for (const prefix of [
        "mcp__desk__",
        "mcp__desk__",
        "mcp__desk__",
        "Desk.",
        "desk.",
        "desk-direct.",
        "mcp__desk_direct__",
        "desk/",
        "desk:",
        "mcp_desk_",
        "Desk ",
        "desk · ",
      ]) {
        expect(resolveDeskMcpToolPresentation(`${prefix}${tool} completed`), tool).toEqual(
          presentation,
        );
      }
      expect(resolveDeskMcpToolPresentation(`mcp__another-server__${tool}`), tool).toBeNull();
    }
  });

  it("matches OpenCode 2's per-thread server names, whose thread ids hold underscores", () => {
    expect(
      resolveDeskMcpToolPresentation("desk-mcp-thread_opencode2-adapter_delegate_task")
        ?.displayName,
    ).toBe("Delegate a child task");
    expect(
      resolveDeskMcpToolPresentation("desk-mcp-thread_opencode2-adapter_not_a_tool"),
    ).toBeNull();
  });
});

describe("resolveDeskMcpToolDefinition", () => {
  it("labels an action tool call as the action it ran", () => {
    expect(
      resolveDeskMcpToolDefinition("mcp__desk__preview_act", { action: "type" })?.labels,
    ).toEqual(resolveDeskMcpToolDefinition("preview_type")?.labels);
    expect(
      resolveDeskMcpToolDefinition("desk_thread_transfer", { action: "fork" })?.displayName,
    ).toBe(resolveDeskMcpToolDefinition("desk_thread_fork")?.displayName);
    expect(resolveDeskMcpToolDefinition("preview_act", { action: "unknown" })?.labels[2]).toBe(
      "Used",
    );
  });
});

describe("resolveDeskMcpSummaryAction", () => {
  it("summarizes an action tool by the action each call ran", () => {
    expect(resolveDeskMcpSummaryAction("mcp__desk__desk_queue", { action: "list" })).toBe(
      "queue-list",
    );
    expect(resolveDeskMcpSummaryAction("desk_queue", { action: "edit" })).toBe("queue-edit");
    expect(resolveDeskMcpSummaryAction("desk_thread_transfer", { action: "status" })).toBe(
      "thread-transfers",
    );
    expect(resolveDeskMcpSummaryAction("desk_thread_configure", {})).toBe("thread-configuration");
    expect(resolveDeskMcpSummaryAction("schedule_task", { scheduledTaskId: "task-1" })).toBe(
      "schedule-update",
    );
    expect(resolveDeskMcpSummaryAction("delegate_task", { task: "x" })).toBe("delegate");
  });
});
