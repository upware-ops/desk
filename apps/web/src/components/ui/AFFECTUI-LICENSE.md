# affectUI

The `*-clean.tsx` files in this folder are affectUI's free items, vendored from its registry with
the shadcn CLI. They are byte-identical to the registry except for the patches below. Only the
items Desk uses are kept; add another with the same command.

- Source: https://github.com/flohoeller/affectui, registry https://www.affectui.com/r/{name}.json
- Installed: 2026-11-29, from `apps/web` with `npx shadcn@latest add @affectui/<item>`
- Items (27): avatar-clean, badge-clean, breadcrumb-clean, button-clean, card-clean, checkbox-clean,
  code-block-clean, date-picker-clean, dialog-clean, dropdown-menu-clean, empty-state-clean,
  icon-button-clean, kbd-clean, number-input-clean, popover-clean, scroll-area-clean,
  segmented-control-clean, select-clean, separator-clean, skeleton-clean, spinner-clean,
  switch-clean, text-area-clean, text-field-clean, time-picker-clean, toggle-group-clean,
  tooltip-clean

## Patches

A reinstall overwrites these, so reapply them after every reinstall.

- `// @ts-nocheck` as the first line of avatar-clean, code-block-clean, date-picker-clean,
  dialog-clean, dropdown-menu-clean, segmented-control-clean, select-clean, time-picker-clean and
  toggle-group-clean. They fail the web package's `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes`, and TypeScript has no per-file options. After a reinstall, run the
  web typecheck, add the line to each item it reports, and drop it from items that pass without it.
- button-clean: in its CSS, delete both `content` declarations (`content: attr(data-text);` and
  `content: attr(data-text) / "";`) from the `.ui-buttonc__label::after` rule and add them, in that
  order, at the top of the `.ui-buttonc[data-loading] .ui-buttonc__label::after` rule. The base rule
  keeps its other declarations. Why: the always-present copy of the label makes Playwright's
  accessible-name code, and older Safari and Firefox, read a plain-string label twice ("Save Save");
  the loading sweep is the only thing that needs the copy.
- button-clean: delete `const [ready, setReady] = useState(false);`, its
  `useEffect(() => setReady(true), []);`, the `useEffect` import and `data-ready={ready || undefined}`
  on the `<button>`. After `const iconRightKey = …` add
  `const [first] = useState(() => ({ label: labelKey, icon: iconKey, iconRight: iconRightKey }));`
  and give the three part spans `data-enter={iconKey !== first.icon || undefined}`,
  `data-enter={labelKey !== first.label || undefined}` and
  `data-enter={iconRightKey !== first.iconRight || undefined}`. In the CSS, the two enter rules and
  their reduced-motion selectors become `.ui-buttonc__label[data-enter]` and
  `.ui-buttonc__icon[data-enter]` instead of `.ui-buttonc[data-ready] .ui-buttonc__label` and
  `.ui-buttonc[data-ready] .ui-buttonc__icon`. Why: `data-ready` landed in an effect after the first
  commit, so every button's label and icon blurred in from invisible on every mount, on every page,
  dialog and list row. Now only a part that remounts with a new key animates. Known limit: a label
  that returns to its first text (Copy, then Copied, then Copy) snaps back without the blur.
- button-clean: in the CSS, the five `:hover:not(:disabled)` selectors become
  `:hover:not(:disabled):not([aria-disabled="true"]:not([data-loading]))`, the active rule becomes
  `.ui-buttonc:active:not(:disabled):not([data-loading]):not([aria-disabled="true"])`, and the
  `.ui-buttonc:disabled` rule also selects `.ui-buttonc[aria-disabled="true"]:not([data-loading])`.
  icon-button-clean: the three `:hover:not(:disabled)` selectors and both
  `.ui-icbc:active:not(:disabled)` selectors gain `:not([aria-disabled="true"])`, and the
  `.ui-icbc:disabled` rule also selects `.ui-icbc[aria-disabled="true"]`. Why: Desk passes
  `aria-disabled` instead of `disabled` where a tooltip or focus must keep working, and the items
  styled only `:disabled`, so those buttons looked and hovered as enabled. Pointer events stay on so
  tooltips still show; a loading button-clean sets `aria-disabled` itself and keeps its loading look.
- dialog-clean: in `Layer`, delete the `if (e.key === "Escape") { … }` branch from the native `key`
  listener on the `<dialog>` (the Tab trap stays there) and handle Escape in a React `onKeyDown` on
  the `<dialog>`, added after `onClick={onBackdrop}`: it calls `rest.onKeyDown?.(e)`, returns unless
  `e.key === "Escape"`, calls `e.stopPropagation()`, and when `contained` and not
  `e.defaultPrevented` calls `e.preventDefault()` and, unless `blocked.current`,
  `dismiss.current()`. Why: React 19 delegates its handlers to the root, above the dialog, so the
  native stop on the element kept every React onKeyDown Escape inside it (date-picker-clean,
  time-picker-clean, select-clean, text-field-clean's clear, app code) from running, and Escape
  closed the whole dialog. As a React handler it runs after the handlers inside, so their
  `preventDefault` cancels the close request, and its `stopPropagation` still keeps Escape from the
  dialog's React ancestors (a Base UI overlay it renders in) and from document and window listeners.
- dialog-clean: add `busy?: boolean` to `DialogProps`, after `closeLabel`, with the doc comment
  `/** Work runs – Escape and the backdrop leave it open, and it shows again if the browser closes it */`;
  in `Dialog`, destructure `busy` after `closeLabel = "Close"` and pass `busy={busy}` to `Layer`, after
  `closeOnBackdrop={closeOnBackdrop}`. Why: an owner that refuses `onOpenChange(false)` while work runs
  could not hold the dialog open. A native dialog vetoes only one close request without a new user
  activation, so a second Escape closed the `<dialog>` while `open` stayed true, and it stayed hidden
  until reload. `Layer` already blocks Escape and the backdrop while busy and calls `showModal()` again
  after the browser's close, which only `AlertDialog` used.
- text-field-clean and text-area-clean: in `--ui-tfc-shadow-focus` and `--ui-tac-shadow-focus`, light
  and dark, the first shadow's color `var(--aui-border-strong, …)` becomes
  `var(--aui-focus, rgba(0, 96, 226, 0.7))` in light and `var(--aui-focus, rgba(77, 141, 255, 0.8))` in
  dark (the items' own `--ui-*-focus` fallbacks). Why: the focused edge used the same 13% ink as the
  hover edge, so a focused field was nearly invisible; Desk drew a ring-colored edge.
- select-clean: the `.ui-selc__option-label` rule `{ overflow: hidden; white-space: nowrap;
  text-overflow: ellipsis; }` becomes `{ overflow-wrap: anywhere; }`. Why: the list is only as wide as
  `max(trigger, 180px)`, so user-named workflows and longer device presets were cut to an ellipsis
  with no way to read them. Option rows have a minimum height, not a fixed one, and the highlight
  reads each row's own offset and height, so wrapped labels lay out and highlight correctly.
- switch-clean: add `background: var(--aui-on-primary, #ffffff);` to the
  `.ui-swc__input:checked + .ui-swc__track .ui-swc__thumb` rule, change the dark checked thumb's
  `background: #161618` to `background: var(--aui-on-primary, #161618)`, and set both
  `--ui-swc-on-hover` values (light `rgba(0, 0, 0, 0.78)`, dark `rgba(255, 255, 255, 0.8)`) to
  `color-mix(in srgb, var(--ui-swc-on) 90%, transparent)`. Why: the checked thumb was fixed white in
  light and near-black in dark, and the checked hover track a fixed gray, which is wrong on themes
  whose primary is dark in dark mode or light in light mode (a near-black thumb on deep pink). The
  default look is unchanged, because the default primary foreground is white in light and dark in
  dark.
- tooltip-clean: in the window `keydown` listener of the Escape effect, keep the early return and the
  close (`blocked.current = true; change.current(false);`), but wrap `e.preventDefault();
  e.stopPropagation();` in `if (trigger.current?.contains(document.activeElement)) { … }`, under the
  comment `// Keeps the key only for a keyboard user on the trigger; a hover tooltip leaves it to what
  has focus`. Why: the capture listener took every Escape while a tooltip was open, even one opened by
  a resting pointer, so nothing else saw that press: Settings needed two presses and the terminal lost
  one. A keyboard user dismissing a focused tooltip inside a dialog still leaves the dialog open.
- tooltip-clean: in the trigger's `onFocus`, test `(e.target as HTMLElement).matches(":focus-visible")`
  instead of `e.currentTarget`. Why: focus events bubble in React, so a tooltip wrapped around a
  span (as the panel layout toggles are) gets the button's focus with the span as `currentTarget`,
  which never matches `:focus-visible`, and the tooltip never showed on Tab. The focused element is
  `e.target`, as in Desk's own shared tooltip.
- tooltip-clean: in its CSS, light `.ui-tipc` and dark `:where(.dark, [data-theme="dark"]) .ui-tipc`,
  each block keeping its own literal as the fallback, `--ui-tipc-bg` becomes
  `var(--aui-overlay, …)`, `--ui-tipc-ink` `var(--aui-ink, …)`, `--ui-tipc-muted`
  `var(--aui-muted, …)` and `--ui-tipc-shadow` `var(--aui-shadow-popover, …)`; the `.ui-tipc` rule's
  `border-radius: var(--aui-radius, 6px)` becomes `var(--aui-radius-lg, 10px)`. Why: Desk's own
  tooltips moved to the toast surface (popover color, 1px edge, drop shadow, radius 10), and the
  item's fixed inverted chip put a second look beside them, as on the composer's send and stop
  buttons. The item has `border: 0`, so the popover shadow's ring is its edge.
- dropdown-menu-clean: in `DropdownMenu`'s `close`, after the `focusBack === "now"` line, add
  `else if (focusBack === true && panel.current?.contains(document.activeElement)) trig()?.focus({ preventScroll: true });`
  under the comment `// A pick that left the focus in the menu hands it back now, so a dialog the pick
  opens returns it to the trigger`. The deferred `refocus` after `setOpen(false)` stays. Why: `activate`
  runs the item's `onSelect` and then closes the menu in the same event, so the focused item unmounts
  in the commit that mounts the dialog the pick opened, and the dialog recorded `document.body` as the
  element to return focus to. Submenus render inside the root panel, so this covers every level; a pick
  that moved the focus itself, such as into a rename field, keeps it.

## License

```text
MIT License

Copyright (c) 2026 Florian Höller (adfects)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
