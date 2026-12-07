import { thrownErrorMessage } from "@desk/client-runtime/errors";
import type { AuthConnectDevice, AuthConnectDeviceRequest, EnvironmentId } from "@desk/contracts";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@desk/client-runtime/state/runtime";
import * as DateTime from "effect/DateTime";
import { msg, T, useGT, useMessages, Var } from "gt-react";
import { useId, useState } from "react";

import type { ServerPairingLinkRecord } from "~/environments/primary";
import { authEnvironment } from "~/state/auth";
import { m } from "~/i18n/messages";
import { tickTextContent } from "~/lib/tickTextContent";
import { useAtomCommand } from "~/state/use-atom-command";
import { formatExpiresInLabel } from "../../timestampFormat";
import { Button } from "../ui/button-clean";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { AccessList } from "./AccessList";
import {
  connectDeviceType,
  describeConnectDeviceClient,
  formatAccessTimestamp,
  trustedConnectDeviceName,
} from "./ConnectionsSettings.logic";

function reportFailure(title: string, result: Parameters<typeof isAtomCommandInterrupted>[0]) {
  if (result._tag !== "Failure" || isAtomCommandInterrupted(result)) return;
  const error = squashAtomCommandFailure(result);
  toastManager.add(
    stackedThreadToast({
      type: "error",
      title,
      description:
        error instanceof Error
          ? (thrownErrorMessage(error, m) ?? error.message)
          : m(msg("An error occurred.")),
    }),
  );
}

export function ConnectDeviceRequestItem({
  environmentId,
  link,
  connectRequest,
  canWrite,
}: {
  readonly environmentId: EnvironmentId;
  readonly link: ServerPairingLinkRecord;
  readonly connectRequest: AuthConnectDeviceRequest;
  readonly canWrite: boolean;
}) {
  const gt = useGT();
  const resolve = useMessages();
  const nameId = useId();
  const approve = useAtomCommand(authEnvironment.approveConnectDevice, { reportFailure: false });
  const deny = useAtomCommand(authEnvironment.revokePairingLink, { reportFailure: false });
  const [busy, setBusy] = useState(false);
  const expiresAt = link.expiresAt;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    await action();
    setBusy(false);
  };

  return (
    <AccessList.Item>
      <AccessList.Row>
        <AccessList.Icon>
          <AccessList.DeviceIcon deviceType={connectDeviceType(connectRequest)} />
        </AccessList.Icon>
        <AccessList.Body>
          <AccessList.Heading>
            <AccessList.Name id={nameId} className="font-mono tabular-nums">
              {connectRequest.verificationCode}
            </AccessList.Name>
          </AccessList.Heading>
          <AccessList.Description>
            <span
              ref={tickTextContent(
                (nowMs) => formatExpiresInLabel(expiresAt, nowMs, resolve),
                true,
              )}
              className="tabular-nums"
            />
          </AccessList.Description>
          <AccessList.Note>
            <T>
              <Var>{describeConnectDeviceClient(connectRequest, resolve)}</Var>. Approve only if the
              device in front of you shows this code.
            </T>
          </AccessList.Note>
        </AccessList.Body>
        <AccessList.Actions>
          <Button
            disabled={!canWrite || busy}
            onClick={() =>
              void run(async () =>
                reportFailure(
                  gt("Could not deny the device"),
                  await deny({ environmentId, input: { id: link.id } }),
                ),
              )
            }
            aria-describedby={nameId}
            variant="destructive"
            size="sm"
          >
            <T>Deny</T>
          </Button>
          <Button
            disabled={!canWrite || busy}
            onClick={() =>
              void run(async () =>
                reportFailure(
                  gt("Could not approve the device"),
                  await approve({ environmentId, input: { pairingLinkId: link.id } }),
                ),
              )
            }
            aria-describedby={nameId}
            size="sm"
          >
            {busy ? gt("Saving…") : gt("Approve")}
          </Button>
        </AccessList.Actions>
      </AccessList.Row>
    </AccessList.Item>
  );
}

export function TrustedConnectDeviceItem({
  device,
  canWrite,
  revoking,
  onRevoke,
}: {
  readonly device: AuthConnectDevice;
  readonly canWrite: boolean;
  readonly revoking: boolean;
  readonly onRevoke: (device: AuthConnectDevice) => void;
}) {
  const gt = useGT();
  const nameId = useId();
  const name = trustedConnectDeviceName(device);

  return (
    <AccessList.Item>
      <AccessList.Row>
        <AccessList.Icon>
          <AccessList.DeviceIcon deviceType={connectDeviceType(device)} />
        </AccessList.Icon>
        <AccessList.Body>
          <AccessList.Heading>
            <AccessList.Name id={nameId}>{name}</AccessList.Name>
          </AccessList.Heading>
          <AccessList.Description>
            {name === device.verificationCode ? null : (
              <>
                <span className="font-mono tabular-nums">{device.verificationCode}</span>
                <AccessList.Separator />
              </>
            )}
            <T>
              Trusted since{" "}
              <Var>{formatAccessTimestamp(DateTime.formatIso(device.approvedAt))}</Var>
            </T>
          </AccessList.Description>
        </AccessList.Body>
        <AccessList.Actions>
          <Button
            disabled={!canWrite || revoking}
            onClick={() => onRevoke(device)}
            aria-describedby={nameId}
            variant="destructive"
            size="sm"
          >
            {revoking ? gt("Revoking…") : gt("Revoke")}
          </Button>
        </AccessList.Actions>
      </AccessList.Row>
    </AccessList.Item>
  );
}
