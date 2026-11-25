import { commitDates, commitTree, mirrorMessageBody, regenerate } from "./phase-b.ts";
import { git, resolve } from "./transform.ts";
import { verify } from "./verify.ts";

export const UPSTREAM_URL = "https://github.com/pingdotgg/t3code.git";
export const MIRROR_BRANCH = "upstream-renamed";
const TRAILER = "Upstream-Commit";
const NO_COMMIT = "0".repeat(40);

const tryResolve = (revision: string) => {
  try {
    return resolve(revision);
  } catch {
    return undefined;
  }
};

const fetchCommit = (commit: string) =>
  git([
    "-c",
    "gc.auto=0",
    "-c",
    "maintenance.auto=false",
    "fetch",
    "--quiet",
    "--no-tags",
    "--no-write-fetch-head",
    UPSTREAM_URL,
    commit,
  ]);

// The upstream commit to mirror, fetched by URL only when it is not here yet.
const upstreamTarget = (to: string | undefined) => {
  if (to !== undefined) {
    const local = tryResolve(`${to}^{commit}`);
    if (local !== undefined) return local;
    if (!/^[0-9a-f]{40}$/.test(to))
      throw new Error(`${to} is not a local commit or a full commit id`);
    fetchCommit(to);
    return resolve(`${to}^{commit}`);
  }
  const head = git(["ls-remote", UPSTREAM_URL, "refs/heads/main"]).toString().split(/\s/)[0] ?? "";
  if (!/^[0-9a-f]{40}$/.test(head)) throw new Error(`${UPSTREAM_URL} has no main branch`);
  if (tryResolve(`${head}^{commit}`) === undefined) fetchCommit(head);
  return head;
};

export const mirroredUpstream = (mirrorCommit: string) =>
  git(["log", "-1", `--format=%(trailers:key=${TRAILER},valueonly)`, mirrorCommit])
    .toString()
    .trim();

// One mirror commit holding T(upstream), on the mirror branch and nowhere else.
export const sync = (
  options: {
    readonly to: string | undefined;
    readonly work: string;
    readonly branch: string;
    readonly dryRun: boolean;
  },
  phaseA: (commit: string) => { readonly tree: string },
  log: (line: string) => void,
) => {
  const target = upstreamTarget(options.to);
  const ref = `refs/heads/${options.branch}`;
  const tip = tryResolve(ref);
  const previous = tip === undefined ? undefined : mirroredUpstream(tip);
  if (tip !== undefined && !/^[0-9a-f]{40}$/.test(previous ?? "")) {
    throw new Error(`${ref} does not end in a mirror commit with an ${TRAILER} trailer`);
  }
  if (previous === target) return { target, branch: ref, commit: tip, upToDate: true };
  if (previous !== undefined) {
    try {
      git(["merge-base", "--is-ancestor", previous, target]);
    } catch (error) {
      throw new Error(`${target} does not descend from ${previous}, which ${ref} mirrors`, {
        cause: error,
      });
    }
  }

  const a = phaseA(target);
  log(`phase A tree ${a.tree}`);
  const phaseB = regenerate(target, a.tree, options.work, log);
  const report = verify(phaseB.tree, target);
  if (report.unexplained.length > 0) {
    return { target, branch: ref, phaseA: a, phaseB, verify: report, failed: true };
  }

  const subjects = git([
    "log",
    "--first-parent",
    "--reverse",
    "--format=%s",
    ...(previous === undefined ? ["-1", target] : [`${previous}..${target}`]),
  ])
    .toString()
    .trim()
    .split("\n");
  const message = `Mirror upstream ${target.slice(0, 10)} through the Desk transform\n\n${
    previous === undefined ? "Upstream commit:" : `Upstream commits since ${previous.slice(0, 10)}:`
  }\n${mirrorMessageBody(subjects)}\n\n${TRAILER}: ${target}\n`;
  if (/#\d/.test(message)) throw new Error("the mirror message still links an upstream number");
  const commit = commitTree(phaseB.tree, tip ?? target, message, commitDates(target));
  if (!options.dryRun) git(["update-ref", ref, commit, tip ?? NO_COMMIT]);
  return {
    target,
    branch: ref,
    commit,
    dryRun: options.dryRun,
    message,
    phaseA: a,
    phaseB,
    verify: report,
  };
};
