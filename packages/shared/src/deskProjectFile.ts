import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";

import { DeskProjectFile, DESK_PROJECT_FILE_SCHEMA_URL } from "@desk/contracts";

import { fromLenientJson } from "./schemaJson.ts";

export const DeskProjectFileFromJson = fromLenientJson(DeskProjectFile);

const decodeDeskProjectFile = Schema.decodeExit(DeskProjectFileFromJson);

export function parseDeskProjectFile(contents: string): DeskProjectFile | null {
  const decoded = decodeDeskProjectFile(contents);
  return Exit.isSuccess(decoded) ? decoded.value : null;
}

export function buildDeskProjectFileJsonSchema(): Record<string, unknown> {
  const document = Schema.toJsonSchemaDocument(DeskProjectFile, { onExcessProperty: "error" });
  const jsonSchema: Record<string, unknown> = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: DESK_PROJECT_FILE_SCHEMA_URL,
    ...document.schema,
  };
  if (document.definitions && Object.keys(document.definitions).length > 0) {
    jsonSchema.$defs = document.definitions;
  }
  return jsonSchema;
}
