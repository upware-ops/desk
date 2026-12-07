import { deadlineStore } from "@desk/client-runtime/clock";
import { thrownErrorMessage } from "@desk/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@desk/client-runtime/state/runtime";
import {
  AuthAccessReadScope,
  AuthAccessWriteScope,
  type AdvertisedEndpoint,
  type AuthConnectDevice,
  type AuthPairingCredentialResult,
  type EnvironmentId,
} from "@desk/contracts";
import { sessionPermissionsUnavailableMessage } from "@desk/shared/authScopeOptions";
import { T, useGT, useMessages } from "gt-react";
import { useId, useRef, useState } from "react";

import type { ServerClientSessionRecord, ServerPairingLinkRecord } from "~/environments/primary";
import { useDeadlinePassed } from "~/hooks/useDeadline";
import { useEnvironmentDisconnectDelay } from "~/hooks/useEnvironmentDisconnectDelay";
import { useUpdateEnvironmentSettings } from "~/hooks/useSettings";
import { m as resolveMessage } from "~/i18n/messages";
import { authEnvironment } from "~/state/auth";
import { useEnvironment } from "~/state/environments";
import { useEnvironmentQuery } from "~/state/query";
import {
  readEnvironmentScope,
  useEnvironmentScope,
  useEnvironmentScopeDenied,
  useEnvironmentSessionState,
} from "~/state/session";
import { useAtomCommand } from "~/state/use-atom-command";
import { ScrollArea } from "../ui/scroll-area";
import { Loading, Skeleton } from "../ui/skeleton-clean";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { AccessList } from "./AccessList";
import {
  AuthorizedClientsHeaderAction,
  ConnectedClientListRow,
  PairingLinkListRow,
} from "./AuthorizedClientsSettings";
import {
  ConnectDeviceRequestItem,
  TrustedConnectDeviceItem,
} from "./ConnectDeviceApprovalSettings";
import {
  clientSessionName,
  CLOUD_CONNECT_SESSION_SUBJECT,
  sortDesktopClientSessions,
  sortDesktopPairingLinks,
  toDesktopClientSessionRecord,
  toDesktopPairingLinkRecord,
  trustedConnectDeviceName,
} from "./ConnectionsSettings.logic";
import { type AccessRevokeRequest, RevokeAccessDialog } from "./RevokeAccessDialog";
import { SettingsSection } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";

const EMPTY_PAIRING_LINKS: ReadonlyArray<ServerPairingLinkRecord> = [];
const SKELETON_NAME_WIDTHS = [168, 120];

/** The server keeps expired links in the access stream, so they drop out here as each expires. */
function useUnexpiredLinks(links: ReadonlyArray<ServerPairingLinkRecord>) {
  const [clockMs, setClockMs] = useState(() => Date.now());
  const expiries: number[] = [];
  let nextExpiry: number | null = null;
  for (const link of links) {
    const expiresAt = Date.parse(link.expiresAt);
    if (!(expiresAt > clockMs)) continue;
    expiries.push(expiresAt);
    if (nextExpiry === null || expiresAt < nextExpiry) nextExpiry = expiresAt;
  }
  const expired = useDeadlinePassed(nextExpiry);
  let nowMs = clockMs;
  if (expired && nextExpiry !== null) {
    // Jump past every expiry that already passed, as across a laptop sleep; stepping one per render
    // could hit React's limit on nested updates.
    nowMs = nextExpiry;
    for (const expiresAt of expiries) {
      if (expiresAt > nowMs && deadlineStore(expiresAt).getSnapshot()) nowMs = expiresAt;
    }
    setClockMs(nowMs);
  }
  return links.filter((link) => Date.parse(link.expiresAt) > nowMs);
}

export function WhoHasAccess({
  environmentId,
  servedByEnvironment,
  endpointUrl,
  endpoints,
  defaultEndpointKey,
}: {
  readonly environmentId: EnvironmentId;
  /** This page is served by that environment, so pairing URLs may use this origin. */
  readonly servedByEnvironment: boolean;
  readonly endpointUrl: string | null | undefined;
  readonly endpoints: ReadonlyArray<AdvertisedEndpoint>;
  readonly defaultEndpointKey: string | null;
}) {
  const searchableSetting = useSearchableSetting();
  const gt = useGT();
  const m = useMessages();
  const requestsHeadingId = useId();
  const linksHeadingId = useId();
  const clientsHeadingId = useId();
  const devicesHeadingId = useId();
  const linksHeadingRef = useRef<HTMLHeadingElement>(null);
  const clientsHeadingRef = useRef<HTMLHeadingElement>(null);
  const devicesHeadingRef = useRef<HTMLHeadingElement>(null);
  const [createdPairingCredentials, setCreatedPairingCredentials] = useState<
    ReadonlyMap<string, string>
  >(() => new Map());
  const [newestPairingLinkId, setNewestPairingLinkId] = useState<string | null>(null);
  const [revokingPairingLinkId, setRevokingPairingLinkId] = useState<string | null>(null);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [revokingDeviceThumbprint, setRevokingDeviceThumbprint] = useState<string | null>(null);
  const [isRevokingOthers, setIsRevokingOthers] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<AccessRevokeRequest | null>(null);
  const revokePairingLink = useAtomCommand(authEnvironment.revokePairingLink, {
    reportFailure: false,
  });
  const revokeClient = useAtomCommand(authEnvironment.revokeClient, { reportFailure: false });
  const revokeOtherClients = useAtomCommand(authEnvironment.revokeOtherClients, {
    reportFailure: false,
  });
  const revokeConnectDevice = useAtomCommand(authEnvironment.revokeConnectDevice, {
    reportFailure: false,
  });
  const updateSettings = useUpdateEnvironmentSettings(environmentId);

  const environment = useEnvironment(environmentId);
  const session = useEnvironmentSessionState(environmentId);
  const canRead = useEnvironmentScope(environmentId, AuthAccessReadScope);
  const canWrite = useEnvironmentScope(environmentId, AuthAccessWriteScope);
  const readDenied = useEnvironmentScopeDenied(environmentId, AuthAccessReadScope);
  const writeDenied = useEnvironmentScopeDenied(environmentId, AuthAccessWriteScope);
  const connected = environment?.connection.phase === "connected";
  const disconnectHeld = useEnvironmentDisconnectDelay(connected ? null : environmentId);
  const access = useEnvironmentQuery(
    canRead ? authEnvironment.accessChanges({ environmentId, input: null }) : null,
    m,
  );

  const snapshot = access.data?.type === "snapshot" ? access.data.payload : null;
  const sessions =
    snapshot === null
      ? []
      : sortDesktopClientSessions(snapshot.clientSessions.map(toDesktopClientSessionRecord));
  const devices = snapshot?.connectDevices ?? [];
  const delegatableScopes = session.data?.authenticated
    ? (session.data.permissions ?? session.data.scopes ?? [])
    : [];
  const pairingLinks = useUnexpiredLinks(
    snapshot === null
      ? EMPTY_PAIRING_LINKS
      : sortDesktopPairingLinks(snapshot.pairingLinks.map(toDesktopPairingLinkRecord)),
  );
  const requests = pairingLinks.flatMap((link) =>
    link.connectDeviceRequest === undefined
      ? []
      : [{ link, connectRequest: link.connectDeviceRequest }],
  );
  const links = pairingLinks.filter((link) => link.connectDeviceRequest === undefined);

  const handlePairingLinkCreated = (created: AuthPairingCredentialResult) => {
    setCreatedPairingCredentials((current) => new Map(current).set(created.id, created.credential));
    setNewestPairingLinkId(created.id);
  };

  const reportFailure = (
    result: Parameters<typeof isAtomCommandInterrupted>[0],
    title: string,
    fallback: string,
  ) => {
    if (result._tag !== "Failure" || isAtomCommandInterrupted(result)) return;
    const error = squashAtomCommandFailure(result);
    const message =
      error instanceof Error
        ? (thrownErrorMessage(error, resolveMessage) ?? error.message)
        : fallback;
    setMutationError(message);
    toastManager.add(stackedThreadToast({ type: "error", title, description: message }));
  };

  const revokeLink = async (id: string) => {
    if (!readEnvironmentScope(environmentId, AuthAccessWriteScope)) return false;
    setRevokingPairingLinkId(id);
    setMutationError(null);
    const result = await revokePairingLink({ environmentId, input: { id } });
    reportFailure(
      result,
      gt("Could not revoke pairing link"),
      gt("Failed to revoke pairing link."),
    );
    setRevokingPairingLinkId(null);
    return result._tag === "Success";
  };

  const revokeSession = async (sessionId: ServerClientSessionRecord["sessionId"]) => {
    if (!readEnvironmentScope(environmentId, AuthAccessWriteScope)) return false;
    setRevokingSessionId(sessionId);
    setMutationError(null);
    const result = await revokeClient({ environmentId, input: { sessionId } });
    reportFailure(
      result,
      gt("Could not revoke client access"),
      gt("Failed to revoke client access."),
    );
    setRevokingSessionId(null);
    return result._tag === "Success";
  };

  const revokeOthers = async () => {
    if (!readEnvironmentScope(environmentId, AuthAccessWriteScope)) return false;
    setIsRevokingOthers(true);
    setMutationError(null);
    const result = await revokeOtherClients({ environmentId, input: null });
    if (result._tag === "Success") {
      toastManager.add({
        type: "success",
        title:
          result.value === 1
            ? gt("Revoked 1 other client")
            : gt("{count, plural, other {Revoked {count} clients}}", { count: result.value }),
        description: gt("Other paired clients will need a new pairing link before reconnecting."),
      });
    }
    reportFailure(
      result,
      gt("Could not revoke other clients"),
      gt("Failed to revoke other clients."),
    );
    setIsRevokingOthers(false);
    return result._tag === "Success";
  };

  const revokeDevice = async (device: AuthConnectDevice) => {
    setRevokingDeviceThumbprint(device.proofKeyThumbprint);
    setMutationError(null);
    const result = await revokeConnectDevice({
      environmentId,
      input: { proofKeyThumbprint: device.proofKeyThumbprint },
    });
    reportFailure(result, gt("Could not revoke the device"), gt("An error occurred."));
    setRevokingDeviceThumbprint(null);
    return result._tag === "Success";
  };

  const approvalSetting = environment?.serverConfig?.settings.requireConnectDeviceApproval;
  // With approval off a revoked Desk Connect device signs straight back in, so the dialog offers to
  // turn approval on. Older servers have no such setting.
  const offerApproval = approvalSetting === false && canWrite;
  const describeConnectRevoke = (name: string) =>
    approvalSetting === true
      ? gt(
          "{name} loses access right away and has to be approved here before it can connect again.",
          { name },
        )
      : gt("{name} loses access right away.", { name });
  const requireConnectApproval = () =>
    new Promise<boolean>((resolve) =>
      updateSettings(
        { requireConnectDeviceApproval: true },
        { onSaved: () => resolve(true), onFailed: () => resolve(false) },
      ),
    );
  const requestRevokeLink = (pairingLink: ServerPairingLinkRecord) =>
    setPendingRevoke({
      title:
        pairingLink.label === undefined
          ? gt("Revoke this pairing link?")
          : gt("Revoke {name}?", { name: pairingLink.label }),
      description: gt("This link stops working right away."),
      offerApproval: false,
      revoke: () => revokeLink(pairingLink.id),
      focusAfter: () => linksHeadingRef.current,
    });
  const requestRevokeSession = (clientSession: ServerClientSessionRecord) => {
    const name = clientSessionName(clientSession);
    const isDeskConnect = clientSession.subject === CLOUD_CONNECT_SESSION_SUBJECT;
    setPendingRevoke({
      title: gt("Revoke {name}?", { name }),
      description: isDeskConnect
        ? describeConnectRevoke(name)
        : gt("{name} loses access right away.", { name }),
      offerApproval: isDeskConnect && offerApproval,
      revoke: () => revokeSession(clientSession.sessionId),
      focusAfter: () => clientsHeadingRef.current,
    });
  };
  const requestRevokeDevice = (device: AuthConnectDevice) => {
    const name = trustedConnectDeviceName(device);
    const othersRemain = devices.length > 1;
    setPendingRevoke({
      title: gt("Revoke {name}?", { name }),
      description: describeConnectRevoke(name),
      offerApproval,
      revoke: () => revokeDevice(device),
      focusAfter: () => (othersRemain ? devicesHeadingRef.current : clientsHeadingRef.current),
    });
  };
  const requestRevokeOthers = () => {
    const revokesConnectDevices =
      devices.length > 0 ||
      sessions.some(
        (clientSession) =>
          !clientSession.current && clientSession.subject === CLOUD_CONNECT_SESSION_SUBJECT,
      );
    setPendingRevoke({
      title: gt("Revoke all other clients?"),
      description: gt(
        "Every other client loses access right away, and unused pairing links stop working.",
      ),
      offerApproval: revokesConnectDevices && offerApproval,
      revoke: revokeOthers,
      focusAfter: () => clientsHeadingRef.current,
    });
  };

  if (readDenied && writeDenied) return null;

  const loading = (
    <AccessList.Group>
      <AccessList.Header>
        <AccessList.Title>{gt("Authorized clients")}</AccessList.Title>
      </AccessList.Header>
      <Loading label={gt("Loading authorized clients")}>
        <AccessList.Items aria-hidden>
          {SKELETON_NAME_WIDTHS.map((width) => (
            <AccessList.Item key={width}>
              <AccessList.Row>
                <Skeleton width={32} height={32} radius={8} />
                <span className="block min-w-0 space-y-0.5">
                  <Skeleton line={20} width={width} height={10} />
                  <Skeleton line={16} width={width + 64} height={8} />
                </span>
              </AccessList.Row>
            </AccessList.Item>
          ))}
        </AccessList.Items>
      </Loading>
    </AccessList.Group>
  );

  const errorMessage = mutationError ?? access.error;
  const lists = (
    <>
      {errorMessage ? (
        <AccessList.Message className="text-destructive">{errorMessage}</AccessList.Message>
      ) : null}
      {requests.length > 0 ? (
        <AccessList.Group>
          <AccessList.Header>
            <AccessList.Title id={requestsHeadingId}>
              {gt("Waiting for approval", {
                $context: "heading over Desk Connect devices that wait for this machine's approval",
              })}
            </AccessList.Title>
            <AccessList.Count>{requests.length}</AccessList.Count>
          </AccessList.Header>
          <AccessList.Items aria-labelledby={requestsHeadingId}>
            {requests.map(({ link, connectRequest }) => (
              <ConnectDeviceRequestItem
                key={link.id}
                environmentId={environmentId}
                link={link}
                connectRequest={connectRequest}
                canWrite={canWrite}
              />
            ))}
          </AccessList.Items>
        </AccessList.Group>
      ) : null}
      <AccessList.Group>
        <AccessList.Header>
          <AccessList.Title id={linksHeadingId} ref={linksHeadingRef}>
            {gt("Pairing links")}
          </AccessList.Title>
          {links.length > 0 ? <AccessList.Count>{links.length}</AccessList.Count> : null}
        </AccessList.Header>
        {links.length > 0 ? (
          <AccessList.Items aria-labelledby={linksHeadingId}>
            {links.map((link) => (
              <PairingLinkListRow
                key={link.id}
                pairingLink={link}
                credential={createdPairingCredentials.get(link.id)}
                defaultShareOpen={link.id === newestPairingLinkId}
                servedByEnvironment={servedByEnvironment}
                endpointUrl={endpointUrl}
                endpoints={endpoints}
                defaultEndpointKey={defaultEndpointKey}
                revoking={revokingPairingLinkId === link.id}
                canRevoke={canWrite}
                onRevoke={requestRevokeLink}
              />
            ))}
          </AccessList.Items>
        ) : (
          <AccessList.Empty>{gt("No pairing links.")}</AccessList.Empty>
        )}
      </AccessList.Group>
      <AccessList.Group>
        <AccessList.Header>
          <AccessList.Title id={clientsHeadingId} ref={clientsHeadingRef}>
            {gt("Authorized clients")}
          </AccessList.Title>
          <AccessList.Count>{sessions.length}</AccessList.Count>
        </AccessList.Header>
        <ScrollArea
          scrollFade
          chainVerticalScroll
          className="max-h-[22.5rem]"
          data-testid="authorized-clients-scroll-area"
        >
          <AccessList.Items aria-labelledby={clientsHeadingId}>
            {sessions.map((clientSession) => (
              <ConnectedClientListRow
                key={clientSession.sessionId}
                clientSession={clientSession}
                revoking={revokingSessionId === clientSession.sessionId}
                canRevoke={canWrite}
                onRevoke={requestRevokeSession}
              />
            ))}
          </AccessList.Items>
        </ScrollArea>
      </AccessList.Group>
      {devices.length > 0 ? (
        <AccessList.Group id="connect-devices">
          <AccessList.Header>
            <AccessList.Title id={devicesHeadingId} ref={devicesHeadingRef}>
              {gt("Desk Connect devices")}
            </AccessList.Title>
            <AccessList.Count>{devices.length}</AccessList.Count>
          </AccessList.Header>
          <AccessList.Items aria-labelledby={devicesHeadingId}>
            {devices.map((device) => (
              <TrustedConnectDeviceItem
                key={device.proofKeyThumbprint}
                device={device}
                canWrite={canWrite}
                revoking={revokingDeviceThumbprint === device.proofKeyThumbprint}
                onRevoke={requestRevokeDevice}
              />
            ))}
          </AccessList.Items>
        </AccessList.Group>
      ) : null}
    </>
  );

  const content =
    !connected && (snapshot === null || disconnectHeld) ? (
      <AccessList.Message>
        {environment === null
          ? gt("Connect to this machine to see who has access.")
          : gt("Connect to {environment} to see who has access.", {
              environment: environment.label,
            })}
      </AccessList.Message>
    ) : canRead ? (
      snapshot !== null ? (
        lists
      ) : access.error === null ? (
        loading
      ) : (
        <AccessList.Message className="text-destructive">{access.error}</AccessList.Message>
      )
    ) : canWrite ? (
      <AccessList.Message>
        <T>This connection can create access links but cannot view authorized clients.</T>
      </AccessList.Message>
    ) : session.hasError ? (
      <AccessList.Message>
        {sessionPermissionsUnavailableMessage(
          { connected: true, failed: true, rejected: false },
          m,
        )}
      </AccessList.Message>
    ) : (
      loading
    );

  return (
    <>
      <SettingsSection
        {...searchableSetting("authorized-clients")}
        headerAction={
          canWrite ? (
            <AuthorizedClientsHeaderAction
              environmentId={environmentId}
              delegatableScopes={delegatableScopes}
              onPairingLinkCreated={handlePairingLinkCreated}
              clientSessions={snapshot !== null && access.error === null ? sessions : null}
              isRevokingOtherClients={isRevokingOthers}
              onRevokeOtherClients={requestRevokeOthers}
            />
          ) : undefined
        }
      >
        {content}
      </SettingsSection>
      <RevokeAccessDialog
        request={pendingRevoke}
        onClose={() => setPendingRevoke(null)}
        requireApproval={requireConnectApproval}
      />
    </>
  );
}
