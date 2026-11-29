import {
  DESK_PROJECT_FILE_NAME,
  type EnvironmentId,
  type ProjectReadFileResult,
  type DeskProjectFile,
} from "@desk/contracts";
import { parseDeskProjectFile } from "@desk/shared/deskProjectFile";
import { executeAtomQuery } from "@desk/client-runtime/state/runtime";
import { AsyncResult } from "effect/reactivity";

import {
  getProjectFileQueryAtom,
  resolveProjectFileQueryData,
} from "~/components/files/projectFilesQueryState";
import { appAtomRegistry } from "~/rpc/atomRegistry";

function toDeskProjectFile(
  environmentId: EnvironmentId,
  workspaceRoot: string,
  result: ProjectReadFileResult | null,
): DeskProjectFile | null {
  const data = resolveProjectFileQueryData(
    environmentId,
    workspaceRoot,
    DESK_PROJECT_FILE_NAME,
    result,
  );
  if (data === null || data.exists === false || data.truncated) return null;
  return parseDeskProjectFile(data.contents);
}

export async function readDeskProjectFile(
  environmentId: EnvironmentId,
  workspaceRoot: string,
  signal?: AbortSignal,
): Promise<DeskProjectFile | null> {
  const result = await executeAtomQuery(
    appAtomRegistry,
    getProjectFileQueryAtom(environmentId, workspaceRoot, DESK_PROJECT_FILE_NAME),
    { reportDefect: false, reportFailure: false, signal },
  );
  return toDeskProjectFile(
    environmentId,
    workspaceRoot,
    result._tag === "Success" ? result.value : null,
  );
}

/** The project's desk.json from an earlier read, or `undefined` when none has loaded yet. */
export function peekDeskProjectFile(
  environmentId: EnvironmentId,
  workspaceRoot: string,
): DeskProjectFile | null | undefined {
  const result = appAtomRegistry.get(
    getProjectFileQueryAtom(environmentId, workspaceRoot, DESK_PROJECT_FILE_NAME),
  );
  return AsyncResult.isSuccess(result)
    ? toDeskProjectFile(environmentId, workspaceRoot, result.value)
    : undefined;
}
