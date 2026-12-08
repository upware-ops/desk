import type { PullRequestListEntry, PullRequestSummary, ScopedThreadRef } from "@desk/contracts";
import {
  ArrowLeftIcon,
  ChevronRightIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  PanelRightIcon,
  TagIcon,
  UserPlusIcon,
  UsersIcon,
} from "lucide-react";
import { msg, T, useGT, useMessages, Var } from "gt-react";
import type { ReactNode } from "react";
import {
  sourceControlClients,
  type ChangeRequestTerminology,
} from "@desk/client-runtime/source-control-clients";

import { useOpenLink } from "~/browser/useOpenLink";
import { RelativeTime } from "~/components/RelativeTime";

import { Button, InlineButton } from "../ui/button";
import { IconButton } from "../ui/icon-button-clean";
import { MiddleTruncate } from "../ui/middle-truncate";
import { Skeleton } from "../ui/skeleton-clean";
import { PullRequestCopyableCode } from "./PullRequestCopyableCode";
import {
  PullRequestChecksStatusLine,
  PullRequestDetailHeaderBody,
  PullRequestDetailTabBar,
  PullRequestDetailTitleRow,
} from "./PullRequestDetailLayout";
import {
  PullRequestActorLabel,
  PullRequestDiffStat,
  PullRequestLabelChip,
  pullRequestChecksStatePresentation,
  resolvePullRequestState,
} from "./pullRequestPresentation";
import { resolveFilterOptions } from "./pullRequestListOptions";

import { changeRequestTermKind } from "./changeRequestTerm";

const TITLE_WIDTHS = ["60%", "40%", "50%", "66.6667%", "40%", "60%", "50%"];
const META_WIDTHS = ["40%", "33.3333%", "40%", "25%", "33.3333%", "40%", "33.3333%"];
const DEFAULT_DETAIL_TABS = [
  { value: "summary", label: msg("Summary", { $context: "pull request tab" }) },
  { value: "timeline", label: msg("Timeline", { $context: "pull request tab" }) },
  { value: "code", label: msg("Code", { $context: "pull request tab" }) },
] as const;

export function PullRequestListGhost({ rows = 7, caption }: { rows?: number; caption?: string }) {
  const gt = useGT();
  return (
    <div role="status" aria-label={caption ?? gt("Loading pull requests")} className="space-y-0.5">
      {/* Outside the pulse so the explanation stays readable. */}
      {caption ? (
        <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">{caption}</p>
      ) : null}
      <div className="space-y-0.5">
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-3 py-2.5"
          >
            <Skeleton width={16} height={16} radius="50%" />
            <div className="min-w-0 space-y-1.5">
              <Skeleton height={16} width={TITLE_WIDTHS[index % TITLE_WIDTHS.length] ?? "100%"} />
              <Skeleton height={14} width={META_WIDTHS[index % META_WIDTHS.length] ?? "100%"} />
            </div>
            <div className="flex flex-col items-end gap-1.5">
              <Skeleton width={48} />
              <Skeleton width={64} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PullRequestDetailGhost({
  seed: entry,
  summary,
  actions,
  checkoutCommand,
  tabs: requestedTabs,
  activeTab,
  number,
  onBack,
  onClose,
  onCheckoutError,
  threadRef = null,
}: {
  seed?: PullRequestListEntry | null;
  summary?: PullRequestSummary | null;
  actions?: ReactNode;
  checkoutCommand?: string | null;
  tabs?: ReadonlyArray<{ value: string; label: string }>;
  activeTab?: string;
  number?: number;
  onBack?: (() => void) | undefined;
  onClose?: (() => void) | undefined;
  onCheckoutError?: ((error: Error) => void) | undefined;
  threadRef?: ScopedThreadRef | null | undefined;
}) {
  const gt = useGT();
  const resolve = useMessages();
  const openLink = useOpenLink(threadRef);
  const tabs = requestedTabs ?? resolveFilterOptions(DEFAULT_DETAIL_TABS, resolve);
  const seed = summary
    ? {
        ...entry,
        ...summary,
        isDraft: summary.isDraft ?? entry?.isDraft,
      }
    : entry;
  const terminology = sourceControlClients.get(seed?.provider).changeRequest;
  const statePresentation = seed
    ? resolvePullRequestState(
        {
          state: seed.state,
          isDraft: seed.isDraft ?? false,
        },
        resolve,
      )
    : null;
  // Passing list rollups can omit workflows awaiting approval; wait for detail.
  const checksPresentation =
    seed?.checksState === "failing" || seed?.checksState === "pending"
      ? pullRequestChecksStatePresentation(seed.checksState, resolve)
      : null;
  const checkout = checkoutCommand ?? null;
  const changedFiles = summary?.changedFiles ?? null;
  const selectedTab =
    tabs.find((item) => item.value === activeTab)?.value ?? tabs[0]?.value ?? "summary";

  return (
    <div
      role="status"
      aria-label={gt(
        "Loading {term, select, mr {merge request} cr {change request} other {pull request}}",
        { term: changeRequestTermKind(terminology) },
      )}
      className="flex h-full min-h-0 flex-col overflow-hidden bg-background grain-md"
    >
      <div className="@container/pr-header grid min-w-0 shrink-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 border-b border-border/60">
        <div className="pl-4 grid h-7 min-w-0 items-center overflow-hidden">
          <div className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground sm:text-xs">
            {onBack ? (
              <span className="-ml-1.5 flex">
                <IconButton
                  size="sm"
                  onClick={onBack}
                  label={gt("Back to this thread's pull requests")}
                  icon={<ArrowLeftIcon />}
                />
              </span>
            ) : null}
            {seed ? (
              <>
                <span className="min-w-0 truncate font-medium">{seed.repository}</span>
                <InlineButton
                  onClick={(event) => void openLink(seed.url, { event }).catch(console.error)}
                  onAuxClick={(event) => {
                    if (event.button === 1) void openLink(seed.url, { event }).catch(console.error);
                  }}
                  aria-label={gt(
                    "Open {term, select, mr {merge request} cr {change request} other {pull request}} #{number} on host",
                    {
                      term: changeRequestTermKind(terminology),
                      number: seed.number,
                    },
                  )}
                >
                  <span className={statePresentation?.toneClassName}>#{seed.number}</span>
                  <ExternalLinkIcon aria-hidden className="size-2.5" />
                </InlineButton>
              </>
            ) : (
              <>
                <Skeleton width={96} />
                <span className="shrink-0 text-xs text-muted-foreground">#{number ?? "…"}</span>
              </>
            )}
          </div>
        </div>
        <div className="mr-4 flex h-7 shrink-0 items-center justify-end gap-1">
          {actions ?? <Skeleton width={64} height={24} />}
          <Button
            size="icon-xs"
            variant="ghost"
            disabled
            aria-label={gt(
              "{term, select, mr {Merge request} cr {Change request} other {Pull request}} actions loading",
              {
                term: changeRequestTermKind(terminology),
              },
            )}
          >
            <EllipsisIcon aria-hidden className="size-4" />
          </Button>
          {onClose ? (
            <IconButton
              size="sm"
              label={gt(
                "Collapse {term, select, mr {merge request} cr {change request} other {pull request}} panel",
                { term: changeRequestTermKind(terminology) },
              )}
              icon={<PanelRightIcon />}
              onClick={onClose}
            />
          ) : null}
        </div>

        <div className="col-span-2 grid grid-rows-[1fr]">
          <div className="min-h-0 overflow-hidden">
            <PullRequestDetailHeaderBody
              title={
                <PullRequestDetailTitleRow>
                  {seed ? (
                    <h1 className="truncate text-base font-semibold leading-snug">{seed.title}</h1>
                  ) : (
                    <Skeleton width="min(80%, 28rem)" height={20} />
                  )}
                </PullRequestDetailTitleRow>
              }
              author={
                seed ? (
                  <PullRequestActorLabel actor={seed.author ?? null} tooltip={false} />
                ) : (
                  <span className="flex items-center gap-1.5">
                    <Skeleton width={16} height={16} radius="50%" />
                    <Skeleton width={56} height={12} />
                  </span>
                )
              }
              updated={
                seed ? (
                  <span>
                    <T context="followed by a relative time such as 5m ago or just now">
                      updated{" "}
                      <Var>
                        <RelativeTime timestamp={seed.updatedAt} />
                      </Var>
                    </T>
                  </span>
                ) : (
                  <Skeleton width={64} height={12} />
                )
              }
              checkout={
                checkout ? (
                  <PullRequestCopyableCode
                    key={checkout}
                    value={checkout}
                    target={{
                      target: `${terminology.singular} checkout command`,
                      unavailableMessage: msg(
                        "Clipboard API is unavailable while copying {term, select, mr {merge request} cr {change request} other {pull request}} checkout command.",
                        { term: changeRequestTermKind(terminology) },
                      ),
                      failureMessage: msg(
                        "Failed to copy {term, select, mr {merge request} cr {change request} other {pull request}} checkout command to the clipboard.",
                        { term: changeRequestTermKind(terminology) },
                      ),
                    }}
                    copyLabel={gt("Copy checkout command")}
                    copiedLabel={gt("Checkout command copied")}
                    className="ml-auto font-mono"
                    tooltipSide="bottom"
                    {...(onCheckoutError ? { onError: onCheckoutError } : {})}
                  />
                ) : null
              }
              base={
                <span className="inline-flex min-w-0 max-w-[40%] shrink-0 items-center gap-1">
                  {seed ? (
                    <code className="flex min-w-0">
                      <MiddleTruncate value={seed.baseBranch} />
                    </code>
                  ) : (
                    <Skeleton width={48} height={12} />
                  )}
                </span>
              }
              head={
                seed ? (
                  <PullRequestCopyableCode
                    key={seed.headBranch}
                    value={seed.headBranch}
                    target={{
                      target: "branch name",
                      unavailableMessage: msg(
                        "Clipboard API is unavailable while copying branch name.",
                      ),
                      failureMessage: msg("Failed to copy branch name to the clipboard."),
                    }}
                    copyLabel={gt(
                      "Copy {term, select, mr {merge request} cr {change request} other {pull request}} branch",
                      { term: changeRequestTermKind(terminology) },
                    )}
                    copiedLabel={gt("Branch name copied")}
                    className="min-w-0 font-mono"
                  />
                ) : (
                  <Skeleton width={128} height={12} />
                )
              }
              files={
                changedFiles === null ? (
                  <Skeleton width={40} height={12} />
                ) : (
                  gt("{count, plural, one {{formatted} file} other {{formatted} files}}", {
                    count: changedFiles,
                    formatted: changedFiles.toLocaleString(),
                  })
                )
              }
              diffStat={
                seed ? (
                  <PullRequestDiffStat
                    additions={seed.additions ?? 0}
                    deletions={seed.deletions ?? 0}
                    className="shrink-0 font-mono text-xs"
                  />
                ) : (
                  <Skeleton width={80} height={12} />
                )
              }
            />
          </div>
        </div>

        <PullRequestDetailTabBar tabs={tabs} value={selectedTab} inert>
          {checksPresentation ? (
            <PullRequestChecksStatusLine
              className={checksPresentation.toneClassName}
              icon={<checksPresentation.Icon aria-hidden className="size-3.5" />}
              label={checksPresentation.label}
            />
          ) : (
            <PullRequestChecksStatusLine
              icon={<Skeleton width={14} height={14} radius="50%" className="my-px" />}
              label={<Skeleton width={112} />}
            />
          )}
        </PullRequestDetailTabBar>
      </div>

      <div
        tabIndex={-1}
        data-workspace-focus-default
        className="min-h-0 flex-1 overflow-hidden outline-none"
      >
        <section className="px-4 pt-2.5 pb-1">
          <div className="space-y-2">
            <div className="grid min-h-7 min-w-0 grid-cols-[6rem_minmax(0,1fr)] items-center gap-2 text-xs sm:min-h-6">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <UsersIcon aria-hidden className="size-3.5" />
                <T>Reviewers</T>
              </span>
              <span className="flex min-w-0 items-center gap-1.5 text-foreground">
                <Skeleton width={40} height={12} />
                <Button
                  size="icon-xs"
                  variant="ghost"
                  disabled
                  aria-label={gt("Reviewers loading")}
                >
                  <UserPlusIcon aria-hidden className="size-3.5" />
                </Button>
              </span>
            </div>
            <div className="grid min-h-7 min-w-0 grid-cols-[6rem_minmax(0,1fr)] items-center gap-2 text-xs sm:min-h-6">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <TagIcon aria-hidden className="size-3.5" />
                <T>Labels</T>
              </span>
              <span className="flex min-w-0 flex-wrap items-center gap-1 text-foreground">
                {entry?.labels ? (
                  entry.labels.length > 0 ? (
                    entry.labels.map((label) => (
                      <PullRequestLabelChip
                        key={label.name}
                        label={label}
                        size="default"
                        className="max-w-48"
                      />
                    ))
                  ) : (
                    <span className="text-muted-foreground">
                      <T context="no labels">None</T>
                    </span>
                  )
                ) : (
                  <>
                    <Skeleton width={96} height={18} />
                    <Skeleton width={80} height={18} />
                  </>
                )}
                <Button size="icon-xs" variant="ghost" disabled aria-label={gt("Labels loading")}>
                  <TagIcon aria-hidden className="size-3.5" />
                </Button>
              </span>
            </div>
          </div>
        </section>

        <section>
          <div className="sticky top-0 z-10 flex w-full items-center bg-background grain-md pr-4">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 px-4 py-3 text-left text-xs font-medium text-muted-foreground">
              <span>
                <T>Description</T>
              </span>
              <ChevronRightIcon
                aria-hidden
                className="size-3.5 rotate-90 text-muted-foreground/60"
              />
            </div>
          </div>
          <div className="space-y-3 px-4 pb-4">
            <Skeleton width={160} height={20} />
            <div className="space-y-2">
              <Skeleton width="100%" height={16} />
              <Skeleton width="91.6667%" height={16} />
              <Skeleton width="80%" height={16} />
              <Skeleton width="66.6667%" height={16} />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export function PullRequestPeopleGhost({ rows = 4 }: { rows?: number }) {
  const gt = useGT();
  return (
    <div role="status" aria-label={gt("Loading people")} className="space-y-1 p-1">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex h-7 items-center gap-2 rounded-md px-2">
          <Skeleton width={16} height={16} radius="50%" />
          <Skeleton width={META_WIDTHS[index % META_WIDTHS.length] ?? "100%"} />
        </div>
      ))}
    </div>
  );
}

export function PullRequestTimelineGhost({ rows = 6 }: { rows?: number }) {
  const gt = useGT();
  return (
    <div role="status" aria-label={gt("Loading timeline")} className="px-4 py-5">
      <div className="relative ml-2 border-l border-border/70 pl-5">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="relative pb-5">
            <span className="absolute -left-[1.55rem] top-1">
              <Skeleton width={8} height={8} radius="50%" />
            </span>
            <Skeleton height={14} width={TITLE_WIDTHS[index % TITLE_WIDTHS.length] ?? "100%"} />
            <Skeleton width={64} className="mt-1.5" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PullRequestConversationGhost({
  rows = 3,
  terminology,
}: {
  rows?: number;
  terminology: ChangeRequestTerminology;
}) {
  const gt = useGT();
  return (
    <div
      role="status"
      aria-label={gt(
        "Loading {term, select, mr {merge request} cr {change request} other {pull request}} conversation",
        { term: changeRequestTermKind(terminology) },
      )}
      className="space-y-4 py-2"
    >
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-start gap-2">
          <Skeleton width={20} height={20} radius="50%" className="shrink-0" />
          <div className="flex-1 space-y-1.5">
            <Skeleton width={META_WIDTHS[index % META_WIDTHS.length] ?? "100%"} />
            <Skeleton width="100%" />
            <Skeleton width="75%" />
          </div>
        </div>
      ))}
    </div>
  );
}
