import type {
  OrchestrationV2RuntimeRequest,
  ProviderApprovalDecision,
  ProviderApprovalOption,
  ProviderRequestKind,
} from "@desk/contracts";
import { THREAD_STATUS_TEXT } from "@desk/client-runtime/state/thread-activity-announcement";
import {
  approvalTextParts,
  FULL_ACCESS_OVERRIDE_QUESTION,
  fullAccessOverrideExplanation,
  PUSH_HOOKS_APPROVAL_LABEL,
  PUSH_HOOKS_APPROVAL_QUESTION,
  type ThreadPendingApproval,
} from "@desk/client-runtime/state/thread-requests";
import { msg, T, useGT, useMessages, Var } from "gt-react";
import {
  EllipsisIcon,
  EyeIcon,
  HammerIcon,
  type LucideIcon,
  ShieldIcon,
  SquarePenIcon,
  TerminalIcon,
  TriangleAlertIcon,
  WrenchIcon,
} from "lucide-react";
import type { ComponentProps } from "react";

import type { MessageResolver } from "~/i18n/messages";
import { Badge } from "../ui/badge-clean";
import { InlineButton } from "../ui/button";
import { Button } from "../ui/button-clean";
import { Card, CardContent, CardFooter, CardHeader } from "../ui/card-clean";
import { IconButton } from "../ui/icon-button-clean";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Spinner } from "../ui/spinner-clean";
import { Tooltip } from "../ui/tooltip-clean";
import { ApprovalText } from "./ApprovalText";
import { composerFloatingLayerProps } from "./composerEventScope";
import { PushHooksApprovalDetails } from "./PushHooksApprovalDetails";

const APPROVAL_KINDS = {
  command: {
    Icon: TerminalIcon,
    label: msg("Command approval"),
    detailLabel: msg("Command", { $context: "noun, shell command awaiting approval" }),
  },
  "file-change": {
    Icon: SquarePenIcon,
    label: msg("File change approval"),
    detailLabel: msg("File change"),
  },
  "file-read": {
    Icon: EyeIcon,
    label: msg("File read approval"),
    detailLabel: msg("File to read"),
  },
  permission: {
    Icon: WrenchIcon,
    label: msg("App permission approval"),
    detailLabel: msg("Permission request"),
  },
  "mcp-elicitation": {
    Icon: HammerIcon,
    label: msg("App access approval"),
    detailLabel: msg("App access request"),
  },
} satisfies Record<ProviderRequestKind, { Icon: LucideIcon; label: string; detailLabel: string }>;

const DEFAULT_APPROVAL_OPTIONS: ReadonlyArray<ProviderApprovalOption> = [
  {
    decision: "cancel",
    label: msg("Cancel", { $context: "verb, response to an approval request" }),
  },
  {
    decision: "decline",
    label: msg("Decline", { $context: "verb, response to an approval request" }),
  },
  { decision: "acceptForSession", label: msg("Always allow this session") },
  {
    decision: "accept",
    label: msg("Approve", { $context: "verb, response to an approval request" }),
  },
];

const NOT_ANSWERED = msg("Not answered");

export function approvalAnswer(
  request: Pick<OrchestrationV2RuntimeRequest, "status" | "decision">,
  options: ReadonlyArray<ProviderApprovalOption> | undefined,
  resolve: MessageResolver,
) {
  if (request.status === "cancelled" || request.status === "expired") {
    return { label: resolve(NOT_ANSWERED), answered: false };
  }
  if (request.status !== "resolved") return null;
  const option = (options ?? DEFAULT_APPROVAL_OPTIONS).find(
    (candidate) => candidate.decision === request.decision,
  );
  if (option === undefined) return null;
  return { label: options === undefined ? resolve(option.label) : option.label, answered: true };
}

export function ApprovalSummary({ approval }: { approval: ThreadPendingApproval }) {
  const m = useMessages();
  if (approval.pushHooks) return m(PUSH_HOOKS_APPROVAL_QUESTION);
  const line = approval.detail?.split(/\r?\n/u, 1)[0]?.trim();
  if (!line) return m(APPROVAL_KINDS[approval.requestKind].label);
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

type ApprovalCardProps = Omit<
  ComponentProps<typeof Card>,
  "children" | "title" | "as" | "role" | "interactive" | "selected"
> & {
  approval: ThreadPendingApproval;
  requester?: string | undefined;
  responding: boolean;
  canAnswer: boolean;
  onDecide?: ((decision: ProviderApprovalDecision) => Promise<unknown>) | undefined;
  error?: string | null | undefined;
};

export function ApprovalCard({
  approval,
  requester,
  responding,
  canAnswer,
  onDecide,
  error = null,
  ...props
}: ApprovalCardProps) {
  const gt = useGT();
  const m = useMessages();

  const kind = APPROVAL_KINDS[approval.requestKind];
  const { pushHooks } = approval;
  const Icon = pushHooks ? TerminalIcon : kind.Icon;
  const heading = m(pushHooks ? PUSH_HOOKS_APPROVAL_QUESTION : kind.label);
  const live = approval.responseCapability === "live";

  // Provider options carry server-authored labels; only the built-in defaults are translated.
  const options = approval.options ?? DEFAULT_APPROVAL_OPTIONS;
  const optionLabel = (option: ProviderApprovalOption) =>
    approval.options === undefined ? m(option.label) : option.label;
  const primaryOptions = options.filter(
    (option) => option.decision === "decline" || option.decision === "accept",
  );
  const moreOptions = options.filter(
    (option) => option.decision !== "decline" && option.decision !== "accept",
  );
  const blocked = !canAnswer || responding;
  const decide = (decision: ProviderApprovalDecision) => {
    if (!blocked) void onDecide?.(decision);
  };

  const decisions =
    live && onDecide !== undefined ? (
      <div className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5">
        {moreOptions.length > 0 ? (
          <Menu>
            <MenuTrigger
              disabled={blocked}
              render={<IconButton icon={<EllipsisIcon />} label={gt("More approval options")} />}
            />
            <MenuPopup {...composerFloatingLayerProps} side="top" align="end" width="content">
              {moreOptions.map((option) => {
                const item = (
                  <MenuItem
                    key={option.decision}
                    disabled={blocked}
                    aria-description={option.warning}
                    onClick={() => decide(option.decision)}
                  >
                    {option.warning ? <TriangleAlertIcon className="size-3 text-warning" /> : null}
                    <span className="min-w-0 whitespace-normal wrap-break-word">
                      {optionLabel(option)}
                    </span>
                  </MenuItem>
                );
                return option.warning ? (
                  <SharedTooltipTrigger
                    key={option.decision}
                    render={item}
                    label={option.warning}
                  />
                ) : (
                  item
                );
              })}
            </MenuPopup>
          </Menu>
        ) : null}
        {primaryOptions.map((option) => {
          const button = (
            <Button
              key={option.decision}
              variant={option.decision === "accept" ? "primary" : "ghost"}
              disabled={blocked}
              aria-description={option.warning}
              icon={option.warning ? <TriangleAlertIcon /> : undefined}
              onClick={() => decide(option.decision)}
            >
              {optionLabel(option)}
            </Button>
          );
          return option.warning ? (
            <Tooltip key={option.decision} content={option.warning}>
              {button}
            </Tooltip>
          ) : (
            button
          );
        })}
      </div>
    ) : null;
  const note = !live ? (
    <p className="text-warning">
      {requester === undefined ? (
        <T>Provider process is gone. Interrupt or restart the run to respond.</T>
      ) : (
        <T>Provider process is gone. Interrupt or restart the child thread to respond.</T>
      )}
    </p>
  ) : decisions !== null && !canAnswer ? (
    <p>{gt("This connection cannot change threads.")}</p>
  ) : null;

  return (
    <Card
      {...props}
      as={requester === undefined ? "div" : "section"}
      role={requester === undefined ? "group" : undefined}
      aria-label={
        requester === undefined
          ? m(pushHooks ? PUSH_HOOKS_APPROVAL_LABEL : kind.label)
          : gt("Approval from {title}", { title: requester })
      }
      aria-busy={responding || undefined}
    >
      <CardHeader
        titleAs="p"
        icon={<Icon aria-hidden />}
        title={
          requester === undefined ? (
            heading
          ) : (
            <T>
              Approval needed from <Var>{requester}</Var>
            </T>
          )
        }
        description={requester === undefined ? undefined : heading}
        action={
          !live ? null : responding ? (
            <Badge tone="info" icon={<Spinner size={12} />}>
              {gt("Sending answer…")}
            </Badge>
          ) : (
            <Badge tone="warning" icon={<ShieldIcon aria-hidden />}>
              {m(THREAD_STATUS_TEXT.approval)}
            </Badge>
          )
        }
      />
      <CardContent>
        <div className="flex min-w-0 flex-col gap-2 text-xs">
          <div className="min-w-0 rounded-md bg-(--aui-subtle)/60 px-2.5 py-2">
            {pushHooks ? (
              <PushHooksApprovalDetails pushHooks={pushHooks} />
            ) : (
              <ApprovalText text={approval.detail || m(kind.label)} label={m(kind.detailLabel)} />
            )}
          </div>
          {approval.appName || approval.reason || approval.fullAccessOverride ? (
            <div className="flex min-w-0 flex-col items-start gap-0.5">
              {approval.appName ? (
                <span className="text-muted-foreground wrap-anywhere">{approval.appName}</span>
              ) : null}
              {approval.reason ? (
                <span className="text-muted-foreground select-text wrap-anywhere">
                  {approval.reason}
                </span>
              ) : null}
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
            </div>
          ) : null}
        </div>
      </CardContent>
      {note !== null || decisions !== null || error !== null ? (
        <CardFooter>
          {note}
          {decisions}
          {error !== null ? (
            <p role="alert" className="basis-full text-destructive">
              {error}
            </p>
          ) : null}
        </CardFooter>
      ) : null}
    </Card>
  );
}
