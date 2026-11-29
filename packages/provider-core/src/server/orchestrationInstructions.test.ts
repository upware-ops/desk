import { assert, describe, it } from "@effect/vitest";

import {
  DESK_DEVICE_TOOL_INSTRUCTIONS,
  DESK_DEVICE_TOOL_INSTRUCTIONS_WITH_TOOL_SEARCH,
  DESK_ORCHESTRATION_INSTRUCTIONS,
  deskAcpPromptWithInstructions,
  deskOrchestrationPrompt,
  deskOrchestrationSystemPrompt,
} from "./orchestrationInstructions.ts";

describe("Desk device instructions", () => {
  it("route device work through device_open and give Claude the line that loads the tools", () => {
    for (const intent of ["`device_list`", "`device_open`", "`agent-device`", "ssh", "`hostId`"]) {
      assert.include(DESK_DEVICE_TOOL_INSTRUCTIONS, intent);
    }
    assert.notInclude(DESK_DEVICE_TOOL_INSTRUCTIONS, "ToolSearch");
    const loadLine =
      " Load them with ToolSearch `select:mcp__desk__device_list,mcp__desk__device_open,mcp__desk__device_screenshot,mcp__desk__device_close`.";
    assert.include(DESK_DEVICE_TOOL_INSTRUCTIONS_WITH_TOOL_SEARCH, loadLine);
    assert.equal(
      DESK_DEVICE_TOOL_INSTRUCTIONS_WITH_TOOL_SEARCH.replace(loadLine, ""),
      DESK_DEVICE_TOOL_INSTRUCTIONS,
    );
  });

  it("open the app before the returned command's snapshots, screenshots and input", () => {
    assert.include(
      DESK_DEVICE_TOOL_INSTRUCTIONS,
      "its snapshots, screenshots and input need `open <app>` first,",
    );
  });

  it("keep the failure rule from taking over or closing a session another thread holds", () => {
    // agent-device's DEVICE_IN_USE advice is to rerun with the owner's --session or close it first.
    assert.include(
      DESK_DEVICE_TOOL_INSTRUCTIONS,
      "follow its advice once, but never reuse or close another session unless the user explicitly asked; if it still fails,",
    );
  });

  it("reach OpenCode and Cursor only when the session holds device access", () => {
    assert.include(deskOrchestrationSystemPrompt(true, true), DESK_DEVICE_TOOL_INSTRUCTIONS);
    assert.notInclude(deskOrchestrationSystemPrompt(true, false), "## Desk devices");
    assert.isUndefined(deskOrchestrationSystemPrompt(false, true));

    const firstRun = (hasDeviceTools: boolean) =>
      deskOrchestrationPrompt({
        prompt: "Check the login screen.",
        hasDeskMcp: true,
        hasDeviceTools,
        orchestrationDelivered: false,
        deviceInstructionsDelivered: false,
      });
    assert.include(firstRun(true), DESK_DEVICE_TOOL_INSTRUCTIONS);
    assert.notInclude(firstRun(false), "## Desk devices");

    const laterRun = (deviceInstructionsDelivered: boolean) =>
      deskOrchestrationPrompt({
        prompt: "Check the login screen.",
        hasDeskMcp: true,
        hasDeviceTools: true,
        orchestrationDelivered: true,
        deviceInstructionsDelivered,
      });
    assert.include(laterRun(false), DESK_DEVICE_TOOL_INSTRUCTIONS);
    assert.notInclude(laterRun(false), DESK_ORCHESTRATION_INSTRUCTIONS.trim());
    assert.equal(laterRun(true), "Check the login screen.");

    // A provider's own guidance reaches a conversation that already had the rest.
    const providerRun = (providerInstructionsDelivered: boolean) =>
      deskOrchestrationPrompt({
        prompt: "Check the login screen.",
        hasDeskMcp: true,
        hasDeviceTools: false,
        orchestrationDelivered: true,
        deviceInstructionsDelivered: false,
        providerInstructions: "Mark awaited shells.",
        providerInstructionsDelivered,
      });
    assert.include(providerRun(false), "Mark awaited shells.");
    assert.notInclude(providerRun(false), DESK_ORCHESTRATION_INSTRUCTIONS.trim());
    assert.equal(providerRun(true), "Check the login screen.");
  });

  it("reach ACP agents again when device access changes mid-thread", () => {
    const state = { interactionMode: "default", hasDeskMcp: true, hasDeviceTools: false } as const;
    const withDevices = deskAcpPromptWithInstructions({
      prompt: "Check the login screen.",
      state: { ...state, hasDeviceTools: true },
      previousState: state,
    });
    assert.include(withDevices, DESK_DEVICE_TOOL_INSTRUCTIONS);
    assert.equal(
      deskAcpPromptWithInstructions({ prompt: "Again.", state, previousState: state }),
      "Again.",
    );
    assert.notInclude(deskAcpPromptWithInstructions({ prompt: "Hi.", state }), "## Desk devices");
  });
});
