import { Dialog as CommandDialogPrimitive } from "@base-ui/react/dialog";
import { ArrowLeftIcon, SearchIcon } from "lucide-react";
import { useRef } from "react";
import type * as React from "react";
import { cn } from "~/lib/utils";
import { useNativeTitlebarHeight } from "~/lib/windowControlsOverlay";
import {
  Autocomplete,
  AutocompleteCollection,
  AutocompleteGroup,
  AutocompleteGroupLabel,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
  AutocompleteListHeading,
  AutocompleteListVirtualized,
} from "~/components/ui/autocomplete";
import { DIALOG_BACKDROP_CLASS, DIALOG_POPUP_CLASS } from "~/components/ui/dialog-styles";
import { Breadcrumb } from "~/components/ui/breadcrumb-clean";
import { Button } from "~/components/ui/button";
import { EmptyState } from "~/components/ui/empty-state-clean";
import { IconButton } from "~/components/ui/icon-button-clean";
import { Kbd } from "~/components/ui/kbd-clean";

const CommandDialog = CommandDialogPrimitive.Root;

const CommandDialogPortal = CommandDialogPrimitive.Portal;

function CommandDialogTrigger(props: CommandDialogPrimitive.Trigger.Props) {
  return <CommandDialogPrimitive.Trigger data-slot="command-dialog-trigger" {...props} />;
}

function CommandDialogBackdrop({ className, ...props }: CommandDialogPrimitive.Backdrop.Props) {
  return (
    <CommandDialogPrimitive.Backdrop
      className={cn(DIALOG_BACKDROP_CLASS, "data-ending-style:pointer-events-none", className)}
      data-slot="command-dialog-backdrop"
      {...props}
    />
  );
}

function CommandDialogViewport({ className, ...props }: CommandDialogPrimitive.Viewport.Props) {
  // Short desktop windows would put the search field under the native window controls.
  const nativeTitlebarHeight = useNativeTitlebarHeight();
  const titlebarStyle = {
    "--command-titlebar-height": `${nativeTitlebarHeight}px`,
  } as React.CSSProperties;
  return (
    <CommandDialogPrimitive.Viewport
      className={cn(
        "pointer-events-none fixed inset-0 z-50 flex flex-col items-center px-4 [-webkit-app-region:no-drag] pt-[max(--spacing(4),4vh,calc(var(--command-titlebar-height)+--spacing(2)))] pb-[max(--spacing(4),4vh)] sm:pt-[max(10vh,calc(var(--command-titlebar-height)+--spacing(2)))] sm:pb-[10vh]",
        className,
      )}
      data-slot="command-dialog-viewport"
      style={titlebarStyle}
      {...props}
    />
  );
}

function CommandDialogPopup({
  className,
  children,
  onBackdropPointerDown,
  ...props
}: CommandDialogPrimitive.Popup.Props & {
  onBackdropPointerDown?: React.PointerEventHandler<HTMLDivElement>;
}) {
  const popupRef = useRef<HTMLDivElement>(null);
  return (
    <CommandDialogPortal>
      <CommandDialogBackdrop onPointerDown={onBackdropPointerDown} />
      <CommandDialogViewport>
        <CommandDialogPrimitive.Popup
          // The first tabbable can be an input addon, such as a submenu's Back button.
          initialFocus={() => popupRef.current?.querySelector("input") ?? true}
          ref={popupRef}
          className={cn(
            DIALOG_POPUP_CLASS,
            "pointer-events-auto max-h-105 max-w-xl text-foreground data-ending-style:pointer-events-none",
            className,
          )}
          data-slot="command-dialog-popup"
          {...props}
        >
          {children}
        </CommandDialogPrimitive.Popup>
      </CommandDialogViewport>
    </CommandDialogPortal>
  );
}

function Command({
  autoHighlight = "always",
  keepHighlight = true,
  ...props
}: React.ComponentProps<typeof Autocomplete>) {
  return (
    <Autocomplete
      autoHighlight={autoHighlight}
      inline
      keepHighlight={keepHighlight}
      open
      {...props}
    />
  );
}

function CommandPageHeader({
  backLabel,
  className,
  onBack,
  titles,
  trailLabel,
  ...props
}: React.ComponentProps<"div"> & {
  backLabel: string;
  onBack: (levels: number) => void;
  titles: ReadonlyArray<string>;
  trailLabel: string;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-1.5 px-[calc(var(--command-shell-inset)+0.25rem)] pt-2",
        className,
      )}
      data-slot="command-page-header"
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      {...props}
    >
      <IconButton icon={<ArrowLeftIcon />} label={backLabel} onClick={() => onBack(1)} size="sm" />
      <div className="min-w-0 flex-1">
        <Breadcrumb
          aria-label={trailLabel}
          items={titles.map((title, index) =>
            index < titles.length - 1
              ? { label: title, onClick: () => onBack(titles.length - 1 - index) }
              : { label: title },
          )}
          separator="chevron"
        />
      </div>
    </div>
  );
}

function CommandInput({
  className,
  placeholder,
  ...props
}: React.ComponentProps<typeof AutocompleteInput>) {
  return (
    <div className="px-[var(--command-shell-inset)] py-1.5 [&_[data-slot=autocomplete-start-addon]]:ps-[calc(var(--command-shell-inset)+0.0625rem)]">
      <AutocompleteInput
        autoFocus
        className={cn(
          "border-transparent! bg-transparent! shadow-none! placeholder:text-placeholder *:data-[slot=autocomplete-input]:ps-9! sm:*:data-[slot=autocomplete-input]:ps-[calc(var(--command-shell-inset)+1.5rem)]!",
          className,
        )}
        placeholder={placeholder}
        size="lg"
        startAddon={<SearchIcon className="translate-x-0.5 text-icon-muted" />}
        {...props}
      />
    </div>
  );
}

function CommandList({ className, ...props }: React.ComponentProps<typeof AutocompleteList>) {
  return (
    <AutocompleteList
      className={cn("not-empty:scroll-py-2 not-empty:p-2", className)}
      data-slot="command-list"
      {...props}
    />
  );
}

function CommandListVirtualized({
  className,
  ...props
}: React.ComponentProps<typeof AutocompleteListVirtualized>) {
  return (
    <AutocompleteListVirtualized
      className={cn("flex max-h-[inherit] min-h-0 flex-col", className)}
      data-slot="command-list"
      {...props}
    />
  );
}

function CommandListHeading({
  className,
  ...props
}: React.ComponentProps<typeof AutocompleteListHeading>) {
  return (
    <AutocompleteListHeading className={className} data-slot="command-group-label" {...props} />
  );
}

function CommandPanel({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "relative min-h-0 overflow-hidden rounded-t-xl not-has-[+[data-slot=command-footer]]:rounded-b-2xl bg-transparent **:data-[slot=scroll-area-scrollbar]:mt-2 [touch-action:pan-y]",
        className,
      )}
      {...props}
    />
  );
}

function CommandEmpty({
  className,
  icon,
  title,
  ...props
}: Omit<React.ComponentProps<"div">, "title"> & {
  icon: React.ReactNode;
  title: React.ReactNode;
}) {
  return (
    <div
      className={cn("flex min-h-40 flex-col justify-center px-6 py-6", className)}
      data-slot="command-empty"
      role="status"
      {...props}
    >
      <EmptyState bare icon={icon} title={title} />
    </div>
  );
}

function CommandGroup({ className, ...props }: React.ComponentProps<typeof AutocompleteGroup>) {
  return <AutocompleteGroup className={className} data-slot="command-group" {...props} />;
}

function CommandGroupLabel({
  className,
  ...props
}: React.ComponentProps<typeof AutocompleteGroupLabel>) {
  return (
    <AutocompleteGroupLabel className={className} data-slot="command-group-label" {...props} />
  );
}

function CommandCollection({ ...props }: React.ComponentProps<typeof AutocompleteCollection>) {
  return <AutocompleteCollection data-slot="command-collection" {...props} />;
}

// Pass active to override primitive hover/keyboard highlights when the palette tracks its own row.
function CommandItem({
  className,
  active,
  ...props
}: React.ComponentProps<typeof AutocompleteItem> & { active?: boolean }) {
  return (
    <AutocompleteItem
      className={cn(
        "py-1.5 data-selected:bg-foreground/[0.06] data-highlighted:bg-accent data-highlighted:text-foreground [&[data-highlighted][data-selected]]:bg-foreground/[0.08] [&[data-highlighted][data-selected]]:text-foreground",
        active !== undefined &&
          "cursor-pointer hover:bg-transparent hover:text-inherit data-highlighted:bg-transparent data-highlighted:text-inherit data-selected:bg-transparent data-selected:text-inherit [&[data-highlighted][data-selected]]:bg-transparent [&[data-highlighted][data-selected]]:text-inherit",
        active && "bg-accent! text-accent-foreground!",
        className,
      )}
      data-active={active || undefined}
      data-slot="command-item"
      {...props}
    />
  );
}

function CommandItemIcon({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("flex h-5 shrink-0 items-center self-start pt-0.5", className)}
      data-slot="command-item-icon"
      {...props}
    />
  );
}

function CommandItemText({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("flex min-w-0 flex-1 flex-col", className)}
      data-slot="command-item-text"
      {...props}
    />
  );
}

function CommandItemLabel({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("flex min-w-0 items-center gap-1.5 text-foreground text-sm", className)}
      data-slot="command-item-label"
      {...props}
    />
  );
}

function CommandItemDescription({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("truncate text-muted-foreground text-xs", className)}
      data-slot="command-item-description"
      {...props}
    />
  );
}

function CommandShortcut({ className, children, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn("ms-auto flex shrink-0 pointer-coarse:hidden", className)}
      data-slot="command-shortcut"
      {...props}
    >
      <Kbd>{children}</Kbd>
    </span>
  );
}

function CommandFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "relative flex min-h-8 items-center justify-between gap-3 rounded-b-[calc(var(--radius-2xl)-1px)] border-t-[0.5px] border-(--aui-border) px-[var(--command-content-inset)] py-1.5 text-xs text-muted-foreground",
        className,
      )}
      data-slot="command-footer"
      {...props}
    />
  );
}

function CommandFooterHint({
  className,
  children,
  keys,
  ...props
}: React.ComponentProps<"span"> & { keys: ReadonlyArray<string> }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 pointer-coarse:hidden", className)}
      data-slot="command-footer-hint"
      {...props}
    >
      {keys.map((key) => (
        <Kbd key={key} keys={key} />
      ))}
      <span>{children}</span>
    </span>
  );
}

function CommandFooterAction({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size" | "variant">) {
  return (
    <Button
      {...props}
      variant="ghost-muted"
      size="xs"
      className={cn("h-auto px-2 text-xs hover:bg-transparent", className)}
    />
  );
}

export {
  Command,
  CommandCollection,
  CommandDialog,
  CommandDialogPopup,
  CommandDialogTrigger,
  CommandEmpty,
  CommandFooter,
  CommandFooterAction,
  CommandFooterHint,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemDescription,
  CommandItemIcon,
  CommandItemLabel,
  CommandItemText,
  CommandList,
  CommandListHeading,
  CommandListVirtualized,
  CommandPageHeader,
  CommandPanel,
  CommandShortcut,
};
