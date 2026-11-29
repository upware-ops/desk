import { formatFilePathForClipboard } from "@desk/client-runtime/media-actions";
import { useGT } from "gt-react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useRef } from "react";
import { useCopyToClipboard } from "../hooks/useCopyToClipboard";
import { ANCHORED_COPY_TOAST_TIMEOUT_MS, showAnchoredCopyErrorToast } from "./ui/anchoredCopyToast";
import { IconButton } from "./ui/icon-button-clean";
import { SharedTooltipTrigger } from "./ui/shared-tooltip";

export function DiffFilePathCopyButton({
  filePath,
  workspaceRoot,
}: {
  filePath: string;
  workspaceRoot: string | undefined;
}) {
  const gt = useGT();
  const ref = useRef<HTMLButtonElement>(null);
  const { copyToClipboard, isCopied } = useCopyToClipboard<void>({
    onError: (error) => showAnchoredCopyErrorToast(ref, error),
    timeout: ANCHORED_COPY_TOAST_TIMEOUT_MS,
  });

  return (
    <SharedTooltipTrigger
      render={
        <IconButton
          ref={ref}
          size="sm"
          label={gt("Copy file path")}
          title=""
          icon={isCopied ? <CheckIcon className="text-success" /> : <CopyIcon />}
          onClick={() =>
            copyToClipboard(formatFilePathForClipboard(filePath, workspaceRoot), undefined)
          }
        />
      }
      label={
        <>
          <p>{isCopied ? gt("Copied") : gt("Copy path")}</p>
        </>
      }
    />
  );
}
