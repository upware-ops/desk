import type { ServerSettings } from "@desk/contracts";
import type { ComponentProps } from "react";

import { Switch as DeskSwitch } from "../ui/switch";
import { Switch, type SwitchProps } from "../ui/switch-clean";
import { useScopedSettingsMixed } from "./useScopedSettings";

export function MixedSwitch({
  mixed,
  checked,
  onCheckedChange,
  ...props
}: Omit<SwitchProps, "checked" | "onChange"> & {
  mixed: boolean;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  // affectUI's switch has no mixed state, so a value that differs across environments keeps Desk's.
  if (mixed) {
    return (
      <DeskSwitch
        mixed
        checked={false}
        aria-label={props["aria-label"]}
        disabled={props.disabled}
        onCheckedChange={onCheckedChange}
      />
    );
  }
  return (
    <Switch
      {...props}
      checked={checked}
      onChange={(event) => onCheckedChange(event.target.checked)}
    />
  );
}

export function ScopedSwitch({
  settingKeys,
  ...props
}: Omit<ComponentProps<typeof MixedSwitch>, "mixed"> & {
  settingKeys: readonly (keyof ServerSettings)[];
}) {
  const mixed = useScopedSettingsMixed(settingKeys);
  return <MixedSwitch {...props} mixed={mixed} />;
}
