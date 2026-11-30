import type { ServerSettings } from "@desk/contracts";
import type { ComponentProps } from "react";

import { Switch as DeskSwitch } from "../ui/switch";
import { Switch, type SwitchProps } from "../ui/switch-clean";
import { useSettingsScope } from "./SettingsScopeContext";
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
  const { targets } = useSettingsScope();
  // affectUI's switch has no mixed state. Only a scope over several targets can turn mixed, and it
  // keeps Desk's switch either way, since swapping the element on a toggle would drop focus.
  if (targets.length > 1) {
    return (
      <DeskSwitch
        mixed={mixed}
        checked={mixed ? false : checked}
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
