import {
  FULL_ACCESS_OVERRIDE_QUESTION,
  fullAccessOverrideExplanation,
  PUSH_HOOKS_APPROVAL_LABEL,
  PUSH_HOOKS_APPROVAL_QUESTION,
} from "@desk/client-runtime/state/thread-requests";
import { msg, T, useMessages } from "gt-react";
import { ShieldIcon } from "lucide-react";
import { memo, use } from "react";
import { type PendingApproval } from "../../session-logic";
import { Badge } from "../ui/badge-clean";
import { InlineButton } from "../ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "../ui/card-clean";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { ApprovalText } from "./ApprovalText";
import { ComposerPendingApprovalActions } from "./ComposerPendingApprovalActions";
import { PushHooksApprovalDetails } from "./PushHooksApprovalDetails";
import { ToolActivityIconView, type WorkEntryIconName } from "./TimelineToolActivityIcon";
import { TimelineRowCtx } from "./timelineRowContext";

const APPROVAL_PRESENTATION = {
  command: {
    icon: "terminal",
    label: msg("Command approval"),
    detailLabel: msg("Command", { $context: "noun, shell command awaiting approval" }),
  },
  "file-change": {
    icon: "square-pen",
    label: msg("File change approval"),
    detailLabel: msg("File change"),
  },
  "file-read": { icon: "eye", label: msg("File read approval"), detailLabel: msg("File to read") },
  permission: {
    icon: "wrench",
    label: msg("App permission approval"),
    detailLabel: msg("Permission request"),
  },
  "mcp-elicitation": {
    icon: "hammer",
    label: msg("App access approval"),
    detailLabel: msg("App access request"),
  },
} satisfies Record<
  PendingApproval["requestKind"],
  { icon: WorkEntryIconName; label: string; detailLabel: string }
>;

export const TimelinePendingApprovalRow = memo(function TimelinePendingApprovalRow({
  approval,
}: {
  approval: PendingApproval;
}) {
  const { respondingRequestIds, canOperateThread, onRespondToApproval } = use(TimelineRowCtx);
  const m = useMessages();
  const presentation = APPROVAL_PRESENTATION[approval.requestKind];
  // Desk's own question reads as the app asking: a plain sentence, then what it names.
  const { pushHooks } = approval;
  const label = pushHooks ? PUSH_HOOKS_APPROVAL_LABEL : presentation.label;
  const canRespond = approval.responseCapability === "live";
  const actions = canRespond && onRespondToApproval !== undefined;
  return (
    <Card role="group" aria-label={m(label)} data-v2-item-type="approval_request">
      <CardHeader
        titleAs="p"
        icon={
          <ToolActivityIconView
            icon={undefined}
            fallbackName={pushHooks ? "terminal" : presentation.icon}
            className="block size-4 shrink-0 stroke-2"
            muted
          />
        }
        title={m(label)}
        action={
          canRespond ? (
            <Badge tone="warning" icon={<ShieldIcon aria-hidden />}>
              <T>Waiting for approval</T>
            </Badge>
          ) : null
        }
      />
      <CardContent>
        <div className="flex min-w-0 flex-col gap-1 text-xs">
          {pushHooks ? (
            <span className="block min-w-0 text-foreground select-text! wrap-anywhere">
              {m(PUSH_HOOKS_APPROVAL_QUESTION)}
            </span>
          ) : (
            <ApprovalText
              text={approval.detail || m(presentation.label)}
              label={m(presentation.detailLabel)}
            />
          )}
          {pushHooks ? <PushHooksApprovalDetails pushHooks={pushHooks} /> : null}
          {approval.appName ? (
            <span className="text-muted-foreground wrap-anywhere">{approval.appName}</span>
          ) : null}
          {approval.reason ? (
            <span className="text-muted-foreground select-text wrap-anywhere">
              {approval.reason}
            </span>
          ) : null}
        </div>
      </CardContent>
      {actions || !canRespond || approval.fullAccessOverride ? (
        <CardFooter>
          {actions ? (
            <ComposerPendingApprovalActions
              presentation="inline"
              requestId={approval.requestId}
              disabled={!canOperateThread}
              isResponding={respondingRequestIds.includes(approval.requestId)}
              canRespond={canRespond}
              options={approval.options}
              onRespondToApproval={onRespondToApproval}
            />
          ) : null}
          {canRespond ? null : (
            <span className="text-warning">
              <T>Provider process is gone. Interrupt or restart the run to respond.</T>
            </span>
          )}
          {approval.fullAccessOverride ? (
            <Popover>
              <PopoverTrigger openOnHover render={<InlineButton tone="muted" />}>
                {m(FULL_ACCESS_OVERRIDE_QUESTION)}
              </PopoverTrigger>
              <PopoverPopup
                aria-label={m(FULL_ACCESS_OVERRIDE_QUESTION)}
                tooltipStyle
                side="top"
                className="max-w-[min(22rem,calc(100vw-2rem))] whitespace-normal"
              >
                {fullAccessOverrideExplanation(approval.fullAccessOverride, m)}
              </PopoverPopup>
            </Popover>
          ) : null}
        </CardFooter>
      ) : null}
    </Card>
  );
});
