import { T } from "gt-react";
import { MessageSquareIcon } from "lucide-react";
import { EmptyState } from "./ui/empty-state-clean";
import { SidebarInset } from "./ui/sidebar";
import { isElectron } from "../env";
import { WorkspacePageHeader } from "./WorkspacePageHeader";

export function NoActiveThreadState() {
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background grain-main bg-local">
        <WorkspacePageHeader electron={isElectron} className="border-b border-border">
          {isElectron ? (
            <span className="text-xs text-muted-foreground/50">
              <T>No active thread</T>
            </span>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-foreground md:text-muted-foreground/60">
                <T>No active thread</T>
              </span>
            </div>
          )}
        </WorkspacePageHeader>

        <div className="flex flex-1 flex-col px-8 py-12">
          <EmptyState
            bare
            tall
            className="flex-1"
            icon={<MessageSquareIcon />}
            title={<T>Pick a thread to continue</T>}
            text={<T>Select an existing thread or create a new one to get started.</T>}
          />
        </div>
      </div>
    </SidebarInset>
  );
}
