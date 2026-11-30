import { AuthMcpClientAccess } from "@desk/contracts";
import { T, useGT, useMessages } from "gt-react";

import { accessConfig } from "../auth/ConnectAgentSurface";
import { Select } from "../ui/select-clean";

/** What agents here may do in an environment being linked, with what that does not allow. */
export function LinkAccessPicker({
  value,
  onChange,
  disabled = false,
}: {
  readonly value: AuthMcpClientAccess;
  readonly onChange: (access: AuthMcpClientAccess) => void;
  readonly disabled?: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const selected = accessConfig[value];
  return (
    <Select
      label={gt("What agents here may do there")}
      hint={
        <>
          {m(selected.description)}{" "}
          <T>
            An agent never gets more access there than its own mode here. Below full access, it can
            change only threads this link started, not that machine's own threads, projects or
            settings.
          </T>
        </>
      }
      value={value}
      disabled={disabled}
      options={AuthMcpClientAccess.literals.map((option) => {
        const { label, description, icon: Icon } = accessConfig[option];
        return {
          value: option,
          label: m(label),
          description: m(description),
          icon: <Icon aria-hidden />,
        };
      })}
      onChange={(next) => {
        const access = AuthMcpClientAccess.literals.find((option) => option === next);
        if (access) onChange(access);
      }}
    />
  );
}
