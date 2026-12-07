import { settlePromise } from "@desk/client-runtime/state/runtime";
import type { NotificationMode } from "@desk/contracts/settings";
import { msg, T, useGT, useMessages } from "gt-react";
import { CheckIcon, MinusIcon, TriangleAlertIcon } from "lucide-react";
import { type ReactNode, useId, useState, useSyncExternalStore } from "react";

import { useEnvironments } from "../../state/environments";
import {
  hasDesktopNotifications,
  hasNotificationSound,
  unlockNotificationAudio,
} from "../../threadNotifications";
import { Switch } from "../ui/switch-clean";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";
import { useScopedSettings, useUpdateScopedSettings } from "./useScopedSettings";

function notificationModeOf(system: boolean, sound: boolean): NotificationMode {
  if (system) return sound ? "notifications-and-sound" : "notifications";
  return sound ? "sound" : "off";
}

function readNotificationPermission(): NotificationPermission | "unsupported" {
  return typeof Notification === "undefined" || !window.isSecureContext
    ? "unsupported"
    : Notification.permission;
}

function subscribeNotificationPermission(onChange: () => void) {
  let cancelled = false;
  let status: PermissionStatus | undefined;
  const permissions = typeof navigator !== "undefined" ? navigator.permissions : undefined;
  if (typeof permissions?.query === "function") {
    permissions.query({ name: "notifications" }).then(
      (next) => {
        if (cancelled) return;
        status = next;
        next.addEventListener("change", onChange);
      },
      () => {},
    );
  }
  return () => {
    cancelled = true;
    status?.removeEventListener("change", onChange);
  };
}

function PermissionWarning({
  role,
  children,
}: {
  readonly role?: "alert";
  readonly children: ReactNode;
}) {
  return (
    <span role={role} className="flex items-start gap-1.5 text-warning-foreground">
      <TriangleAlertIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      {children}
    </span>
  );
}

type NotificationSource = "thread" | "guest-link" | "review-guide";

const NOTIFICATION_EVENT_GROUPS: ReadonlyArray<{
  readonly label: string;
  readonly events: ReadonlyArray<{ readonly title: string; readonly source: NotificationSource }>;
}> = [
  {
    label: msg("When work finishes"),
    events: [
      { title: msg("Thread completed"), source: "thread" },
      { title: msg("Review guide ready"), source: "review-guide" },
    ],
  },
  {
    label: msg("When something needs you"),
    events: [
      { title: msg("Approval needed"), source: "thread" },
      { title: msg("Input needed"), source: "thread" },
      { title: msg("Guest request"), source: "guest-link" },
      { title: msg("Usage limit reached"), source: "thread" },
      { title: msg("Thread failed"), source: "thread" },
      { title: msg("Review guide failed"), source: "review-guide" },
    ],
  },
];

function NotificationEventsTable({
  system,
  sound,
  inApp,
  reviewGuides,
  guestLinks,
}: {
  readonly system: boolean;
  readonly sound: boolean;
  readonly inApp: boolean;
  readonly reviewGuides: boolean;
  readonly guestLinks: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const headingId = useId();

  const shown = (source: NotificationSource) =>
    source === "thread" || (source === "guest-link" ? guestLinks : reviewGuides);
  const mark = (on: boolean) =>
    on ? (
      <>
        <CheckIcon aria-hidden className="mx-auto size-4" />
        <span className="sr-only">{gt("On", { $context: "setting state" })}</span>
      </>
    ) : (
      <>
        <MinusIcon aria-hidden className="mx-auto size-4 text-muted-foreground" />
        <span className="sr-only">{gt("Off", { $context: "setting state" })}</span>
      </>
    );
  const channelHead = (label: string) => (
    <TableHead scope="col" className="whitespace-normal text-center">
      <span className="block py-2 text-balance hyphens-auto wrap-anywhere">{label}</span>
    </TableHead>
  );

  return (
    <div className="space-y-2 px-3 py-3 sm:px-4">
      <h3 id={headingId} className="text-sm font-medium text-foreground">
        {gt("What notifies you")}
      </h3>
      <div className="-mx-2">
        <Table aria-labelledby={headingId}>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">
                {gt("Event", { $context: "column of notification types" })}
              </TableHead>
              {channelHead(gt("System notifications"))}
              {channelHead(gt("Notification sound"))}
              {channelHead(gt("In-app notifications"))}
            </TableRow>
          </TableHeader>
          {NOTIFICATION_EVENT_GROUPS.map((group) => (
            <TableBody key={group.label}>
              <TableRow>
                <TableHead scope="rowgroup" colSpan={4}>
                  {m(group.label)}
                </TableHead>
              </TableRow>
              {group.events
                .filter((event) => shown(event.source))
                .map((event) => (
                  <TableRow key={event.title}>
                    <TableHead scope="row" className="h-auto whitespace-normal">
                      <span className="block py-2 font-normal text-foreground wrap-anywhere">
                        {m(event.title)}
                      </span>
                    </TableHead>
                    <TableCell>{mark(system)}</TableCell>
                    <TableCell>{mark(sound)}</TableCell>
                    <TableCell className="text-center">
                      {event.source === "review-guide" ? gt("Always") : mark(inApp)}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          ))}
        </Table>
      </div>
      <p className="text-xs leading-normal text-muted-foreground">
        {gt(
          "These apply to this device while Desk is open. Snoozed threads stay quiet when they finish, but still tell you when they need you.",
        )}
      </p>
    </div>
  );
}

export function NotificationSettings() {
  const setting = useSearchableSetting();
  const gt = useGT();
  const mode = useScopedSettings((settings) => settings.notificationMode);
  const inApp = useScopedSettings((settings) => settings.inAppNotificationsEnabled);
  const updateSettings = useUpdateScopedSettings();
  const permission = useSyncExternalStore(
    subscribeNotificationPermission,
    readNotificationPermission,
  );
  const { environments } = useEnvironments();
  const [refusal, setRefusal] = useState<"unsupported" | "unavailable" | "denied" | null>(null);
  const [requesting, setRequesting] = useState(false);

  const system = hasDesktopNotifications(mode);
  const sound = hasNotificationSound(mode);
  const reviewGuides = environments.some(
    (environment) => environment.serverConfig?.settings.reviewGuidesEnabled === true,
  );
  const guestLinks = environments.some(
    (environment) => environment.serverConfig?.settings.guestSharingEnabled === true,
  );
  const unsupportedMessage = gt(
    "Notifications need a supported browser over HTTPS, or the desktop app. Notification sound still works.",
  );

  const setSystem = async (on: boolean) => {
    if (requesting) return;
    setRefusal(null);
    if (!on) {
      updateSettings({ notificationMode: notificationModeOf(false, sound) });
      return;
    }
    if (typeof Notification === "undefined" || !window.isSecureContext) {
      setRefusal("unsupported");
      return;
    }
    setRequesting(true);
    const result = await settlePromise(() => Notification.requestPermission());
    setRequesting(false);
    if (result._tag === "Failure") {
      setRefusal("unavailable");
      return;
    }
    if (result.value !== "granted") {
      setRefusal("denied");
      return;
    }
    updateSettings({ notificationMode: notificationModeOf(true, sound) });
  };

  const setSound = (on: boolean) => {
    if (on) unlockNotificationAudio();
    updateSettings({ notificationMode: notificationModeOf(system, on) });
  };

  return (
    <>
      <SettingsRow
        {...setting("thread-notifications")}
        description={gt(
          "Your system shows them while Desk is in the background. Until you return, Desk's icon counts the threads with new ones.",
        )}
        status={
          refusal !== null ? (
            <PermissionWarning role="alert">
              {refusal === "unsupported"
                ? unsupportedMessage
                : refusal === "unavailable"
                  ? gt(
                      "Notifications are unavailable in this browser. Notification sound still works.",
                    )
                  : gt(
                      "Allow notifications in your browser or system settings, then turn this on again.",
                    )}
            </PermissionWarning>
          ) : system && permission !== "granted" ? (
            <PermissionWarning>
              {permission === "unsupported"
                ? unsupportedMessage
                : gt(
                    "Desk isn't allowed to show notifications. Allow them in your browser or system settings.",
                  )}
            </PermissionWarning>
          ) : null
        }
        control={
          <Switch
            checked={system}
            onChange={({ target: { checked } }) => void setSystem(checked)}
            aria-label={gt("System notifications")}
          />
        }
      />
      <SettingsRow
        {...setting("notification-sound")}
        description={gt(
          "Plays when work finishes or something needs you, even while you're in Desk. The two sound different.",
        )}
        control={
          <Switch
            checked={sound}
            disabled={requesting}
            onChange={({ target: { checked } }) => setSound(checked)}
            aria-label={gt("Notification sound")}
          />
        }
      />
      <SettingsRow
        {...setting("in-app-notifications")}
        description={
          <T>
            Show a toast when another thread finishes, fails, or needs input or approval while this
            app has focus.
          </T>
        }
        control={
          <Switch
            checked={inApp}
            onChange={({ target: { checked } }) =>
              updateSettings({ inAppNotificationsEnabled: checked })
            }
            aria-label={gt("In-app notifications")}
          />
        }
      />
      <NotificationEventsTable
        system={system && permission === "granted"}
        sound={sound}
        inApp={inApp}
        reviewGuides={reviewGuides}
        guestLinks={guestLinks}
      />
    </>
  );
}
