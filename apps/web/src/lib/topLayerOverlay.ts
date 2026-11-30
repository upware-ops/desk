// affectUI's dialogs, menus, selects and popovers are native top-layer elements without the data-slot
// and role markers of Desk's Base UI overlays. Its tooltips use the top layer too but are not overlays.
export const TOP_LAYER_OVERLAY_SELECTOR =
  'dialog[open], [popover]:popover-open:not([role="tooltip"])';
