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

export interface AccessRevokeRequest {
  readonly title: string;
  readonly description: string;
  /** Approval for new Desk Connect devices is off, so the revoked device could sign straight back in. */
  readonly offerApproval: boolean;
  /** Resolves true once the access is gone; a failure is already reported. */
  readonly revoke: () => Promise<boolean>;
  /** Where focus goes once the revoked row has left its list; null when the invoking button stays. */
  readonly focusAfter: (() => HTMLElement | null) | null;
}

export function RevokeAccessDialog({
  request,
  onClose,
  requireApproval,
}: {
  readonly request: AccessRevokeRequest | null;
  readonly onClose: () => void;
  /** Saves the setting; resolves false when the save failed. */
  readonly requireApproval: () => Promise<boolean>;
}) {
  // The last request stays shown while the dialog animates closed.
  const [shown, setShown] = useState(request);
  const [turnOnApproval, setTurnOnApproval] = useState(true);
  const [busy, setBusy] = useState(false);
  const [revoked, setRevoked] = useState(false);
  if (request !== null && request !== shown) {
    setShown(request);
    setTurnOnApproval(true);
    setRevoked(false);
  }
  const focusAfter = shown?.focusAfter ?? null;

  const confirm = async () => {
    if (shown === null) return;
    setBusy(true);
    if (shown.offerApproval && turnOnApproval && !(await requireApproval())) {
      setBusy(false);
      return;
    }
    const done = await shown.revoke();
    setBusy(false);
    setRevoked(done);
    onClose();
  };

  return (
    <AlertDialog
      open={request !== null}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      {shown ? (
        <AlertDialogPopup
          finalFocus={revoked && focusAfter !== null ? () => focusAfter() ?? true : undefined}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{shown.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {shown.description}
              {shown.offerApproval ? (
                <>
                  {" "}
                  <T>
                    Approval for new devices is off, so a revoked device signed in to your Desk
                    Connect account can connect again on its own.
                  </T>
                </>
              ) : null}
            </AlertDialogDescription>
            {shown.offerApproval ? (
              <Checkbox
                className="mt-2"
                label={<T>Require approval for new devices</T>}
                description={<T>The device has to be approved here before it can connect again.</T>}
                checked={turnOnApproval}
                disabled={busy}
                onChange={(event) => setTurnOnApproval(event.target.checked)}
              />
            ) : null}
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
      ) : null}
    </AlertDialog>
  );
}
