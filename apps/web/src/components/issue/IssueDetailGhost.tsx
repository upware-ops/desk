import type { IssueListEntry } from "@desk/contracts";
import { T, useGT, useMessages, Var } from "gt-react";
import { ExternalLinkIcon } from "lucide-react";

import { formatRelativeTimeLabel } from "~/timestampFormat";

import { Button } from "../ui/button";
import { PullRequestDetailTitleRow } from "../pullRequest/PullRequestDetailLayout";
import { Skeleton } from "../ui/skeleton-clean";
import {
  PullRequestActorLabel,
  PullRequestLabelChip,
  PullRequestMetaLine,
} from "../pullRequest/pullRequestPresentation";
import { IssueStateGlyph, issueTrackerPresentation } from "./issuePresentation";

/** The issue panel while its detail loads, showing what the list row already knows. */
export function IssueDetailGhost({ seed }: { seed?: IssueListEntry | null }) {
  const gt = useGT();
  const messages = useMessages();
  const tracker = seed ? issueTrackerPresentation(seed.tracker) : null;
  return (
    <div
      role="status"
      aria-label={gt("Loading issue")}
      className="scrollbar-gutter-both flex h-full min-h-0 flex-col gap-4 overflow-hidden px-4 pt-3 pb-4"
    >
      {seed && tracker ? (
        <>
          <PullRequestDetailTitleRow className="gap-2">
            <IssueStateGlyph state={seed.state} />
            <span className="shrink-0 font-mono text-xs text-muted-foreground">
              {seed.displayKey}
            </span>
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              <tracker.Icon aria-hidden className="mr-1 inline size-3 align-[-2px]" />
              {seed.scope}
            </span>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={gt("Open on {provider}", { provider: tracker.providerName })}
              render={<a href={seed.url} target="_blank" rel="noopener noreferrer" />}
            >
              <ExternalLinkIcon aria-hidden className="size-3.5" />
            </Button>
          </PullRequestDetailTitleRow>
          {/* Leaves room for the edit button, so the title wraps the same once loaded. */}
          <h2 className="pr-7 text-base font-semibold leading-snug">{seed.title}</h2>
          <PullRequestMetaLine className="text-xs text-muted-foreground">
            <PullRequestActorLabel actor={seed.author} />
            <span>
              <T>
                opened <Var>{formatRelativeTimeLabel(seed.createdAt, undefined, messages)}</Var>
              </T>
            </span>
            {seed.closedAt ? (
              <span>
                <T>
                  closed <Var>{formatRelativeTimeLabel(seed.closedAt, undefined, messages)}</Var>
                </T>
              </span>
            ) : null}
          </PullRequestMetaLine>
          {/* Both rows hold the height of the picker button the loaded panel puts in them. */}
          <div className="flex min-h-6 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span className="shrink-0">
              <T>Labels</T>
            </span>
            {seed.labels.length === 0 ? (
              <span>
                <T context="no labels">none</T>
              </span>
            ) : null}
            {seed.labels.map((label) => (
              <PullRequestLabelChip key={label.name} label={label} />
            ))}
          </div>
          <div className="flex min-h-6 flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span className="shrink-0">
              <T>Assignees</T>
            </span>
            {seed.assignees.length === 0 ? (
              <span>
                <T context="no assignees">none</T>
              </span>
            ) : null}
            {seed.assignees.map((actor) => (
              <PullRequestActorLabel key={actor.login} actor={actor} />
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="flex h-7 items-center gap-2">
            <Skeleton width={16} height={16} radius="50%" />
            <Skeleton width={48} />
            <Skeleton width={128} />
          </div>
          <Skeleton width="75%" height={20} />
          <Skeleton width={192} />
          <Skeleton width={128} />
        </>
      )}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2.5 rounded-lg border border-border/60 p-3">
          <Skeleton width={80} />
          <Skeleton width="100%" height={14} />
          <Skeleton width="83.3333%" height={14} />
          <Skeleton width="66.6667%" height={14} />
          <Skeleton width="75%" height={14} />
        </div>
        <Skeleton width={64} />
        {[0, 1].map((row) => (
          <div key={row} className="flex items-start gap-2">
            <Skeleton width={20} height={20} radius="50%" className="shrink-0" />
            <div className="flex-1 space-y-1.5">
              <Skeleton width="33.3333%" />
              <Skeleton width="100%" />
              <Skeleton width="75%" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
