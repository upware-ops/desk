#!/usr/bin/env node

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { Command } from "effect/cli";
import sharp from "sharp";

const PRESETS = [
  { name: "xs", amount: 0.0125 },
  { name: "sm", amount: 0.025 },
  { name: "md", amount: 0.05 },
] as const;
const SCALES = [1, 2] as const;
const TILE_CSS_PX = 128;
const OUTPUT_DIRECTORY = "apps/web/src/assets/grain";

// The design's grain-presets.glsl in float32, as GLSL highp floats are. Its sine envelope
// varies alpha by less than one 8-bit step, so its 0.945 mean is folded into the amount.
const f32 = Math.fround;
const ENVELOPE_MEAN = 0.945;
const CELLS_PER_CSS_PX = f32(f32(656.28) / f32(776));
const CELL_SIZE = f32(0.6);
const SECOND_HASH_OFFSET = f32(81.7);

const fract = (value: number) => f32(value - Math.floor(value));

const hash = (x: number, y: number) => {
  let qx = fract(f32(x * f32(0.1031)));
  let qy = fract(f32(y * f32(0.103)));
  let qz = fract(f32(x * f32(0.0973)));
  const spread = f32(
    f32(f32(qx * f32(qy + f32(33.33))) + f32(qy * f32(qz + f32(33.33)))) +
      f32(qz * f32(qx + f32(33.33))),
  );
  qx = f32(qx + spread);
  qy = f32(qy + spread);
  qz = f32(qz + spread);
  return fract(f32(f32(qx + qy) * qz));
};

const grainAt = (x: number, y: number) => {
  const cellX = Math.floor(f32(f32(f32(x) * CELLS_PER_CSS_PX) / CELL_SIZE));
  const cellY = Math.floor(f32(f32(f32(y) * CELLS_PER_CSS_PX) / CELL_SIZE));
  const first = hash(cellX, cellY);
  const second = hash(f32(cellX + SECOND_HASH_OFFSET), f32(cellY + SECOND_HASH_OFFSET));
  return f32(f32(first + second) - 1);
};

export const renderGrainTile = (amount: number, scale: number) => {
  const size = TILE_CSS_PX * scale;
  const pixels = Buffer.alloc(size * size * 4);

  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const grain = grainAt((column + 0.5) / scale, (row + 0.5) / scale);
      const alpha = Math.round(255 * Math.abs(grain) * amount * ENVELOPE_MEAN);
      const offset = (row * size + column) * 4;
      pixels.fill(alpha > 0 && grain > 0 ? 255 : 0, offset, offset + 3);
      pixels[offset + 3] = alpha;
    }
  }

  return { size, pixels };
};

export class GrainTileError extends Schema.TaggedError<GrainTileError>()("GrainTileError", {
  file: Schema.String,
  cause: Schema.Defect(),
}) {}

const encodeGrainTile = Effect.fn("grainTiles.encode")(function* (
  file: string,
  tile: ReturnType<typeof renderGrainTile>,
) {
  const png = yield* Effect.tryPromise({
    try: () =>
      sharp(tile.pixels, { raw: { width: tile.size, height: tile.size, channels: 4 } })
        .png({ palette: true, dither: 0, effort: 10, compressionLevel: 9 })
        .toBuffer(),
    catch: (cause) => new GrainTileError({ file, cause }),
  });

  const decoded = yield* Effect.tryPromise({
    try: () => sharp(png).ensureAlpha().raw().toBuffer(),
    catch: (cause) => new GrainTileError({ file, cause }),
  });
  for (let offset = 0; offset < tile.pixels.length; offset += 4) {
    const alpha = tile.pixels.readUInt8(offset + 3);
    if (decoded[offset + 3] !== alpha || (alpha > 0 && decoded[offset] !== tile.pixels[offset])) {
      return yield* new GrainTileError({
        file,
        cause: new Error("The indexed PNG does not decode to the rendered pixels."),
      });
    }
  }

  return png;
});

export const exportGrainTiles = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const repositoryRoot = yield* path.fromFileUrl(new URL("..", import.meta.url));
  yield* fs.makeDirectory(path.join(repositoryRoot, OUTPUT_DIRECTORY), { recursive: true });

  for (const preset of PRESETS) {
    for (const scale of SCALES) {
      const file = `${OUTPUT_DIRECTORY}/grain-${preset.name}${scale === 1 ? "" : `@${scale}x`}.png`;
      const png = yield* encodeGrainTile(file, renderGrainTile(preset.amount, scale));
      yield* fs.writeFile(path.join(repositoryRoot, file), png);
      yield* Console.log(`wrote ${file} (${png.length} bytes)`);
    }
  }
});

export const exportGrainTilesCommand = Command.make(
  "export-grain-tiles",
  {},
  () => exportGrainTiles,
).pipe(
  Command.withDescription(
    "Render the web grain material tiles (xs, sm, md at 1x and 2x) from the design's grain shader.",
  ),
);

if (import.meta.main) {
  Command.run(exportGrainTilesCommand, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
}
