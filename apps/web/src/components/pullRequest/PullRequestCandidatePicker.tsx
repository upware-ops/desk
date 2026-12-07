// Menu typeahead consumes search keystrokes; use a combobox.
import type { ReactNode } from "react";

import { Button } from "../ui/button";
import {
  Combobox,
  ComboboxEmpty,
  ComboboxSearchInput,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxStatus,
  ComboboxTrigger,
} from "../ui/combobox";
import { PullRequestPeopleGhost } from "./PullRequestGhosts";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

export function PullRequestCandidatePicker<T>({
  icon,
  label,
  allowed,
  disabledReason,
  open,
  onOpenChange,
  query,
  onQueryChange,
  searchLabel,
  isPending,
  error,
  candidates,
  emptyLabel,
  noMatchLabel,
  errorLabel,
  truncated,
  truncatedLabel,
  candidateKey,
  onSelect,
  children,
}: {
  icon: ReactNode;
  label: string;
  allowed: boolean;
  disabledReason: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  query: string;
  onQueryChange: (query: string) => void;
  searchLabel: string;
  isPending: boolean;
  error: string | null;
  candidates: ReadonlyArray<T>;
  emptyLabel: string;
  noMatchLabel: string;
  errorLabel: string;
  truncated: boolean;
  truncatedLabel: string;
  candidateKey: (candidate: T) => string;
  onSelect: (candidate: T) => void;
  children: (candidate: T) => ReactNode;
}) {
  if (!allowed) {
    return (
      <SharedTooltipTrigger
        render={
          <Button size="icon-xs" variant="ghost" aria-disabled="true" aria-label={label}>
            {icon}
          </Button>
        }
        label={disabledReason}
        side="bottom"
      />
    );
  }

  const keys = candidates.map(candidateKey);

  return (
    <Combobox
      items={keys}
      filteredItems={keys}
      filter={null}
      autoHighlight
      value={null}
      onValueChange={(key) => {
        const candidate = candidates.find((entry) => candidateKey(entry) === key);
        if (candidate) onSelect(candidate);
      }}
      open={open}
      onOpenChange={(nextOpen, details) => {
        // Item-press closure steals search focus and the next keystroke.
        if (!nextOpen && details.reason === "item-press") {
          details.cancel();
          return;
        }
        onOpenChange(nextOpen);
      }}
    >
      <ComboboxTrigger
        render={
          <Button size="icon-xs" variant="ghost" aria-label={label}>
            {icon}
          </Button>
        }
      />
      <ComboboxPopup align="start" side="bottom" className="w-72">
        <ComboboxSearchInput
          aria-label={searchLabel}
          placeholder={searchLabel}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
        />
        {isPending ? <PullRequestPeopleGhost rows={4} /> : null}
        <ComboboxEmpty>
          {isPending || error !== null ? null : query.length > 0 ? noMatchLabel : emptyLabel}
        </ComboboxEmpty>
        <ComboboxList scrollAreaClassName="max-h-72">
          {isPending || error !== null
            ? null
            : candidates.map((candidate, index) => (
                <ComboboxItem key={keys[index]} hideIndicator index={index} value={keys[index]}>
                  {children(candidate)}
                </ComboboxItem>
              ))}
        </ComboboxList>
        <ComboboxStatus>
          {isPending || error === null ? null : (
            <>
              {errorLabel} {error}
            </>
          )}
        </ComboboxStatus>
        <ComboboxStatus>{truncated ? truncatedLabel : null}</ComboboxStatus>
      </ComboboxPopup>
    </Combobox>
  );
}
