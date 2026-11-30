import type { ScopedThreadRef } from "@desk/contracts";
import { useOpenLink } from "~/browser/useOpenLink";
import { T, useGT } from "gt-react";
import { ExternalLinkIcon, RefreshCwIcon } from "lucide-react";

import { Button } from "../ui/button";
import { Button as CleanButton } from "../ui/button-clean";
import { EmptyState } from "../ui/empty-state-clean";
import { PullRequestGlyph } from "./pullRequestIcons";

export function PullRequestsUnavailableState({
  title,
  error,
  onRetry,
  refreshing = false,
  host,
}: {
  title?: string;
  error: string;
  onRetry?: () => void;
  refreshing?: boolean;
  host?: {
    readonly url: string;
    readonly openLabel: string;
    readonly threadRef: ScopedThreadRef | null;
  };
}) {
  const gt = useGT();
  const openLink = useOpenLink(host?.threadRef);
  return (
    <div className="scrollbar-gutter-both flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center-safe overflow-y-auto p-6 md:p-12 [&>*]:shrink-0">
      <EmptyState
        bare
        icon={<PullRequestGlyph.pullRequest />}
        title={title ?? gt("Could not load pull requests")}
        text={error}
        action={
          onRetry || host ? (
            <>
              {onRetry ? (
                <CleanButton
                  variant="secondary"
                  icon={<RefreshCwIcon />}
                  loading={refreshing}
                  onClick={onRetry}
                >
                  <T>Retry</T>
                </CleanButton>
              ) : null}
              {host ? (
                <Button
                  size="sm"
                  variant="outline"
                  render={<a href={host.url} target="_blank" rel="noopener noreferrer" />}
                  onClick={(event) => {
                    event.preventDefault();
                    void openLink(host.url, { event }).catch(console.error);
                  }}
                >
                  <ExternalLinkIcon aria-hidden className="size-3.5" />
                  {host.openLabel}
                </Button>
              ) : null}
            </>
          ) : undefined
        }
      />
    </div>
  );
}
