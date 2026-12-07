import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import type { AuthClientMetadataDeviceType } from "@desk/contracts";
import {
  BotIcon,
  type LucideIcon,
  MonitorIcon,
  MonitorSmartphoneIcon,
  SmartphoneIcon,
  TabletIcon,
} from "lucide-react";
import type { ComponentProps } from "react";

import { cn } from "~/lib/utils";

const DEVICE_ICONS: Record<AuthClientMetadataDeviceType, LucideIcon> = {
  desktop: MonitorIcon,
  mobile: SmartphoneIcon,
  tablet: TabletIcon,
  bot: BotIcon,
  unknown: MonitorSmartphoneIcon,
};

function Group(props: ComponentProps<"div">) {
  return <div data-slot="access-group" {...props} />;
}

function Header({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex min-h-5 items-center gap-1.5 px-3 pt-3 sm:px-4", className)}
      {...props}
    />
  );
}

function Title({ className, ...props }: ComponentProps<"h3">) {
  return (
    <h3
      tabIndex={-1}
      className={cn("text-xs font-medium text-muted-foreground outline-none", className)}
      {...props}
    />
  );
}

function Count({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden
      className={cn("text-xs text-muted-foreground/70 tabular-nums", className)}
      {...props}
    />
  );
}

// Tailwind's reset drops list markers, and Safari then drops list semantics without the role.
function Items({ className, ...props }: ComponentProps<"ul">) {
  return <ul role="list" className={cn("divide-y divide-border/50", className)} {...props} />;
}

function Item({ className, ...props }: ComponentProps<"li">) {
  return <li className={cn("@container/access-item px-3 py-2.5 sm:px-4", className)} {...props} />;
}

function Row({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2",
        "@min-[28rem]/access-item:grid-cols-[2rem_minmax(0,1fr)_auto]",
        className,
      )}
      {...props}
    />
  );
}

function Icon({ className, render, ...props }: useRender.ComponentProps<"span">) {
  return useRender({
    defaultTagName: "span",
    render,
    props: mergeProps<"span">(
      {
        "aria-hidden": render === undefined ? true : undefined,
        className: cn(
          "col-start-1 row-start-1 flex size-8 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&_svg]:size-4",
          className,
        ),
      },
      props,
    ),
  });
}

function DeviceIcon({
  deviceType,
}: {
  readonly deviceType: AuthClientMetadataDeviceType | undefined;
}) {
  const Glyph = DEVICE_ICONS[deviceType ?? "unknown"];
  return <Glyph aria-hidden />;
}

function Body({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("col-start-2 row-start-1 min-w-0 space-y-0.5", className)} {...props} />
  );
}

function Heading({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex min-h-5 min-w-0 items-center gap-1.5", className)} {...props} />;
}

function Name({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn("min-w-0 truncate text-sm font-medium text-foreground", className)}
      {...props}
    />
  );
}

function Description({ className, ...props }: ComponentProps<"p">) {
  return <p className={cn("truncate text-xs text-muted-foreground", className)} {...props} />;
}

function Note({ className, ...props }: ComponentProps<"p">) {
  return <p className={cn("text-pretty text-xs text-muted-foreground", className)} {...props} />;
}

function Separator() {
  return (
    <span aria-hidden className="text-muted-foreground/50">
      {" · "}
    </span>
  );
}

function Actions({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "col-start-2 row-start-2 flex flex-wrap items-center gap-2",
        "@min-[28rem]/access-item:col-start-3 @min-[28rem]/access-item:row-start-1 @min-[28rem]/access-item:justify-end",
        className,
      )}
      {...props}
    />
  );
}

function Empty({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      className={cn("px-3 pt-1 pb-3 text-xs text-muted-foreground sm:px-4", className)}
      {...props}
    />
  );
}

function Message({ className, ...props }: ComponentProps<"p">) {
  return (
    <p className={cn("px-3 py-3 text-xs text-muted-foreground sm:px-4", className)} {...props} />
  );
}

export const AccessList = {
  Group,
  Header,
  Title,
  Count,
  Items,
  Item,
  Row,
  Icon,
  DeviceIcon,
  Body,
  Heading,
  Name,
  Description,
  Note,
  Separator,
  Actions,
  Empty,
  Message,
};
