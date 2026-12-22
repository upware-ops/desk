#!/bin/sh
# Renders the icons that `vp run icons:export` and `vp run icons:export:android` leave out.
# Needs macOS, Xcode (tested with 27.2) and the repository's dependencies installed.
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# actool bakes a pre-Tahoe rendition into Assets.car for older macOS; private CoreUI reads it back.
for pair in dev:blueprint nightly:nightly prod:black; do
  variant=${pair%%:*}
  rm -rf "$work/AppIcon.icon" "$work/out"
  mkdir "$work/out"
  cp -R "assets/$variant/app-icon.icon" "$work/AppIcon.icon"
  xcrun actool "$work/AppIcon.icon" --compile "$work/out" --platform macosx \
    --minimum-deployment-target 11.0 --app-icon AppIcon \
    --output-partial-info-plist "$work/out/partial.plist" >/dev/null
  osascript -l JavaScript - "$work/out/Assets.car" "assets/$variant/${pair#*:}-macos-1024.png" <<'JXA'
ObjC.import("AppKit");
function run([car, out]) {
  $.NSBundle.bundleWithPath("/System/Library/PrivateFrameworks/CoreUI.framework").load;
  const catalog = $.NSClassFromString("CUICatalog").alloc.initWithURLError($.NSURL.fileURLWithPath(car), null);
  const images = catalog.imagesWithName("AppIcon");
  for (let i = 0; i < images.count; i++) {
    const image = images.objectAtIndex(i);
    if (Number($.CGImageGetWidth(image.image)) === 1024 && Number(image.scale) === 1) {
      const rep = $.NSBitmapImageRep.alloc.initWithCGImage(image.image);
      rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $()).writeToFileAtomically(out, true);
      return;
    }
  }
  throw new Error(`${car} has no 1024px AppIcon rendition`);
}
JXA
done

for site in marketing docs; do
  cp assets/prod/desk-black-web-favicon.ico "apps/$site/public/favicon.ico"
  cp assets/prod/desk-black-web-apple-touch-180.png "apps/$site/public/apple-touch-icon.png"
done
cp assets/prod/desk-black-web-favicon-16x16.png apps/marketing/public/favicon-16x16.png
cp assets/prod/desk-black-web-favicon-32x32.png apps/marketing/public/favicon-32x32.png
cp assets/prod/app-icon.icon/Assets/text.svg apps/mobile-nitro/ios/ReactNitro/AppIcon.icon/Assets/text.svg
cp apps/mobile/assets/android-icon-foreground.png apps/mobile-nitro/android/app/src/main/res/drawable-nodpi/ic_launcher_foreground.png

# sharp is a dependency of the scripts package, so it resolves from there.
(cd scripts && node --input-type=module -) <<'JS'
import * as NodeFS from "node:fs";
import sharp from "sharp";
import { duration, layers, motion } from "../packages/client-runtime/src/welcomeMotion.ts";

process.chdir("..");
await sharp("assets/prod/black-macos-1024.png").webp({ quality: 90 }).toFile("apps/marketing/src/assets/icon.webp");
await sharp("assets/nightly/nightly-macos-1024.png").webp({ quality: 90 }).toFile("apps/marketing/src/assets/icon-nightly.webp");

const svg = (width, height, inner) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${inner}</svg>`,
    ),
    { density: 300 },
  ).resize(width, height);

const mark = NodeFS.readFileSync("assets/prod/app-icon.icon/Assets/text.svg", "utf8").match(/<path[^>]*\/>/g).join("");
const flatMark = (width, height, left, top, markWidth, fill = "white") =>
  svg(
    width,
    height,
    `<g transform="translate(${left} ${top}) scale(${markWidth / 94.3941}) translate(-15.5309 -37)">${mark.replaceAll('fill="white"', `fill="${fill}"`)}</g>`,
  ).png();

// The box Android's 24dp notification icon expects.
await flatMark(96, 96, 16, 28, 64).toFile("apps/mobile/assets/android-notification-icon.png");

// The mobile welcome art, 3 px per unit; welcome.jpg is the last frame of its motion.
const art = "apps/mobile/assets/welcome-motion";
await flatMark(420, 324, 38, 63, 345).toFile(`${art}/mark.png`);
await flatMark(420, 324, 38, 63, 345, "black").toFile(`${art}/light/mark.png`);

const welcomeFrame = (folder, background, ms) =>
  svg(
    1920,
    1140,
    `<rect width="100%" height="100%" fill="${background}"/>` +
      layers
        .map((layer) => {
          const { x, y, opacity, scaleX, scaleY, rotation } = motion(layer, ms);
          const [width, height] = [layer.width * 3, layer.height * 3];
          const type = layer.name === "horizon" ? "jpg" : "png";
          const data = NodeFS.readFileSync(`${folder}/${layer.name}.${type}`, "base64");
          const place = `translate(${x * 3 + width / 2} ${y * 3 + height / 2}) rotate(${(rotation * 180) / Math.PI}) scale(${scaleX} ${scaleY}) translate(${-width / 2} ${-height / 2})`;
          return `<image width="${width}" height="${height}" preserveAspectRatio="none" opacity="${opacity}" transform="${place}" href="data:image/${type === "jpg" ? "jpeg" : type};base64,${data}"/>`;
        })
        .join(""),
  ).removeAlpha();
await welcomeFrame(art, "#000", duration).jpeg({ quality: 90 }).toFile("apps/mobile/assets/welcome.jpg");
JS
