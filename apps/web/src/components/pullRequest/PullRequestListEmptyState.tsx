import { splitsSurrogatePair } from "@desk/shared/assistantCitations";
import { T, useGT, Var } from "gt-react";
import { PlusIcon, RefreshCwIcon, SearchIcon } from "lucide-react";

import { openCommandPalette } from "../../commandPaletteBus";
import { Button } from "../ui/button-clean";
import { EmptyState } from "../ui/empty-state-clean";
import { PullRequestListGhost } from "./PullRequestGhosts";
import { PullRequestGlyph } from "./pullRequestIcons";

export function PullRequestListEmptyState({
  query,
  filtered,
  searching,
  hasProjects,
  canLoadMore,
  loadingMore,
  refreshing,
  onClearQuery,
  onLoadMore,
  onRefresh,
}: {
  query: string;
  filtered: boolean;
  searching: boolean;
  hasProjects: boolean;
  canLoadMore: boolean;
  loadingMore: boolean;
  refreshing: boolean;
  onClearQuery: () => void;
  onLoadMore: () => void;
  onRefresh: () => void;
}) {
  const gt = useGT();
  const shownQuery =
    query.length > 48 ? `${query.slice(0, splitsSurrogatePair(query, 48) ? 47 : 48)}…` : query;
  if (!hasProjects) {
    return (
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center p-6 md:p-12">
        <EmptyState
          bare
          icon={<PullRequestGlyph.pullRequest />}
          title={<T>No projects in this workspace</T>}
          text={<T>Add a project, and the pull requests from its repository appear here.</T>}
          action={
            <Button
              size="sm"
              icon={<PlusIcon />}
              onClick={() => openCommandPalette({ open: "add-project" })}
            >
              <T>Add project</T>
            </Button>
          }
        />
      </div>
    );
  }

  if (searching) {
    return (
      <PullRequestListGhost
        rows={5}
        caption={gt("Searching every host for “{query}”", { query: shownQuery })}
      />
    );
  }

  if (query.length > 0) {
    return (
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center p-6 md:p-12">
        <EmptyState
          bare
          icon={<SearchIcon />}
          title={
            <T>
              Nothing matches “<Var>{shownQuery}</Var>”
            </T>
          }
          text={
            <T>
              The hosts were searched for it. Try fewer words, or search by number, author or
              branch.
            </T>
          }
          action={
            <>
              <Button size="sm" variant="secondary" icon={<SearchIcon />} onClick={onClearQuery}>
                <T>Clear search</T>
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={<RefreshCwIcon />}
                loading={refreshing}
                onClick={onRefresh}
              >
                {refreshing ? gt("Checking...") : gt("Check again")}
              </Button>
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col items-center justify-center p-6 md:p-12">
      <EmptyState
        bare
        icon={<PullRequestGlyph.pullRequest />}
        title={filtered ? gt("Nothing under these filters") : gt("No pull requests")}
        text={
          filtered
            ? gt("Widen the state, involvement or project filter to see more.")
            : gt("Pull requests from every project in this workspace appear here.")
        }
        action={
          <>
            {canLoadMore ? (
              <Button size="sm" variant="secondary" loading={loadingMore} onClick={onLoadMore}>
                {loadingMore ? gt("Loading...") : gt("Load more pull requests")}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              icon={<RefreshCwIcon />}
              loading={refreshing}
              onClick={onRefresh}
            >
              {refreshing ? gt("Checking...") : gt("Check again")}
            </Button>
          </>
        }
      />
    </div>
  );
}
