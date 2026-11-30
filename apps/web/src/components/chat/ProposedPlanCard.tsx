import { proposedPlanTitle, stripDisplayedPlanMarkdown } from "@desk/shared/proposedPlanText";
import { msg, T, useGT, useMessages, Var } from "gt-react";
import { memo, useState } from "react";
import { findRevealRef } from "./markdownFindContext";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@desk/client-runtime/state/runtime";
import {
  AuthFilesystemWriteScope,
  type EnvironmentId,
  type ScopedThreadRef,
} from "@desk/contracts";
import {
  buildCollapsedProposedPlanPreviewMarkdown,
  buildProposedPlanMarkdownFilename,
  downloadPlanAsTextFile,
  normalizePlanMarkdownForExport,
} from "../../proposedPlan";
import ChatMarkdown from "../ChatMarkdown";
import { EllipsisIcon } from "lucide-react";
import { Badge } from "../ui/badge-clean";
import { Button } from "../ui/button-clean";
import { Card, CardContent, CardHeader } from "../ui/card-clean";
import { Dialog } from "../ui/dialog-clean";
import { DropdownMenu, type DropdownMenuTriggerProps } from "../ui/dropdown-menu-clean";
import { IconButton } from "../ui/icon-button-clean";
import { TextField } from "../ui/text-field-clean";
import { cn } from "~/lib/utils";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { projectEnvironment } from "~/state/projects";
import { useCopyToClipboard } from "~/hooks/useCopyToClipboard";
import { useAtomCommand } from "~/state/use-atom-command";
import { readEnvironmentScope, useEnvironmentScope } from "~/state/session";

const planActionsTrigger =
  (label: string) =>
  ({ triggerProps }: { triggerProps: DropdownMenuTriggerProps }) => (
    <IconButton
      variant="secondary"
      label={label}
      title=""
      icon={<EllipsisIcon />}
      {...triggerProps}
    />
  );

export const ProposedPlanCard = memo(function ProposedPlanCard({
  planMarkdown,
  environmentId,
  threadRef,
  cwd,
  workspaceRoot,
  findActive = false,
}: {
  planMarkdown: string;
  environmentId: EnvironmentId;
  threadRef?: ScopedThreadRef | undefined;
  cwd: string | undefined;
  workspaceRoot: string | undefined;
  findActive?: boolean;
}) {
  const gt = useGT();
  const messages = useMessages();
  const [expanded, setExpanded] = useState(false);
  const canWriteFiles = useEnvironmentScope(environmentId, AuthFilesystemWriteScope);
  const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
  const [lastSavePath, setLastSavePath] = useState("");
  const [savePath, setSavePath] = useState("");
  const [isSavingToWorkspace, setIsSavingToWorkspace] = useState(false);
  const [savePathMissing, setSavePathMissing] = useState(false);
  const [saveFailure, setSaveFailure] = useState<string | null>(null);
  const writeProjectFile = useAtomCommand(projectEnvironment.writeFile, {
    reportFailure: false,
  });
  const { copyToClipboard, isCopied } = useCopyToClipboard({
    target: {
      target: "plan",
      unavailableMessage: msg("Clipboard API is unavailable while copying plan."),
      failureMessage: msg("Failed to copy plan to the clipboard."),
    },
    onError: (error) => {
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt("Could not copy plan"),
          description:
            error instanceof Error ? error.message : gt("An error occurred while copying."),
        }),
      );
    },
  });
  const title = proposedPlanTitle(planMarkdown) ?? gt("Proposed plan");
  const lineCount = planMarkdown.split("\n").length;
  const canCollapse = planMarkdown.length > 900 || lineCount > 20;
  const displayedPlanMarkdown = stripDisplayedPlanMarkdown(planMarkdown);
  const collapsedPreview = canCollapse
    ? buildCollapsedProposedPlanPreviewMarkdown(planMarkdown, { maxLines: 10 }, messages)
    : null;
  const isCollapsed = canCollapse && !expanded;
  // Mount clipped plans during find to count hidden matches without revealing them.
  const showPreview = isCollapsed && !findActive;
  const revealRef = findRevealRef(() => setExpanded(true));
  const downloadFilename = buildProposedPlanMarkdownFilename(planMarkdown);
  const saveContents = normalizePlanMarkdownForExport(planMarkdown);

  const handleDownload = () => {
    downloadPlanAsTextFile(downloadFilename, saveContents);
  };

  const handleCopyPlan = () => {
    copyToClipboard(saveContents);
  };

  const openSaveDialog = () => {
    if (!canWriteFiles) return;
    if (!workspaceRoot) {
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt("Workspace path is unavailable"),
          description: gt("This thread does not have a workspace path to save into."),
        }),
      );
      return;
    }
    setSavePath(lastSavePath || downloadFilename);
    setSavePathMissing(false);
    setSaveFailure(null);
    setIsSaveDialogOpen(true);
  };

  const handleSaveToWorkspace = (savePath: string) => {
    const relativePath = savePath.trim();
    if (!workspaceRoot || !readEnvironmentScope(environmentId, AuthFilesystemWriteScope)) {
      return;
    }
    if (!relativePath) {
      setSavePathMissing(true);
      return;
    }

    setSaveFailure(null);
    setLastSavePath(savePath);
    setIsSavingToWorkspace(true);
    void (async () => {
      const result = await writeProjectFile({
        environmentId,
        input: {
          cwd: workspaceRoot,
          relativePath,
          contents: saveContents,
        },
      });
      setIsSavingToWorkspace(false);
      if (result._tag === "Success") {
        setIsSaveDialogOpen(false);
        toastManager.add({
          type: "success",
          title: gt("Plan saved to workspace"),
          description: result.value.relativePath,
        });
        return;
      }
      if (!isAtomCommandInterrupted(result)) {
        const error = squashAtomCommandFailure(result);
        setSaveFailure(
          error instanceof Error ? error.message : gt("An error occurred while saving."),
        );
      }
    })();
  };

  return (
    <Card>
      <CardHeader
        icon={<Badge>{gt("Plan", { $context: "badge, noun" })}</Badge>}
        title={<span data-thread-find-text="true">{title}</span>}
        action={
          <DropdownMenu
            align="end"
            items={[
              {
                label: isCopied ? gt("Copied!") : gt("Copy to clipboard"),
                onSelect: handleCopyPlan,
              },
              { label: gt("Download as markdown"), onSelect: handleDownload },
              {
                label: gt("Save to workspace"),
                disabled: !canWriteFiles || !workspaceRoot || isSavingToWorkspace,
                onSelect: openSaveDialog,
              },
            ]}
            trigger={planActionsTrigger(gt("Plan actions"))}
          />
        }
      />
      <CardContent>
        <div
          ref={revealRef}
          className={cn("relative", isCollapsed && "max-h-104 overflow-hidden")}
          data-thread-find-text="true"
          data-thread-find-fold={isCollapsed ? "" : undefined}
        >
          {showPreview ? (
            <ChatMarkdown
              text={collapsedPreview ?? ""}
              cwd={cwd}
              environmentId={environmentId}
              threadRef={threadRef}
              isStreaming={false}
              headingLevelOffset={3}
            />
          ) : (
            <ChatMarkdown
              text={displayedPlanMarkdown}
              cwd={cwd}
              environmentId={environmentId}
              threadRef={threadRef}
              isStreaming={false}
              headingLevelOffset={3}
            />
          )}
          {isCollapsed ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-card/95 via-card/80 to-transparent" />
          ) : null}
        </div>
        {canCollapse ? (
          <div className="mt-4 flex justify-center">
            <Button
              variant="secondary"
              data-scroll-anchor-ignore
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? gt("Collapse plan") : gt("Expand plan")}
            </Button>
          </div>
        ) : null}
      </CardContent>

      <Dialog
        open={isSaveDialogOpen}
        onOpenChange={(open) => {
          if (!isSavingToWorkspace) {
            setIsSaveDialogOpen(open);
          }
        }}
        busy={isSavingToWorkspace}
        width="36rem"
        closeLabel={gt("Close")}
        title={<T>Save plan to workspace</T>}
        description={
          workspaceRoot !== undefined ? (
            <T>
              Enter a path relative to{" "}
              <code>
                <Var>{workspaceRoot}</Var>
              </code>
              .
            </T>
          ) : (
            <T>
              Enter a path relative to <code>the workspace</code>.
            </T>
          )
        }
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setIsSaveDialogOpen(false)}
              disabled={isSavingToWorkspace}
            >
              <T>Cancel</T>
            </Button>
            <Button
              onClick={() => handleSaveToWorkspace(savePath)}
              disabled={!canWriteFiles || isSavingToWorkspace}
            >
              {isSavingToWorkspace ? gt("Saving...") : gt("Save")}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2">
          <TextField
            label={<T>Workspace path</T>}
            value={savePath}
            onChange={(event) => {
              setSavePath(event.target.value);
              setSavePathMissing(false);
            }}
            placeholder={downloadFilename}
            spellCheck={false}
            disabled={isSavingToWorkspace}
            error={savePathMissing ? gt("Enter a workspace path") : null}
          />
          {saveFailure === null ? null : (
            <p role="alert" className="text-xs text-destructive">
              {saveFailure}
            </p>
          )}
        </div>
      </Dialog>
    </Card>
  );
});
