#!/usr/bin/env node

// Under reduced motion, the boot splash in apps/web/index.html draws only the u_time 0 frame.

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { Command } from "effect/cli";
import { type Browser, chromium } from "playwright-core";

type Appearance = "light" | "dark";

// The stage is at most 1000 × 700 CSS px; a square viewport puts ground above and below it.
const VIEWPORT = 1000;
// The ring is centered 344 px below the stage's top and fades out by radius 292.
const RING_CENTER = { x: 500, y: (VIEWPORT - 700) / 2 + 344 };
// Android 12+ shows only a central circle two thirds as wide as the 288dp splash canvas, which
// leaves a radius of 300 of these 900 px for the ring.
const CROP = 900;
// The xxxhdpi splash canvas (288dp × 4); expo-splash-screen scales it for other densities and iOS.
const OUTPUT = 1152;
const ORIGIN = "http://desk-splash.invalid";
const INTER_FONT =
  "apps/web/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2";
const OUTPUT_DIRECTORY = "assets/splash";

export class MobileSplashRenderError extends Schema.TaggedError<MobileSplashRenderError>()(
  "MobileSplashRenderError",
  { step: Schema.String, cause: Schema.Defect() },
) {
  override get message(): string {
    return `Could not render the mobile splash (${this.step}).`;
  }
}

const photograph = Effect.fn("mobileSplash.photograph")(function* (
  browser: Browser,
  files: { readonly indexHtml: string; readonly font: string },
  appearance: Appearance,
) {
  return yield* Effect.tryPromise({
    try: async () => {
      const context = await browser.newContext({
        viewport: { width: VIEWPORT, height: VIEWPORT },
        deviceScaleFactor: OUTPUT / CROP,
        colorScheme: appearance,
        reducedMotion: "reduce",
      });
      try {
        const page = await context.newPage();
        await page.route("**/*", (route) => {
          const { pathname } = new URL(route.request().url());
          if (pathname === "/") return route.fulfill({ path: files.indexHtml });
          if (pathname === "/inter.woff2") return route.fulfill({ path: files.font });
          return route.abort();
        });
        await page.goto(`${ORIGIN}/`);
        await page.addStyleTag({
          content: `@font-face { font-family: "Inter Variable"; font-weight: 100 900; src: url("/inter.woff2") format("woff2"); }
#boot-shell-progress { visibility: hidden; }`,
        });
        await page.evaluate(`document.fonts.load('500 34px "Inter Variable"')`);
        // The splash sizes the canvas buffer to the element's device pixels as it draws.
        await page.waitForFunction(`(() => {
          const canvas = document.getElementById("boot-splash-canvas");
          return canvas !== null && canvas.width === Math.round(canvas.clientWidth * devicePixelRatio);
        })()`);
        return await page.screenshot({
          clip: {
            x: RING_CENTER.x - CROP / 2,
            y: RING_CENTER.y - CROP / 2,
            width: CROP,
            height: CROP,
          },
        });
      } finally {
        await context.close();
      }
    },
    catch: (cause) => new MobileSplashRenderError({ step: appearance, cause }),
  });
});

export const exportMobileSplash = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const repositoryRoot = path.resolve(import.meta.dirname, "..");
  const files = {
    indexHtml: path.join(repositoryRoot, "apps/web/index.html"),
    font: path.join(repositoryRoot, INTER_FONT),
  };

  const browser = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () => chromium.launch(),
      catch: (cause) => new MobileSplashRenderError({ step: "launch", cause }),
    }),
    (browser) => Effect.promise(() => browser.close()),
  );
  yield* fs.makeDirectory(path.join(repositoryRoot, OUTPUT_DIRECTORY), { recursive: true });
  for (const appearance of ["light", "dark"] as const) {
    const png = yield* photograph(browser, files, appearance);
    const file = `${OUTPUT_DIRECTORY}/${appearance}.png`;
    yield* fs.writeFile(path.join(repositoryRoot, file), png);
    yield* Console.log(`wrote ${file}`);
  }
}).pipe(Effect.scoped);

export const exportMobileSplashCommand = Command.make(
  "export-mobile-splash",
  {},
  () => exportMobileSplash,
).pipe(
  Command.withDescription(
    "Render the mobile launch splash stills (light and dark) from the web boot splash in headless Chromium.",
  ),
);

if (import.meta.main) {
  Command.run(exportMobileSplashCommand, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
}
