import {
  DESK_PROJECT_FILE_NAME,
  type EnvironmentId,
  type DeskProjectFile,
  type DeskProjectFileScript,
} from "@desk/contracts";
import { parseDeskProjectFile } from "@desk/shared/deskProjectFile";

import { useProjectFileQuery } from "~/components/files/projectFilesQueryState";

const NO_SCRIPTS: ReadonlyArray<DeskProjectFileScript> = [];

export interface DeskProjectFileState {
  status: "loading" | "missing" | "invalid" | "valid";
  file: DeskProjectFile | null;
  scripts: ReadonlyArray<DeskProjectFileScript>;
}

export function useDeskProjectFileState(
  environmentId: EnvironmentId,
  cwd: string | null,
): DeskProjectFileState {
  const query = useProjectFileQuery(environmentId, cwd ?? "", DESK_PROJECT_FILE_NAME, cwd !== null);
  const contents = query.data && !query.data.truncated ? query.data.contents : null;
  const isPending = query.isPending;
  if (contents === null) {
    return {
      status: isPending ? "loading" : "missing",
      file: null,
      scripts: NO_SCRIPTS,
    } as const;
  }
  const file = parseDeskProjectFile(contents);
  if (file === null) {
    return { status: "invalid", file: null, scripts: NO_SCRIPTS } as const;
  }
  return { status: "valid", file, scripts: file.scripts ?? NO_SCRIPTS } as const;
}

export function useDeskProjectFileScripts(
  environmentId: EnvironmentId,
  cwd: string | null,
): ReadonlyArray<DeskProjectFileScript> {
  return useDeskProjectFileState(environmentId, cwd).scripts;
}
