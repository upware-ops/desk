// Base UI's dismiss closes on every Escape, even one a control inside already handled with
// preventDefault (affectUI's select, date picker, tag and number inputs, and field clear do).
export function keepOpenOnHandledEscape<
  Details extends { reason: string; event: Event; cancel: () => void },
>(onOpenChange: ((open: boolean, eventDetails: Details) => void) | undefined) {
  return (open: boolean, eventDetails: Details) => {
    if (!open && eventDetails.reason === "escape-key" && eventDetails.event.defaultPrevented) {
      eventDetails.cancel();
      return;
    }
    onOpenChange?.(open, eventDetails);
  };
}
