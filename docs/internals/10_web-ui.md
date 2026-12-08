# Web UI

## Primitives

Controls come from [`components/ui`](../../apps/web/src/components/ui), and those exports own
their look. Pick a `variant` or `size`; do not restyle one with `className`. If none fits and the
look is a generic concept, add a variant to the component; a look that belongs to one feature stays
in that feature's own component, not in `components/ui`. Layout classes (width, flex, margin,
position) belong on the parent. `shadcn/no-restyle` fails lint on violations.

Don't style a raw `<button>`, `<input>`, `<select>`, or `<textarea>` to look like a control a
primitive provides. Raw elements are right when the element isn't that control: semantic rows, tabs,
resize handles, swatches, editor surfaces, anything whose behavior or geometry differs by design.

## Styles

Style with Tailwind classes in the component that renders the element.

- Global CSS, in [`index.css`](../../apps/web/src/index.css) or any other stylesheet, is only for
  what classes on the owning component can't express: generated Markdown or imperative DOM, custom
  elements and shadow roots, animations, runtime theme variables, and browser or Electron
  integration.
- No `style={{ ... }}` or inline `<style>` for static values a class covers. Values computed at
  runtime are fine.
- Theme-only rules use `@variant dark` and `@variant light`, not `.dark` selectors.
- The stock look is plain CSS in `index.css` (`:root`, its dark variant and `[data-app-sidebar]`),
  not a theme. `DESK_LIGHT_THEME_COLORS` and `DESK_DARK_THEME_COLORS` in `@desk/shared` carry the
  same palette to mobile, HTML renders and the theme editor; regenerate mobile's themes after
  changing them. `getStandardThemeColors` adds the roles web paints lighter than mobile, and a
  browser test holds it to `index.css`.
- Grain is a background image each surface paints for itself with a `grain-*` utility: a preset
  (`grain-xs`, `-sm`, `-md`) or a region role (`grain-main`, `grain-left-sidebar`, …) that themes
  retarget through its `--grain-*` variable or turn off by setting it to `none`. Never paint it as
  an overlay, which re-blends every animated frame. An opaque surface needs its own grain or it
  hides its parent's; a scrolling one adds `bg-local` to stay composited. A translucent child of a
  grained surface takes none, except glass, whose blur smears the grain behind it: the glass
  utilities carry their own as the first layer of their `background` shorthand, as any shorthand
  utility must, since Tailwind emits those after `grain-*`. Vendored items take none, because
  `--aui-*` tokens are read as colors.

## Composition

The composer banners are the reference.

- [`ComposerBanner.tsx`](../../apps/web/src/components/chat/ComposerBanner.tsx) exports one object
  of small slots. Slots own their classes, take `className`, and spread the rest of their props,
  merging classes with `cn`. Variants and density are props on `Root`. A slot that needs a control
  renders `Button`.
- [`ComposerBannerStack.tsx`](../../apps/web/src/components/chat/ComposerBannerStack.tsx) composes
  the slots and owns only stack behavior: priority, expand and collapse, dismiss transitions.

Build new UI the same way. Compose or extend a component instead of copying its markup and classes.
When a call site repeats a treatment another one already uses, make it a variant or a slot on the
shared component. A new composer banner or notice uses the `ComposerBanner` slots.

## Handlers in large components

V8 gives every closure created in one render a single shared scope. A memoized handler keeps
the scope of the render that created it, and that scope holds the other memoized values of that
render. When handlers in one component change at different times, each keeps an older scope that
holds older handlers, and old renders, with their server config and thread data, stay in memory
for as long as the component is mounted. React Compiler's memoized closures do the same.

In large, long-lived components such as `ChatView` and `ChatComposer`, write handlers as plain
functions and wrap them with [`useStableCallback`](../../apps/web/src/hooks/useStableCallback.ts)
only where they leave the component: props, hook dependency arrays, and effect or memo bodies.
Calls inside the component keep the plain function, so work that resumes after an `await` still
acts on the render it started in. A function that a child calls during render, or after an
`await`, comes from a module-level factory memoized on its inputs, so its closure keeps only
those inputs.

## React Compiler

The compiler memoizes a component or hook only when it can prove the code follows React's rules.
Anything it can't prove, such as reading a ref during render or calling `setState` from an effect,
makes it skip the whole function without a build error. Lint reports each skip as a
`react(...)` warning with the note "React Compiler skipped optimizing this component or hook".

Every file under `apps/web/src` must compile. Lint makes those rules errors there, and
`desk/no-manual-memo` rejects `useMemo` and `useCallback`, which the compiler makes redundant;
no upstream rule bans them outright. It also rejects `"use memo"`. The compiler withholds a cache
scope when a value reaches plain function calls on both sides of a hook call. A `"use memo"`
helper forces one, but hides the ordering problem. Fix the order instead: plain uses of a value go
before the hook, or the helper is inlined. A `use*` helper that calls no hook is compiled as a
plain function and caches nothing, so a derived-value helper reads its source hook itself instead
of taking the value as an argument. `desk/no-hookless-use-function` rejects a `use*` function
that calls no hook. Lint misses some bailouts, notably `try` with `finally` and
`throw` inside `try`, so [`reactCompilerCoverage.test.ts`](../../apps/web/src/reactCompilerCoverage.test.ts)
compiles every file and fails on any skip. Async handlers rarely need `try`: an
atom command settles into a result, so cleanup can follow the `await`. `useStableCallback` still
marks handlers that leave a large component, as described above.

## Boot splash

The boot splash in [`index.html`](../../apps/web/index.html) is the one continuously animated
surface, an exception the owner approved: its shader draws at most 30 frames a second at a device
pixel ratio of at most 2, pauses while the page is hidden, draws one still frame under reduced
motion, and stops for good when React mounts.

## affectUI

The UI is moving to [affectUI](https://www.affectui.com)'s free components in its clean style,
vendored in `components/ui` as `<slug>-clean.tsx`, one file each with its own CSS; only the items
in use are kept. The [affectUI skill](../../.agents/skills/affectui/SKILL.md) says which item
fits where. Read the item's `references/items/<slug>-clean.md` there before using it, and follow
its "When not to use".

- Never edit a vendored file. Patched vendored files are listed under PATCHES in
  [AFFECTUI-LICENSE.md](../../apps/web/src/components/ui/AFFECTUI-LICENSE.md). Add or reinstall an
  item from `apps/web` with `npx shadcn@latest add @affectui/<slug>-clean`, then reapply its patches.
- Restyle only through the `--aui-*` tokens in `index.css`, which read Desk's theme variables, so
  themes and appearance settings reach every item. Never restyle an item with classes, styles or
  its own `--ui-*` variables.
- Vendored CSS is unlayered, so layout classes on an item's root lose to the item's own CSS; put
  them on a wrapper.
- `index.css` keeps the items' focus outlines inside the control, as Desk's own are; an item whose
  `:focus-visible` outline sits outside needs its selector added to that rule.
- `dialog-clean` is a top-layer modal, so Desk's portaled popups (menus, selects, popovers,
  tooltips) don't work inside it. Toasts do: their portal follows
  [`useTopModalDialog`](../../apps/web/src/hooks/useTopModalDialog.ts) into the open dialog, because
  a layer outside the dialog stays inert even when it is painted above it.
- The items' overlays carry none of Base UI's `data-slot` or `role` markers, so any guard that asks
  whether an overlay is open (type-to-focus, shortcuts, swipe, F6) also matches
  `TOP_LAYER_OVERLAY_SELECTOR` from `lib/topLayerOverlay.ts`.
- The `--aui-*` tokens follow the canvas, not the sidebar palette, so controls drawn on the sidebar
  surface use the sidebar's Desk primitives; overlays the sidebar opens can be items.
- Desk's own primitives take the clean look from the `--clean-*` variables and the
  `clean-popup-glass` and `clean-dialog-glass` utilities in the marked block at the end of
  `index.css`. Vendored overlays and cards share their edges through `--aui-shadow-popover` and
  `--aui-shadow-card`.
- Clean style only. Paid affectUI items are not used: never copy their source or trace their
  previews. Where one would fit, Desk has its own component, built from the free items and Desk's
  primitives, in `components/ui` or the feature's directory. It carries no `-clean` suffix, and it
  is Desk's to change.
- Use documented props only. Wire statuses, timers and steps to real state, with labels that say
  what really happens.
- One animated item per area (a message, a card, a panel, the composer). Keep colors quiet, keep
  items the same size across states, keep decisions visible after they are made, and don't repeat
  what an item already shows.
- Live activity stays on Desk's `LiveActivityRow`, which steps its shimmer, pauses it offscreen and
  leaves announcements to `ThreadActivityAnnouncer`. `thinking-loader-clean` repaints on every frame
  and is its own live region, so it is not installed.
- Blocks, illustrations and motion effects belong on marketing pages, not in the product.
