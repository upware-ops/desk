import type { DesktopPreviewColorScheme } from "@desk/contracts";
import { msg, useGT, useMessages } from "gt-react";
import { Minus, MoreVertical, Plus as PlusIcon, RotateCcw } from "lucide-react";

import { DropdownMenu, type DropdownMenuItem } from "~/components/ui/dropdown-menu-clean";
import { IconButton } from "~/components/ui/icon-button-clean";
import { Tooltip } from "~/components/ui/tooltip-clean";

const COLOR_SCHEME_OPTIONS: ReadonlyArray<{
  value: DesktopPreviewColorScheme;
  label: string;
}> = [
  { value: "system", label: msg("System", { $context: "color scheme" }) },
  { value: "light", label: msg("Light", { $context: "color scheme" }) },
  { value: "dark", label: msg("Dark", { $context: "color scheme" }) },
];

export interface PreviewMoreMenuActions {
  readonly hardReload: () => void;
  readonly setColorScheme: (colorScheme: DesktopPreviewColorScheme) => void;
  readonly zoomIn: () => void;
  readonly zoomOut: () => void;
  readonly resetZoom: () => void;
  readonly clearCookies: () => void;
  readonly clearCache: () => void;
  readonly openDevTools?: () => void;
  readonly toggleNativePictureInPicture?: () => void;
  readonly find?: () => void;
}

interface Props {
  enabled: boolean;
  actions: PreviewMoreMenuActions;
  zoomFactor: number;
  colorScheme: DesktopPreviewColorScheme;
  deviceToolbarVisible: boolean;
  onToggleDeviceToolbar: () => void;
  nativePictureInPicture: boolean;
  profileName: string | undefined;
  findShortcutLabel?: string | null;
  move?: { readonly label: string; readonly onMove: () => void };
}

export function PreviewMoreMenu({
  enabled,
  actions,
  zoomFactor,
  colorScheme,
  deviceToolbarVisible,
  onToggleDeviceToolbar,
  nativePictureInPicture,
  profileName,
  findShortcutLabel,
  move,
}: Props) {
  const gt = useGT();
  const m = useMessages();
  const zoomLabel = `${Math.round(zoomFactor * 100)}%`;
  const disabled = !enabled;

  const items: DropdownMenuItem[] = [];
  if (actions.find) {
    items.push({
      label: gt("Find on page"),
      ...(findShortcutLabel ? { shortcut: findShortcutLabel } : {}),
      disabled,
      onSelect: actions.find,
    });
  }
  items.push({ label: gt("Hard reload"), disabled, onSelect: actions.hardReload });
  if (actions.openDevTools) {
    items.push({ label: gt("Open DevTools"), disabled, onSelect: actions.openDevTools });
  }
  if (actions.toggleNativePictureInPicture) {
    items.push({
      label: nativePictureInPicture
        ? gt("Close separate preview window")
        : gt("Open separate preview window"),
      disabled,
      onSelect: actions.toggleNativePictureInPicture,
    });
  }
  if (move) items.push({ label: move.label, onSelect: move.onMove });
  items.push(
    {
      label: deviceToolbarVisible ? gt("Hide device toolbar") : gt("Show device toolbar"),
      disabled,
      onSelect: onToggleDeviceToolbar,
    },
    {
      label: gt("Appearance"),
      disabled,
      submenu: COLOR_SCHEME_OPTIONS.map((option) => ({
        label: m(option.label),
        checked: option.value === colorScheme,
        onSelect: () => actions.setColorScheme(option.value),
      })),
    },
    {
      label: gt("Zoom in"),
      icon: <PlusIcon />,
      divider: true,
      disabled,
      keepOpen: true,
      onSelect: actions.zoomIn,
    },
    {
      label: gt("Zoom out"),
      icon: <Minus />,
      disabled,
      keepOpen: true,
      onSelect: actions.zoomOut,
    },
    {
      label: gt("Reset zoom"),
      description: zoomLabel,
      icon: <RotateCcw />,
      disabled,
      keepOpen: true,
      onSelect: actions.resetZoom,
    },
    {
      label: gt("Clear cookies"),
      ...(profileName ? { description: gt("Profile: {profileName}", { profileName }) } : {}),
      divider: true,
      onSelect: actions.clearCookies,
    },
    { label: gt("Clear cache"), onSelect: actions.clearCache },
  );

  return (
    <DropdownMenu
      align="end"
      items={items}
      // oxlint-disable-next-line react/no-unstable-nested-components -- DropdownMenu calls trigger as a render function
      trigger={({ triggerProps }) => (
        <Tooltip content={gt("More", { $context: "more actions menu" })}>
          <IconButton
            {...triggerProps}
            size="sm"
            icon={<MoreVertical />}
            label={gt("Preview menu")}
            title=""
          />
        </Tooltip>
      )}
    />
  );
}
