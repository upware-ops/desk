import type { SnapShotShortcut } from "@desk/contracts";
import { snapShotShortcutKeyLabels } from "../../lib/snapShotShortcut";
import { Kbd } from "../ui/kbd-clean";

export function SnapShotShortcutKeys({
  shortcut,
  platform = navigator.platform,
}: {
  shortcut: SnapShotShortcut;
  platform?: string;
}) {
  const seenLabels = new Map<string, number>();
  return (
    <span className="inline-flex items-center gap-1">
      {snapShotShortcutKeyLabels(shortcut, platform).map((label) => {
        const seen = seenLabels.get(label) ?? 0;
        seenLabels.set(label, seen + 1);
        return (
          <Kbd aria-hidden key={`${label}-${seen}`}>
            {label}
          </Kbd>
        );
      })}
    </span>
  );
}
