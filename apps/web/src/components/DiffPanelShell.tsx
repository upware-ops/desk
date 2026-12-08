import type { ReactNode } from "react";

import { isElectron } from "~/env";
import { cn } from "~/lib/utils";

import { Loading, Skeleton } from "./ui/skeleton-clean";

export type DiffPanelMode = "inline" | "sheet" | "sidebar" | "embedded";

function getDiffPanelHeaderRowClassName(mode: DiffPanelMode) {
  const shouldUseDragRegion = isElectron && mode !== "sheet" && mode !== "embedded";
  return cn(
    "@container/diff-header flex items-center justify-between gap-2",
    mode === "embedded" ? "px-2" : "px-4",
    shouldUseDragRegion
      ? "drag-region h-[var(--workspace-topbar-height)] border-b border-border wco:pr-(--workspace-native-controls-inset)"
      : "flex h-10 min-h-10 shrink-0 items-center border-b border-border/60 bg-background grain-md in-data-[preview-panel-mode=inline]:mb-3 in-data-[preview-panel-mode=inline]:h-7 in-data-[preview-panel-mode=inline]:min-h-7 in-data-[preview-panel-mode=inline]:border-b-transparent",
  );
}

export function DiffPanelShell(props: {
  mode: DiffPanelMode;
  header: ReactNode;
  children: ReactNode;
}) {
  const shouldUseDragRegion = isElectron && props.mode !== "sheet" && props.mode !== "embedded";

  return (
    <div
      className={cn(
        "flex h-full min-w-0 flex-col bg-background grain-md",
        props.mode === "inline"
          ? "w-[42vw] min-w-[360px] max-w-[560px] shrink-0 border-l border-border"
          : "w-full",
      )}
    >
      {shouldUseDragRegion ? (
        <div className={getDiffPanelHeaderRowClassName(props.mode)}>{props.header}</div>
      ) : (
        <div className={getDiffPanelHeaderRowClassName(props.mode)} data-surface-subheader>
          {props.header}
        </div>
      )}
      {props.children}
    </div>
  );
}

export function DiffFileHeaderSkeleton({
  titleWidth,
}: {
  titleWidth: "short" | "medium" | "long";
}) {
  return (
    <div className="flex h-8 items-center gap-2 px-2 pr-3">
      <div className="flex size-5 shrink-0 items-center justify-center">
        <Skeleton width={10} height={10} />
      </div>
      <Skeleton width={20} height={20} className="shrink-0" />
      <Skeleton
        height={12}
        radius={999}
        width={
          titleWidth === "short"
            ? "min(40%, 13rem)"
            : titleWidth === "medium"
              ? "min(50%, 16rem)"
              : "min(60%, 18rem)"
        }
      />
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <Skeleton width={20} height={12} radius={999} />
        <Skeleton width={20} height={12} radius={999} />
      </div>
    </div>
  );
}

function DiffCodeLineSkeleton({ width }: { width: "short" | "medium" | "long" }) {
  return (
    <div className="flex items-center gap-3">
      <Skeleton width={20} height={10} radius={999} className="shrink-0" />
      <Skeleton
        height={10}
        radius={999}
        width={width === "short" ? "60%" : width === "medium" ? "66%" : "80%"}
      />
    </div>
  );
}

export function DiffPanelLoadingState(props: { label: string }) {
  return (
    <div className="min-h-0 flex-1 overflow-hidden bg-background grain-md">
      <Loading label={props.label}>
        <DiffFileHeaderSkeleton titleWidth="medium" />
        <div className="flex h-6 items-center gap-2 px-2 pr-3">
          <div className="h-px flex-1 bg-border/40" />
          <Skeleton width={96} height={10} radius={999} />
          <div className="h-px flex-1 bg-border/40" />
        </div>
        <div className="space-y-2 px-3 py-2">
          <DiffCodeLineSkeleton width="medium" />
          <DiffCodeLineSkeleton width="long" />
          <DiffCodeLineSkeleton width="short" />
        </div>
        <DiffFileHeaderSkeleton titleWidth="short" />
        <DiffFileHeaderSkeleton titleWidth="long" />
        <span className="sr-only">{props.label}</span>
      </Loading>
    </div>
  );
}
