import { settlePromise } from "@desk/client-runtime/state/runtime";
import type { NotificationMode } from "@desk/contracts/settings";
import { T, useGT } from "gt-react";
import { TriangleAlertIcon } from "lucide-react";
import { type ReactNode, useState, useSyncExternalStore } from "react";

import {
  hasDesktopNotifications,
  hasNotificationSound,
  unlockNotificationAudio,
} from "../../threadNotifications";
import { Switch } from "../ui/switch-clean";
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
  const [requestMessage, setRequestMessage] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);

  const system = hasDesktopNotifications(mode);
  const sound = hasNotificationSound(mode);
  const unsupportedMessage = gt(
    "Notifications need a supported browser over HTTPS, or the desktop app. Notification sound still works.",
  );

  const setSystem = async (on: boolean) => {
    if (requesting) return;
    setRequestMessage(null);
    if (!on) {
      updateSettings({ notificationMode: notificationModeOf(false, sound) });
      return;
    }
    if (typeof Notification === "undefined" || !window.isSecureContext) {
      setRequestMessage(unsupportedMessage);
      return;
    }
    setRequesting(true);
    const result = await settlePromise(() => Notification.requestPermission());
    setRequesting(false);
    if (result._tag === "Failure") {
      setRequestMessage(
        gt("Notifications are unavailable in this browser. Notification sound still works."),
      );
      return;
    }
    if (result.value !== "granted") {
      setRequestMessage(
        gt("Allow notifications in your browser or system settings, then turn this on again."),
      );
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
          requestMessage !== null ? (
            <PermissionWarning role="alert">{requestMessage}</PermissionWarning>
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
    </>
  );
}
