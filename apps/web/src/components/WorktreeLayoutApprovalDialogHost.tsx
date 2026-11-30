import type { WorktreeLayoutCommandKind } from "@desk/contracts";
import { msg, T, useMessages, Var } from "gt-react";
import { useSyncExternalStore } from "react";

import {
  readWorktreeLayoutApprovalState,
  respondToWorktreeLayoutApproval,
  subscribeWorktreeLayoutApprovalHost,
} from "../worktreeLayoutApproval";
import { CodeBlock } from "./ui/code-block-clean";
import { AlertDialog } from "./ui/dialog-clean";

export const WORKTREE_LAYOUT_COMMAND_LABELS: Record<WorktreeLayoutCommandKind, string> = {
  create: msg("Runs when a worktree thread starts, and when its folder is restored"),
  remove: msg("Runs when a thread's worktree is removed"),
};

/** Asks before a project's own worktree commands run for the first time, or after they change. */
export function WorktreeLayoutApprovalDialogHost() {
  const m = useMessages();
  const { request, open } = useSyncExternalStore(
    subscribeWorktreeLayoutApprovalHost,
    readWorktreeLayoutApprovalState,
    readWorktreeLayoutApprovalState,
  );

  return (
    // New dialog for each request: a press begun on one request cannot answer the next.
    <AlertDialog
      key={request?.id}
      open={open}
      width="42rem"
      title={<T>Let this project run its worktree commands?</T>}
      description={
        <T>
          <Var>{request?.projectTitle ?? ""}</Var> sets up worktree threads with its own commands
          from <code>desk.json</code>. They run on this environment's machine with your permissions,
          outside any agent sandbox. You are asked again whenever their text changes.
        </T>
      }
      cancelLabel={<T>Cancel</T>}
      confirmLabel={<T>Approve and continue</T>}
      onCancel={() => {
        if (request !== null) respondToWorktreeLayoutApproval(request.id, false);
      }}
      onConfirm={() => {
        // The request whose commands this render shows, not whichever is pending by now.
        if (request !== null) respondToWorktreeLayoutApproval(request.id, true);
      }}
    >
      <div className="flex flex-col gap-3">
        {request?.commands.map((command) => (
          <div key={command.kind} className="flex min-w-0 flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {m(WORKTREE_LAYOUT_COMMAND_LABELS[command.kind])}
            </span>
            <CodeBlock
              code={command.command}
              language="bash"
              wrap
              maxHeight={192}
              copyable={false}
            />
          </div>
        ))}
      </div>
    </AlertDialog>
  );
}
