# Brand icons

The Desk artwork here is a placeholder: a desk mark (a rounded tabletop on two legs) on a plain background, blue for development, violet for nightly and black for production.

The three Icon Composer projects are the source of truth for full application icons:

- `dev/app-icon.icon`
- `nightly/app-icon.icon`
- `prod/app-icon.icon`

Each project uses `text.svg` for the mark. Development and nightly add `background.svg`, a solid square in the variant color; production uses the project's black fill. `prod/logo.svg` is the flat mark on a black rounded square.

## Exporting

Run these from the repository root after changing a project:

1. `vp run icons:export` regenerates the tracked iOS, Linux, Windows and web assets and copies the development web exports to `apps/web/public`. `vp run icons:check` verifies them without changing files.
2. `vp run icons:export:android` renders the Android launcher artwork and its monochrome mark.
3. `sh assets/export-renditions.sh` renders the rest: the three macOS PNGs, the icons of the marketing and docs sites, the copies in the Nitro app (`apps/mobile-nitro`), the Android notification silhouette and the mobile welcome art. The welcome art in `apps/mobile/assets` is the two marks in `welcome-motion` and the motion's last frame, `welcome.jpg`. Run it after step 2, whose output it copies.
4. `vp run icons:export:splash` renders the mobile launch splash, `splash/light.png` and `splash/dark.png`, by photographing the web boot splash in `apps/web/index.html` in Playwright's Chromium. Run it after changing that splash.

Exporting requires macOS with Icon Composer 2 or newer: the one in Xcode 27.2 works, the 1.2 in Xcode 26.2 is too old. `icons:export` selects the newest compatible exporter and pins design generation 26; set `ICON_COMPOSER_TOOL` to the full path of `Icon Composer.app/Contents/Executables/ictool` to override automatic discovery.

Do not edit the generated PNG, ICO, WebP or JPEG files directly.

## macOS exports

Icon Composer's command-line exporter has no `macOS pre-Tahoe` preset; its plain `macOS` export is full bleed. `export-renditions.sh` gets the classic rendition from `actool` instead: compiled for macOS 11, the asset catalog carries a backward-compatible 1024×1024 icon, which the script reads back through the private CoreUI framework. The result has the classic safe area, an 824×824 opaque body inset 100 pixels on every side with Icon Composer's shadow around it, and is saved to `dev/blueprint-macos-1024.png`, `nightly/nightly-macos-1024.png` and `prod/black-macos-1024.png`.

## Android

`vp run icons:export:android` reads layers by name: the production `text.svg`, both `background.svg` files, `dev/app-icon.icon/Assets/annotations.svg` and the nightly `cloud-lower-left.svg` and `cloud-upper-right.svg`. The last three are empty on purpose; the annotations file must keep its `<defs></defs>` element.

For Android the production background is a fixed color: the release `androidAdaptiveBackgroundColor` in `apps/mobile/app.config.ts`, and `ic_launcher_background` in the Nitro app's `values/colors.xml`. Both files come from upstream, so a production background in another color, or one that is not flat, needs a rule in `scripts/fork-transform/rules.ts` that changes those values.

## The mark outside this directory

The mark's path data is also inlined in `apps/web/src/components/DeskWordmark.tsx`, `apps/mobile/src/components/DeskWordmark.tsx`, `apps/mobile/assets/widget/DeskMark.svg`, `apps/mobile/modules/desk-agent-notifications/android/src/main/res/drawable/agent_activity_mark.xml`, the DMG backgrounds in `apps/desktop/resources/dmg`, the docs site's `apps/docs/public/logo.svg` and `prod/logo.svg`, which no script writes. The Nitro app has four more copies: `DeskWordmark.imageset` and `DeskMark.imageset` for iOS, and `ic_desk_wordmark.xml` and `agent_activity_mark.xml` in its Android drawables. A new mark must fill the same box of the 128-point canvas, x 15.5309 to 109.925 and y 37 to 93.96: the Android export and the inline view boxes assume it.

The transform writes three more copies: `DESK_GLYPH_PATH` in `scripts/fork-transform/rules.ts` becomes the marketing navigation mark (`apps/marketing/src/layouts/Layout.astro`) and the showcase project's favicon (`scripts/mobile-showcase-environment.ts`), and the rules `fork-banner-sh-top`, `fork-banner-sh-legs` and `fork-banner-ps1` draw the mark in block characters in the installer banners (`scripts/install.sh`, `scripts/install.ps1`). Change these in `rules.ts`; the files follow when the tree is regenerated from upstream.

The marketing images (`apps/marketing/src/assets/social-card.webp` and `app-desktop.webp`, the box art in `apps/marketing/public/95/desk-concepts`) and `.github/readme/hero.webp` are placeholders drawn once; replace them with images of the same size. The screenshots in `docs/user/images` are upstream's with the Desk mark and name drawn in; replace them with screenshots of Desk.
