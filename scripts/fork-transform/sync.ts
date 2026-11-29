import { SYNC_IDENTITY, commitDates, commitTree, regenerate } from "./phase-b.ts";
import { UPSTREAM_URL, git, resolve } from "./transform.ts";
import { verify } from "./verify.ts";

export const MIRROR_BRANCH = "upstream-renamed";
const TRAILER = "Upstream-Commit";
const NO_COMMIT = "0".repeat(40);
const TOOL = "scripts/fork-transform";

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

const mirroredUpstream = (mirrorCommit: string) =>
  git(["log", "-1", `--format=%(trailers:key=${TRAILER},valueonly)`, mirrorCommit])
    .toString()
    .trim();

export const mergedMirror = (main: string, upstream: string, log: (line: string) => void) => {
  const mirror = git([
    "rev-list",
    "-1",
    "--topo-order",
    `--author=<${SYNC_IDENTITY.email}>`,
    `--grep=^${TRAILER}: `,
    `${main}^{commit}`,
  ])
    .toString()
    .trim();
  if (mirror === "") throw new Error(`${main} has no mirror commit in its history`);
  const mirrored = mirroredUpstream(mirror);
  if (mirrored !== resolve(`${upstream}^{commit}`)) {
    throw new Error(
      `${main} last merged mirror ${mirror}, which mirrors ${mirrored}, not ${upstream}`,
    );
  }

  const branch = `refs/heads/${MIRROR_BRANCH}`;
  if (tryResolve(branch) === undefined) {
    log(
      `note: ${branch} does not exist here, so verify cannot check that ${mirror} is on it; fetch it with git fetch origin ${MIRROR_BRANCH}:${MIRROR_BRANCH}`,
    );
    return mirror;
  }
  try {
    git(["merge-base", "--is-ancestor", mirror, branch]);
  } catch (error) {
    throw new Error(
      `${main} last merged mirror ${mirror}, which is not on ${branch}: the sync was rebased or its mirror commit dropped after the merge, or ${branch} is behind origin (git fetch origin ${MIRROR_BRANCH}:${MIRROR_BRANCH})`,
      { cause: error },
    );
  }
  return mirror;
};

// One mirror commit holding T(upstream), on the mirror branch and nowhere else.
export const sync = (
  options: {
    readonly to: string | undefined;
    readonly work: string;
    readonly branch: string;
    readonly init: boolean;
    readonly dryRun: boolean;
  },
  phaseA: (commit: string) => { readonly tree: string },
  log: (line: string) => void,
) => {
  if (!options.dryRun && git(["status", "--porcelain", "--", TOOL]).length > 0) {
    throw new Error(`${TOOL} has uncommitted changes: commit them first, or pass --dry-run`);
  }
  const ref = `refs/heads/${options.branch}`;
  const tip = tryResolve(ref);
  if (tip === undefined && !options.init) {
    throw new Error(
      `${ref} does not exist here: fetch it first with git fetch origin ${options.branch}:${options.branch}, or pass --init to start a new mirror`,
    );
  }
  if (tip !== undefined && options.init) {
    throw new Error(`--init starts a new mirror, but ${ref} exists`);
  }
  const tool = resolve(`HEAD:${TOOL}`);
  const target = upstreamTarget(options.to);
  log(`upstream ${target}`);
  const previous = tip === undefined ? undefined : mirroredUpstream(tip);
  if (tip !== undefined && !/^[0-9a-f]{40}$/.test(previous ?? "")) {
    throw new Error(`${ref} does not end in a mirror commit with an ${TRAILER} trailer`);
  }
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
  const sameUpstream = tip !== undefined && previous === target;
  if (sameUpstream && phaseB.tree === resolve(`${tip}^{tree}`)) {
    return { target, branch: ref, commit: tip, upToDate: true, phaseA: a, phaseB, verify: report };
  }

  // No upstream subjects: GitHub links their issue numbers, URLs and mentions back to upstream.
  const paragraphs = [
    sameUpstream
      ? `Re-mirror upstream ${target.slice(0, 10)} with changed rules`
      : `Mirror upstream ${target.slice(0, 10)} through the Desk transform`,
  ];
  if (previous !== undefined && !sameUpstream) {
    const count = git(["rev-list", "--count", `${previous}..${target}`])
      .toString()
      .trim();
    paragraphs.push(`Upstream commits since ${previous.slice(0, 10)}: ${count}`);
  }
  paragraphs.push(
    [
      `${TRAILER}: ${target}`,
      `Transform-Tool: ${tool}`,
      ...Object.entries(phaseB.toolchain).map(([name, version]) => `Toolchain: ${name} ${version}`),
    ].join("\n"),
  );
  const message = `${paragraphs.join("\n\n")}\n`;
  const commit = commitTree(phaseB.tree, tip ?? target, message, commitDates(target));
  if (!options.dryRun) {
    git(["update-ref", ref, commit, tip ?? NO_COMMIT]);
    // Upstream commits are reachable from no branch; this ref keeps them from gc.
    git(["update-ref", "refs/fork-transform/upstream", target]);
  }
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
