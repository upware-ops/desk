import { cloneElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { HoverCard } from "./ui/hover-card-clean";
import { TooltipPopup } from "./ui/tooltip";
import { cn } from "~/lib/utils";

const HOVER_CARD_CLASS_NAME = "max-w-80 text-left whitespace-normal";

export function ThreadHoverCardPopup({ className, ...props }: ComponentProps<typeof TooltipPopup>) {
  return (
    <TooltipPopup {...props} variant="glass" className={cn(HOVER_CARD_CLASS_NAME, className)} />
  );
}

/** A thread hover card on `render`; the card mounts only while it is open. */
export function ThreadHoverCardTrigger({
  card,
  render,
  children,
  side = "right",
  align = "start",
  sideOffset = 4,
  disabled,
}: {
  card: ReactNode;
  render: ReactElement;
  children?: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  disabled?: boolean | undefined;
}) {
  return (
    <HoverCard
      content={card}
      side={side}
      align={align}
      offset={sideOffset}
      disabled={disabled === true}
    >
      {children === undefined ? render : cloneElement(render, undefined, children)}
    </HoverCard>
  );
}

export function ThreadHoverCard({
  title,
  children,
  footer,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 max-w-80 flex-col gap-2 px-1 py-2">
      <div className="min-w-0 truncate text-xs leading-tight font-medium text-foreground">
        {title}
      </div>
      <div className="grid gap-1.5 pl-0.5 text-xs text-muted-foreground">{children}</div>
      {footer}
    </div>
  );
}
