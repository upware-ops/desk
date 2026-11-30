import { useEffect, useState } from "react";
import { T, useGT } from "gt-react";
import { useNavigate } from "@tanstack/react-router";
import { create } from "zustand";
import {
  localSnoozeDate,
  localSnoozeTime,
  resolveCustomSnooze,
  type CustomSnoozeInput,
} from "@desk/client-runtime/state/thread-settled";
import { Settings2Icon } from "lucide-react";
import { weekStartsOn } from "../timestampFormat";
import { useNowMinute } from "../hooks/useNowMinute";
import { useFormattingLocale } from "../i18n/I18nProvider";
import { Button } from "./ui/button-clean";
import { DatePicker } from "./ui/date-picker-clean";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "./ui/dialog";
import { NumberInput } from "./ui/number-input-clean";
import { SegmentedControl } from "./ui/segmented-control-clean";
import { TimePicker } from "./ui/time-picker-clean";

type SnoozeChoice = { readonly snoozedUntil: string };
type Request = { readonly resolve: (choice: SnoozeChoice | null) => void };
const useRequest = create<{ request: Request | null }>(() => ({ request: null }));

export function requestCustomSnooze(): Promise<SnoozeChoice | null> {
  useRequest.getState().request?.resolve(null);
  return new Promise((resolve) => useRequest.setState({ request: { resolve } }));
}

function finish(choice: SnoozeChoice | null) {
  const request = useRequest.getState().request;
  useRequest.setState({ request: null });
  request?.resolve(choice);
}

function startOfLocalDay(ms: number) {
  const day = new Date(ms);
  day.setHours(0, 0, 0, 0);
  return day;
}

export function CustomSnoozeDialogHost() {
  const request = useRequest((state) => state.request);
  // oxlint-disable-next-line desk/no-unreasoned-state-sync -- resolves any pending snooze request promise with null when the dialog host unmounts
  useEffect(() => () => finish(null), []);
  return request ? <CustomSnoozeDialog /> : null;
}

function CustomSnoozeDialog() {
  const gt = useGT();
  const locale = useFormattingLocale();
  const navigate = useNavigate();
  const [initial] = useState(() => new Date(Date.now() + 3_600_000));
  const nowMinute = useNowMinute();
  // Follows the clock so a dialog left open past midnight stops offering yesterday.
  const today = startOfLocalDay(Date.parse(`${nowMinute}Z`));
  const [mode, setMode] = useState<CustomSnoozeInput["mode"]>("date");
  const [date, setDate] = useState(initial);
  const [time, setTime] = useState(localSnoozeTime(initial));
  const [amount, setAmount] = useState("2");
  const [unit, setUnit] = useState<"minutes" | "hours" | "days">("hours");
  const [error, setError] = useState<string | null>(null);
  const input: CustomSnoozeInput =
    mode === "date" ? { mode, date: localSnoozeDate(date), time } : { mode, amount, unit };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) finish(null);
      }}
    >
      <DialogPopup className="sm:max-w-md">
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            const snoozedUntil = resolveCustomSnooze(input, new Date());
            if (!snoozedUntil) {
              setError(
                mode === "date"
                  ? gt("Choose a valid date and time in the future.")
                  : gt("Enter a positive duration."),
              );
              return;
            }
            finish({ snoozedUntil });
          }}
        >
          <DialogHeader>
            <DialogTitle>
              <T>Custom snooze</T>
            </DialogTitle>
            <DialogDescription>
              <T>Choose when snoozed threads return to your inbox.</T>
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <div className="flex flex-col gap-4">
              <SegmentedControl
                aria-label={gt("Schedule type")}
                fullWidth
                value={mode}
                onChange={(value) => {
                  setMode(value);
                  setError(null);
                }}
                options={[
                  { value: "date", label: <T>Date and time</T> },
                  { value: "duration", label: <T>Duration</T> },
                ]}
              />
              {mode === "date" ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <DatePicker
                    label={<T context="calendar date">Date</T>}
                    required
                    value={date}
                    min={today}
                    today={today}
                    {...(locale === undefined ? {} : { locale })}
                    {...(weekStartsOn === undefined ? {} : { weekStartsOn })}
                    onChange={(selected) => {
                      setDate(selected);
                      setError(null);
                    }}
                  />
                  <TimePicker
                    label={<T context="time of day">Time</T>}
                    required
                    value={time}
                    {...(locale === undefined ? {} : { locale })}
                    error={error}
                    onChange={(value) => {
                      setTime(value ?? "");
                      setError(null);
                    }}
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
                  <NumberInput
                    label={<T>Snooze for</T>}
                    required
                    min={0}
                    value={amount === "" ? null : Number(amount)}
                    error={error}
                    onValueChange={(value) => {
                      setAmount(value === null ? "" : String(value));
                      setError(null);
                    }}
                  />
                  <SegmentedControl
                    aria-label={gt("Unit", { $context: "unit of time" })}
                    fullWidth
                    value={unit}
                    onChange={(value) => {
                      setUnit(value);
                      setError(null);
                    }}
                    options={[
                      { value: "minutes", label: <T>Minutes</T> },
                      { value: "hours", label: <T>Hours</T> },
                      { value: "days", label: <T>Days</T> },
                    ]}
                  />
                </div>
              )}
            </div>
          </DialogPanel>
          <DialogFooter>
            <span className="grid sm:mr-auto">
              <Button
                variant="ghost"
                icon={<Settings2Icon />}
                onClick={() => {
                  finish(null);
                  void navigate({
                    to: "/settings/threads",
                    hash: "snooze-options",
                  });
                }}
              >
                <T>Edit snooze options</T>
              </Button>
            </span>
            <Button variant="secondary" onClick={() => finish(null)}>
              <T>Cancel</T>
            </Button>
            <Button type="submit">
              <T context="verb">Snooze</T>
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
