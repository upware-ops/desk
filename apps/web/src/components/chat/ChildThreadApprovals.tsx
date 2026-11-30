import { useAtomValue } from "@effect/atom-react";
import { AuthOrchestrationOperateScope, type ScopedThreadRef } from "@desk/contracts";
import type { ChildThreadApproval } from "@desk/client-runtime/state/thread-requests";
import {
  fullAccessOverrideExplanation,
  PUSH_HOOKS_APPROVAL_QUESTION,
} from "@desk/client-runtime/state/thread-requests";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@desk/client-runtime/state/runtime";
import { T, useGT, useMessages, Var } from "gt-react";
import { useState } from "react";
import { useEnvironmentScope } from "../../state/session";
import { childThreadApprovalsAtom, threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { Card, CardContent, CardFooter, CardHeader } from "../ui/card-clean";
import { ApprovalText } from "./ApprovalText";
import { ComposerPendingApprovalActions } from "./ComposerPendingApprovalActions";
import { PushHooksApprovalDetails } from "./PushHooksApprovalDetails";

function ChildApproval({ entry }: { entry: ChildThreadApproval }) {
  const canRespond = useEnvironmentScope(entry.thread.environmentId, AuthOrchestrationOperateScope);
  const respond = useAtomCommand(threadEnvironment.respondToApproval, { reportFailure: false });
  const gt = useGT();
  const messages = useMessages();
  const [responding, setResponding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { approval } = entry;
  return (
    <Card as="section" aria-label={gt("Approval from {title}", { title: entry.title })}>
      <CardHeader
        titleAs="p"
        title={
          <T>
            Approval needed from <Var>{entry.title}</Var>
          </T>
        }
      />
      <CardContent>
        <div className="flex min-w-0 flex-col gap-2 text-xs">
          {approval.pushHooks ? (
            <div>
              <p className="mb-1">{messages(PUSH_HOOKS_APPROVAL_QUESTION)}</p>
              <PushHooksApprovalDetails pushHooks={approval.pushHooks} />
            </div>
          ) : (
            <div>
              <ApprovalText text={approval.detail || approval.requestKind} />
            </div>
          )}
          {approval.appName ? <p className="text-muted-foreground">{approval.appName}</p> : null}
          {approval.responseCapability !== "live" ? (
            <p className="text-warning">
              <T>Provider process is gone. Interrupt or restart the child thread to respond.</T>
            </p>
          ) : null}
          {approval.reason ? <p className="text-muted-foreground">{approval.reason}</p> : null}
          {approval.fullAccessOverride ? (
            <p className="text-muted-foreground">
              {fullAccessOverrideExplanation(approval.fullAccessOverride, messages)}
            </p>
          ) : null}
        </div>
      </CardContent>
      <CardFooter>
        <ComposerPendingApprovalActions
          presentation="inline"
          requestId={approval.requestId}
          isResponding={responding}
          canRespond={approval.responseCapability === "live"}
          disabled={!canRespond}
          options={approval.options}
          onRespondToApproval={async (requestId, decision) => {
            if (!canRespond || responding) return;
            setResponding(true);
            setError(null);
            const result = await respond({
              environmentId: entry.thread.environmentId,
              input: { threadId: entry.thread.threadId, requestId, decision },
            });
            if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
              const failure = squashAtomCommandFailure(result);
              setError(
                failure instanceof Error
                  ? failure.message
                  : gt("Failed to submit approval decision."),
              );
            }
            setResponding(false);
            return result;
          }}
        />
        {error !== null ? (
          <p role="alert" className="basis-full text-destructive">
            {error}
          </p>
        ) : null}
      </CardFooter>
    </Card>
  );
}

export function ChildThreadApprovals({ threadRef }: { threadRef: ScopedThreadRef | null }) {
  const approvals = useAtomValue(childThreadApprovalsAtom(threadRef));
  if (approvals.length === 0) return null;
  return (
    <div className="mb-2 flex max-h-80 flex-col gap-2 overflow-auto">
      {approvals.map((entry) => (
        <ChildApproval
          key={JSON.stringify([
            entry.thread.environmentId,
            entry.thread.threadId,
            entry.approval.requestId,
          ])}
          entry={entry}
        />
      ))}
    </div>
  );
}
