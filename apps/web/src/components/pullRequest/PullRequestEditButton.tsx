import { PencilIcon } from "lucide-react";

import { cn } from "../../lib/utils";
import { IconButton, type IconButtonProps } from "../ui/icon-button-clean";

export function PullRequestEditButton({
  className,
  "aria-label": label,
  ...props
}: Omit<IconButtonProps, "icon" | "label" | "size" | "variant"> & {
  "aria-label": string;
}) {
  return (
    <span
      className={cn(
        "flex shrink-0 opacity-0 transition-opacity pointer-coarse:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 focus-within:opacity-100 motion-reduce:transition-none",
        className,
      )}
    >
      <IconButton {...props} size="sm" label={label} icon={<PencilIcon />} />
    </span>
  );
}
