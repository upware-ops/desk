import { useGT } from "gt-react";
import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { cleanMenuTrigger } from "../cleanMenuTrigger";
import { DropdownMenu } from "../ui/dropdown-menu-clean";
import {
  PullRequestFilterOptionIcon,
  type PullRequestFilterOption,
} from "./PullRequestListFilters";

export function PullRequestCompactFilterMenu<Value extends string>({
  label,
  triggerIcon,
  triggerLabel,
  outlined = false,
  iconOnly = false,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  triggerIcon?: ReactNode;
  triggerLabel?: string;
  outlined?: boolean;
  iconOnly?: boolean;
  value: Value;
  options: ReadonlyArray<PullRequestFilterOption<Value>>;
  onChange: (value: Value) => void;
  className?: string;
}) {
  const gt = useGT();
  const current = options.find((option) => option.value === value) ?? options[0];
  if (!current) return null;
  const currentLabel = gt("{label}: {value}", { label, value: current.label });
  return (
    <DropdownMenu
      align="start"
      side="bottom"
      className={cn("min-w-0", className)}
      items={options.map((option) => ({
        label: option.label,
        icon: <PullRequestFilterOptionIcon option={option} />,
        checked: option.value === value,
        disabled: option.unavailable !== undefined,
        ...(option.unavailable === undefined ? {} : { description: option.unavailable }),
        onSelect: () => {
          if (option.value !== value) onChange(option.value);
        },
      }))}
      trigger={cleanMenuTrigger({
        variant: outlined ? "secondary" : "ghost",
        size: outlined ? "lg" : "md",
        ...(iconOnly
          ? { "aria-label": currentLabel, title: currentLabel, icon: <current.Icon /> }
          : triggerLabel
            ? { "aria-label": currentLabel, icon: triggerIcon, children: triggerLabel }
            : { "aria-label": label, iconRight: <ChevronDownIcon />, children: current.label }),
      })}
    />
  );
}
