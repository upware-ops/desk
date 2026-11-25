import {
  threadRuntimeCanArchive,
  type ThreadRuntimeSummary,
} from "@desk/client-runtime/state/models";

export function threadCanArchive(runtime: ThreadRuntimeSummary | null | undefined): boolean {
  return threadRuntimeCanArchive(runtime);
}
