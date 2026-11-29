import { useGT } from "gt-react";
import { InfoIcon, RotateCwIcon } from "lucide-react";
import { IconButton } from "../ui/icon-button-clean";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

export function DiffFileStatus({
  error,
  truncated,
  retry,
}: {
  error?: boolean | undefined;
  truncated?: boolean | undefined;
  retry: () => void;
}) {
  const gt = useGT();
  if (!error && !truncated) return null;
  return (
    <SharedTooltipTrigger
      render={
        <IconButton
          size="sm"
          label={error ? gt("Retry loading diff") : gt("Partial diff preview")}
          title=""
          icon={error ? <RotateCwIcon /> : <InfoIcon />}
          onClick={(event) => {
            event.stopPropagation();
            if (error) retry();
          }}
        />
      }
      label={
        error
          ? gt("Retry loading diff")
          : gt("This file is too large to show in full. Counts include all changes.")
      }
    />
  );
}
