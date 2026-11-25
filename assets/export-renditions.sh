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

cp assets/prod/desk-black-web-favicon.ico apps/marketing/public/favicon.ico
cp assets/prod/desk-black-web-favicon-16x16.png apps/marketing/public/favicon-16x16.png
cp assets/prod/desk-black-web-favicon-32x32.png apps/marketing/public/favicon-32x32.png
cp assets/prod/desk-black-web-apple-touch-180.png apps/marketing/public/apple-touch-icon.png

# sharp is a dependency of the scripts package, so it resolves from there.
(cd scripts && node --input-type=module -) <<'JS'
import * as NodeFS from "node:fs";
import sharp from "sharp";

process.chdir("..");
await sharp("assets/prod/black-macos-1024.png").webp({ quality: 90 }).toFile("apps/marketing/src/assets/icon.webp");
await sharp("assets/nightly/nightly-macos-1024.png").webp({ quality: 90 }).toFile("apps/marketing/src/assets/icon-nightly.webp");

// White silhouettes in the boxes Android's monochrome launcher layer and 24dp notification icon expect.
const mark = NodeFS.readFileSync("assets/prod/app-icon.icon/Assets/text.svg", "utf8").match(/<path[^>]*\/>/g).join("");
const silhouette = (size, left, top, width) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><g transform="translate(${left} ${top}) scale(${width / 94.3941}) translate(-15.5309 -37)">${mark}</g></svg>`,
    ),
    { density: 300 },
  )
    .resize(size, size)
    .png();
await silhouette(432, 76, 130, 279).toFile("apps/mobile/assets/android-icon-mark.png");
await silhouette(96, 16, 28, 64).toFile("apps/mobile/assets/android-notification-icon.png");
JS
