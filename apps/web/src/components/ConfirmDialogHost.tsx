import { msg, T, useMessages } from "gt-react";
import { useEffect, useSyncExternalStore } from "react";

import {
  completeConfirmDialogClose,
  readConfirmDialogState,
  respondToConfirmDialog,
  subscribeConfirmDialogHost,
} from "../confirmDialog";
import { Button } from "./ui/button-clean";
import { Dialog } from "./ui/dialog-clean";
import type { MessageResolver } from "../i18n/messages";

type ConfirmationCopy = {
  readonly title: string;
  readonly description: string | null;
};

// LocalApi.confirm takes one string; translated questions may end in a full-width mark.
const QUESTION_MARK = /[?？]/;

function resolveConfirmDialogCopy(message: string, resolve: MessageResolver): ConfirmationCopy {
  const normalizedMessage = message.trim();
  const lines = normalizedMessage.split("\n");
  const questionLineIndex = lines.findIndex((line) => QUESTION_MARK.test(line.trim().slice(-1)));

  if (questionLineIndex >= 0) {
    const title = lines[questionLineIndex]!.trim();
    const description = lines
      .filter((_, index) => index !== questionLineIndex)
      .join("\n")
      .trim();
    return { title, description: description || null };
  }

  const questionMarkIndex = normalizedMessage.search(QUESTION_MARK);
  if (questionMarkIndex >= 0) {
    return {
      title: normalizedMessage.slice(0, questionMarkIndex + 1).trim(),
      description: normalizedMessage.slice(questionMarkIndex + 1).trim() || null,
    };
  }

  return {
    title: resolve(msg("Confirm action")),
    description: normalizedMessage || resolve(msg("This action requires your confirmation.")),
  };
}

function CloseCompleteSignal() {
  // oxlint-disable-next-line desk/no-unreasoned-state-sync -- dialog-clean has no close-complete callback; its footer unmounts when the exit animation ends, which releases the next queued confirmation
  useEffect(() => completeConfirmDialogClose, []);
  return null;
}

export function ConfirmDialogHost() {
  const m = useMessages();
  const state = useSyncExternalStore(
    subscribeConfirmDialogHost,
    readConfirmDialogState,
    readConfirmDialogState,
  );

  const copy = resolveConfirmDialogCopy(state.status === "idle" ? "" : state.message, m);
  const confirmVariant = state.status === "idle" ? "default" : state.variant;
  const focusConfirm = state.status !== "idle" && state.initialFocus === "confirm";
  const onCancel = () => respondToConfirmDialog(false);
  const onConfirm = () => respondToConfirmDialog(true);

  return (
    <Dialog
      role="alertdialog"
      size="sm"
      closeButton={false}
      closeOnBackdrop={false}
      open={state.status === "confirming"}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
      title={copy.title}
      description={
        copy.description ? <span className="whitespace-pre-line">{copy.description}</span> : null
      }
      footer={
        <>
          <CloseCompleteSignal />
          <Button variant="secondary" onClick={onCancel}>
            <T>Cancel</T>
          </Button>
          <Button
            variant={confirmVariant === "destructive" ? "destructive" : "primary"}
            data-autofocus={(focusConfirm && confirmVariant === "default") || undefined}
            onClick={onConfirm}
          >
            <T>Confirm</T>
          </Button>
        </>
      }
    />
  );
}
