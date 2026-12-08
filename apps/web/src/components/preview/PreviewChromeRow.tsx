import { RefreshIcon } from "~/components/ui/refresh-icon";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ExternalLink,
  MousePointerClick,
  PictureInPicture2,
} from "lucide-react";
import {
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useState,
} from "react";
import { useGT } from "gt-react";

import { IconButton } from "~/components/ui/icon-button-clean";
import { TextField } from "~/components/ui/text-field-clean";
import { Tooltip } from "~/components/ui/tooltip-clean";

interface Props {
  url: string;
  loading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  refreshDisabled: boolean;
  inputDisabled?: boolean | undefined;
  /** Owned by the caller so its shortcut handler can focus the address bar directly. */
  urlInputRef: RefObject<HTMLInputElement | null>;
  onBack: () => void;
  onForward: () => void;
  onRefresh: () => void;
  onStopLoading: () => void;
  onSubmit: (url: string) => void;
  onOpenInBrowser?: (() => void) | undefined;
  onCapture?: ((record: boolean) => void) | undefined;
  captureDisabled?: boolean | undefined;
  recording?: boolean | undefined;
  onPictureInPicture?: (() => void) | undefined;
  pictureInPicture?: boolean | undefined;
  pictureInPictureDisabled?: boolean | undefined;
  onPickElement?: (() => void) | undefined;
  pickActive?: boolean | undefined;
  pickDisabled?: boolean | undefined;
  pickDisabledReason?: string | undefined;
  trailingActions?: ReactNode;
  leadingActions?: ReactNode;
}

const NOOP = () => {};

export function PreviewChromeRow({
  url,
  loading,
  canGoBack,
  canGoForward,
  refreshDisabled,
  inputDisabled,
  urlInputRef: inputRef,
  onBack,
  onForward,
  onRefresh,
  onStopLoading,
  onSubmit,
  onOpenInBrowser,
  onCapture,
  captureDisabled,
  recording,
  onPictureInPicture,
  pictureInPicture,
  pictureInPictureDisabled,
  onPickElement,
  pickActive,
  pickDisabled,
  pickDisabledReason,
  trailingActions,
  leadingActions,
}: Props) {
  const gt = useGT();
  const [draft, setDraft] = useState(url);
  const [inputFocused, setInputFocused] = useState(false);

  const submit = (event?: FormEvent | KeyboardEvent) => {
    event?.preventDefault();
    const next = draft.trim();
    if (next.length === 0) return;
    onSubmit(next);
    inputRef.current?.blur();
  };

  return (
    <div className="relative">
      <form
        onSubmit={submit}
        className="flex h-10 min-h-10 shrink-0 items-center gap-1 border-b border-border/60 bg-background grain-md px-2 in-data-[preview-panel-mode=inline]:mb-3 in-data-[preview-panel-mode=inline]:h-7 in-data-[preview-panel-mode=inline]:min-h-7 in-data-[preview-panel-mode=inline]:border-b-transparent"
        data-surface-subheader
      >
        <div className="flex items-center gap-0.5" role="group" aria-label={gt("Navigation")}>
          <Tooltip content={gt("Back", { $context: "browser navigation" })}>
            <IconButton
              size="sm"
              icon={<ArrowLeft />}
              label={gt("Back", { $context: "browser navigation" })}
              title=""
              onClick={canGoBack ? onBack : NOOP}
              disabled={!canGoBack}
            />
          </Tooltip>
          <Tooltip content={gt("Forward", { $context: "browser navigation" })}>
            <IconButton
              size="sm"
              icon={<ArrowRight />}
              label={gt("Forward", { $context: "browser navigation" })}
              title=""
              onClick={canGoForward ? onForward : NOOP}
              disabled={!canGoForward}
            />
          </Tooltip>
          <Tooltip
            content={loading ? gt("Stop", { $context: "stop loading the page" }) : gt("Refresh")}
          >
            <IconButton
              size="sm"
              icon={<RefreshIcon refreshing={loading} />}
              label={loading ? gt("Stop", { $context: "stop loading the page" }) : gt("Refresh")}
              title=""
              onClick={refreshDisabled ? NOOP : loading ? onStopLoading : onRefresh}
              disabled={refreshDisabled}
            />
          </Tooltip>
        </div>

        {leadingActions}

        <TextField
          className="group/address flex-1"
          size="sm"
          ref={inputRef}
          value={inputFocused ? draft : url}
          onChange={(event) => setDraft(event.target.value)}
          onFocus={() => {
            setDraft(url);
            setInputFocused(true);
            queueMicrotask(() => inputRef.current?.select());
          }}
          onBlur={() => {
            setInputFocused(false);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) {
              // A trusted Enter would still submit the form implicitly.
              if (event.key === "Enter") event.preventDefault();
              return;
            }
            if (event.key === "Enter") submit(event);
            if (event.key === "Escape") {
              event.preventDefault();
              setDraft(url);
              inputRef.current?.blur();
            }
          }}
          placeholder={gt("Search or enter URL")}
          aria-label={gt("Search or enter URL")}
          data-workspace-focus-default
          spellCheck={false}
          disabled={inputDisabled}
          data-preview-url-input
          suffix={
            onOpenInBrowser && !inputFocused ? (
              <span className="pointer-events-none flex opacity-0 transition-opacity focus-within:pointer-events-auto focus-within:opacity-100 group-hover/address:pointer-events-auto group-hover/address:opacity-100">
                <Tooltip content={gt("Open in system browser")}>
                  <IconButton
                    size="sm"
                    icon={<ExternalLink />}
                    label={gt("Open in system browser")}
                    title=""
                    onClick={onOpenInBrowser}
                  />
                </Tooltip>
              </span>
            ) : undefined
          }
        />

        {onPickElement ? (
          <Tooltip
            content={
              pickDisabled && pickDisabledReason
                ? pickDisabledReason
                : pickActive
                  ? gt("Cancel annotation (Esc)")
                  : gt("Annotate elements, regions, and drawings")
            }
          >
            <IconButton
              size="sm"
              icon={<MousePointerClick />}
              label={pickActive ? gt("Cancel annotation") : gt("Annotate preview")}
              title=""
              pressed={pickActive ?? false}
              onClick={onPickElement}
              disabled={pickDisabled}
            />
          </Tooltip>
        ) : null}
        {onCapture ? (
          <Tooltip
            content={recording ? gt("Stop recording") : gt("Screenshot · Shift-click to record")}
          >
            <IconButton
              size="sm"
              variant={recording ? "secondary" : "ghost"}
              icon={
                <>
                  <Camera className={recording ? "text-destructive" : undefined} />
                  {recording ? (
                    <span className="absolute right-0.5 top-0.5 size-1.5 motion-safe:animate-status-pulse rounded-full bg-destructive" />
                  ) : null}
                </>
              }
              label={recording ? gt("Stop recording") : gt("Capture screenshot")}
              title=""
              onClick={(event) => onCapture(event.shiftKey)}
              disabled={captureDisabled}
            />
          </Tooltip>
        ) : null}
        {onPictureInPicture ? (
          <Tooltip
            content={
              pictureInPicture ? gt("Close floating preview") : gt("Float preview over chat")
            }
          >
            <IconButton
              size="sm"
              icon={<PictureInPicture2 />}
              label={
                pictureInPicture ? gt("Close floating preview") : gt("Float preview over chat")
              }
              title=""
              pressed={pictureInPicture ?? false}
              onClick={onPictureInPicture}
              disabled={pictureInPictureDisabled}
            />
          </Tooltip>
        ) : null}
        {trailingActions}
      </form>
      <div
        aria-hidden
        data-loading={loading}
        className="preview-loading-progress pointer-events-none absolute bottom-0 left-0 z-10 h-0.5 w-full origin-left rounded-r-full bg-primary"
        style={{ boxShadow: "0 0 6px 1px var(--color-ring)" }}
      />
    </div>
  );
}
