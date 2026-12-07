import { T, useGT } from "gt-react";
import { CircleCheckIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Badge } from "../ui/badge-clean";
import { Button } from "../ui/button-clean";

export interface PermissionItem {
  id: string;
  icon: ReactNode;
  title: string;
  description: string;
  granted: boolean;
  onAllow: () => void;
}

export function PermissionChecklist({
  permissions,
  busy = false,
}: {
  permissions: readonly PermissionItem[];
  busy?: boolean;
}) {
  return (
    <div className="space-y-2">
      {permissions.map((permission) => (
        <div key={permission.id} className="flex items-center gap-3 rounded-lg border px-3 py-2">
          {permission.icon}
          <div className="min-w-0 flex-1">
            <p className="font-medium">{permission.title}</p>
            <p className="text-xs text-muted-foreground">{permission.description}</p>
          </div>
          {permission.granted ? (
            <Badge role="status" tone="success" icon={<CircleCheckIcon />}>
              <T context="permission status">Allowed</T>
            </Badge>
          ) : (
            <Button size="sm" variant="secondary" disabled={busy} onClick={permission.onAllow}>
              <T context="verb, grant a permission">Allow</T>
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}

export function PermissionContinueButton({
  ready,
  busy = false,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, "disabled"> & { ready: boolean; busy?: boolean }) {
  const gt = useGT();
  return (
    <Button {...props} disabled={!ready || busy}>
      {children ?? gt("Continue")}
    </Button>
  );
}
