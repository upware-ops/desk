import { T } from "gt-react";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { Button } from "../ui/button-clean";
import { Checkbox } from "../ui/checkbox-clean";
import { Spinner } from "../ui/spinner";

export interface ConnectDeviceRevokeRequest {
  readonly title: string;
  /** Revokes the device; resolves once the attempt finished, failed or not. */
  readonly revoke: () => Promise<void>;
}

/**
 * With approval off, a revoked Desk Connect device signs straight back in, so revoking offers to
 * turn approval on first.
 */
export function RevokeConnectDeviceDialog({
  request,
  onClose,
  requireApproval,
}: {
  readonly request: ConnectDeviceRevokeRequest | null;
  readonly onClose: () => void;
  /** Saves the setting; resolves false when the save failed. */
  readonly requireApproval: () => Promise<boolean>;
}) {
  return (
    <AlertDialog
      open={request !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {request ? (
        <RevokeConnectDeviceDialogPopup
          key={request.title}
          request={request}
          onClose={onClose}
          requireApproval={requireApproval}
        />
      ) : null}
    </AlertDialog>
  );
}

function RevokeConnectDeviceDialogPopup({
  request,
  onClose,
  requireApproval,
}: {
  readonly request: ConnectDeviceRevokeRequest;
  readonly onClose: () => void;
  readonly requireApproval: () => Promise<boolean>;
}) {
  const [turnOnApproval, setTurnOnApproval] = useState(true);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    if (turnOnApproval && !(await requireApproval())) {
      setBusy(false);
      return;
    }
    await request.revoke();
    setBusy(false);
    onClose();
  };

  return (
    <AlertDialogPopup>
      <AlertDialogHeader>
        <AlertDialogTitle>{request.title}</AlertDialogTitle>
        <AlertDialogDescription>
          <T>
            Approval for new devices is off, so a revoked device signed in to your Desk Connect
            account can connect again on its own.
          </T>
        </AlertDialogDescription>
        <Checkbox
          className="mt-2"
          label={<T>Require approval for new devices</T>}
          description={<T>The device has to be approved here before it can connect again.</T>}
          checked={turnOnApproval}
          disabled={busy}
          onChange={(event) => setTurnOnApproval(event.target.checked)}
        />
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogClose
          disabled={busy}
          render={<Button disabled={busy} variant="secondary" size="lg" />}
        >
          <T>Cancel</T>
        </AlertDialogClose>
        <Button
          disabled={busy}
          onClick={() => void confirm()}
          variant="destructive"
          size="lg"
          icon={busy ? <Spinner size="sm" /> : undefined}
        >
          <T>Revoke</T>
        </Button>
      </AlertDialogFooter>
    </AlertDialogPopup>
  );
}
