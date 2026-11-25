import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import { DESK_PROJECT_FILE_NAME, type DeskProjectFile } from "@desk/contracts";
import { DeskProjectFileFromJson } from "@desk/shared/deskProjectFile";

const decodeDeskProjectFileJson = Schema.decodeEffect(DeskProjectFileFromJson);

export class DeskProjectFileLoadError extends Schema.TaggedError<DeskProjectFileLoadError>()(
  "DeskProjectFileLoadError",
  {
    operation: Schema.Literals(["read", "decode"]),
    workspaceRoot: Schema.String,
    filePath: Schema.String,
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return `Failed to ${this.operation} ${DESK_PROJECT_FILE_NAME} at ${this.filePath}.`;
  }
}

export class DeskProjectFileLoader extends Context.Service<
  DeskProjectFileLoader,
  {
    /** Never fails; missing/unreadable/invalid files return none, with warnings for invalid files. */
    readonly load: (workspaceRoot: string) => Effect.Effect<Option.Option<DeskProjectFile>>;
  }
>()("desk/project/DeskProjectFileLoader") {}

const logDeskProjectFileLoadError = (error: DeskProjectFileLoadError) =>
  Effect.logWarning(error).pipe(
    Effect.annotateLogs({
      operation: error.operation,
      workspaceRoot: error.workspaceRoot,
      filePath: error.filePath,
      errorTag: error._tag,
    }),
  );

/** @public */
export const make = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const load: DeskProjectFileLoader["Service"]["load"] = Effect.fn("DeskProjectFileLoader.load")(
    function* (workspaceRoot) {
      const filePath = path.join(workspaceRoot, DESK_PROJECT_FILE_NAME);
      const raw = yield* fileSystem.readFileString(filePath).pipe(
        Effect.asSome,
        Effect.catchTags({
          PlatformError: (error) =>
            error.reason._tag === "NotFound"
              ? Effect.succeed(Option.none<string>())
              : logDeskProjectFileLoadError(
                  new DeskProjectFileLoadError({
                    operation: "read",
                    workspaceRoot,
                    filePath,
                    cause: error,
                  }),
                ).pipe(Effect.as(Option.none<string>())),
        }),
      );
      if (Option.isNone(raw)) {
        return Option.none<DeskProjectFile>();
      }
      return yield* decodeDeskProjectFileJson(raw.value).pipe(
        Effect.asSome,
        Effect.catchTags({
          SchemaError: (error) =>
            logDeskProjectFileLoadError(
              new DeskProjectFileLoadError({
                operation: "decode",
                workspaceRoot,
                filePath,
                cause: error,
              }),
            ).pipe(Effect.as(Option.none<DeskProjectFile>())),
        }),
      );
    },
  );

  return DeskProjectFileLoader.of({ load });
});

export const layer = Layer.effect(DeskProjectFileLoader, make);
