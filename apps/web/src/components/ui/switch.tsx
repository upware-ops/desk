import { Switch as SwitchPrimitive } from "@base-ui/react/switch";

import { cn } from "~/lib/utils";

function Switch({
  className,
  size = "default",
  mixed = false,
  ...props
}: SwitchPrimitive.Root.Props & { size?: "default" | "sm"; mixed?: boolean }) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "inline-flex h-[calc(var(--thumb-size)+4px)] w-[calc(var(--thumb-size)*2+var(--switch-slack))] shrink-0 cursor-pointer items-center rounded-full border border-transparent p-px outline-none transition-[background-color,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-checked:focus-visible:ring-offset-1 data-checked:focus-visible:ring-offset-background data-checked:bg-primary data-checked:grain-xs not-data-disabled:data-checked:hover:bg-message-action-hover data-unchecked:bg-foreground/12 not-data-disabled:data-unchecked:hover:bg-foreground/18 data-disabled:cursor-not-allowed data-disabled:opacity-45 data-[mixed]:bg-foreground/12 dark:data-unchecked:bg-foreground/16 dark:not-data-disabled:data-unchecked:hover:bg-foreground/22 dark:data-[mixed]:bg-foreground/16",
        size === "sm"
          ? "[--switch-slack:2px] [--thumb-size:--spacing(4)] sm:[--thumb-size:--spacing(3)]"
          : "[--switch-slack:0px] [--thumb-size:--spacing(5)] sm:[--thumb-size:--spacing(4)]",
        className,
      )}
      data-size={size}
      data-slot="switch"
      data-mixed={mixed ? "" : undefined}
      // Base UI overwrites aria-checked even with undefined; pass it only for mixed state.
      {...(mixed ? { "aria-checked": "mixed" as const } : {})}
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "pointer-events-none block size-(--thumb-size) shrink-0 origin-left in-[[role=switch]:active,[data-slot=label]:active,[data-slot=field-label]:active]:not-data-disabled:scale-x-110 in-[[role=switch]:active,[data-slot=label]:active,[data-slot=field-label]:active]:rounded-[var(--thumb-size)/calc(var(--thumb-size)*1.1)] rounded-(--thumb-size) bg-white shadow-[0_1px_2px_--theme(--color-black/18%),0_0_0_0.5px_--theme(--color-black/4%)] data-checked:bg-primary-foreground [transition:translate_.26s_cubic-bezier(0.22,1,0.36,1),border-radius_.15s,scale_.1s_.1s,transform-origin_.15s] data-checked:origin-right data-checked:translate-x-[calc(var(--thumb-size)+var(--switch-slack)-4px)]",
          mixed &&
            "translate-x-[calc((var(--thumb-size)+var(--switch-slack)-4px)/2)] opacity-70 data-checked:translate-x-[calc((var(--thumb-size)+var(--switch-slack)-4px)/2)]",
        )}
        data-slot="switch-thumb"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
