# affectUI

The `*-clean.tsx` files and `shimmer-loader.tsx` in this folder are affectUI's free items, vendored
from its registry with the shadcn CLI. They are byte-identical to the registry except for the
patches below.

- Source: https://github.com/flohoeller/affectui, registry https://www.affectui.com/r/{name}.json
- Installed: 2026-11-29, from `apps/web` with `npx shadcn@latest add @affectui/<item>`
- Items (52): avatar-clean, badge-clean, breadcrumb-clean, button-clean, card-clean,
  change-summary-clean, checkbox-clean, code-block-clean, color-picker-clean, comment-thread-clean,
  context-menu-clean, date-picker-clean, decision-inbox-clean, dialog-clean, dropdown-menu-clean,
  email-draft-clean, empty-state-clean, filter-menu-clean, form-field-clean, hover-card-clean,
  icon-button-clean, kbd-clean, message-actions-clean, notification-stack-clean, number-input-clean,
  otp-input-clean, pagination-clean, popover-clean, profile-menu-clean, progress-tracker-clean,
  rating-clean, reaction-bar-clean, resizable-clean, scroll-area-clean, segmented-control-clean,
  select-clean, separator-clean, skeleton-clean, smart-recommendation-clean, spinner-clean,
  switch-clean, tag-input-clean, text-area-clean, text-field-clean, thinking-loader-clean,
  time-picker-clean, tips-panel-clean, toggle-group-clean, tool-call-card-clean, tooltip-clean,
  tree-view-clean, shimmer-loader

## Patches

A reinstall overwrites these, so reapply them after every reinstall.

- `// @ts-nocheck` as the first line of avatar-clean, code-block-clean, color-picker-clean,
  context-menu-clean, date-picker-clean, decision-inbox-clean, dialog-clean, dropdown-menu-clean,
  filter-menu-clean, form-field-clean, hover-card-clean, otp-input-clean, profile-menu-clean,
  resizable-clean, segmented-control-clean, select-clean, tag-input-clean, time-picker-clean,
  toggle-group-clean and tree-view-clean. They fail the web package's `noUncheckedIndexedAccess`
  and `exactOptionalPropertyTypes`, and TypeScript has no per-file options. After a reinstall, run
  the web typecheck, add the line to each item it reports, and drop it from items that pass without
  it.
- button-clean: in its CSS, delete both `content` declarations (`content: attr(data-text);` and
  `content: attr(data-text) / "";`) from the `.ui-buttonc__label::after` rule and add them, in that
  order, at the top of the `.ui-buttonc[data-loading] .ui-buttonc__label::after` rule. The base rule
  keeps its other declarations. Why: the always-present copy of the label makes Playwright's
  accessible-name code, and older Safari and Firefox, read a plain-string label twice ("Save Save");
  the loading sweep is the only thing that needs the copy.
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
