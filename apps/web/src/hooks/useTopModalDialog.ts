import { useSyncExternalStore } from "react";

let openModalDialogs: HTMLDialogElement[] = [];
const listeners = new Set<() => void>();
let observer: MutationObserver | null = null;

function isOpenModal(dialog: HTMLDialogElement) {
  return dialog.isConnected && dialog.matches(":modal");
}

function trackModalDialogs(records: MutationRecord[]) {
  for (const { target } of records) {
    if (!(target instanceof HTMLDialogElement)) continue;
    openModalDialogs = openModalDialogs.filter((dialog) => dialog !== target);
    if (isOpenModal(target)) openModalDialogs.push(target);
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    openModalDialogs = Array.from(document.querySelectorAll<HTMLDialogElement>("dialog:modal"));
    observer = new MutationObserver(trackModalDialogs);
    observer.observe(document.documentElement, { subtree: true, attributeFilter: ["open"] });
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) observer?.disconnect();
  };
}

function getTopModalDialog() {
  openModalDialogs = openModalDialogs.filter(isOpenModal);
  return openModalDialogs.at(-1) ?? null;
}

/**
 * The most recently opened modal dialog still open, or null. The browser makes everything outside
 * it inert, even a layer painted above it, so a portal that must stay usable renders inside it.
 */
export function useTopModalDialog() {
  return useSyncExternalStore(subscribe, getTopModalDialog);
}
