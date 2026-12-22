// oxlint-disable effecttsgo/node-builtin-import -- runs on a fresh checkout before `vp i`, so only Node built-ins exist.
// The upstream-to-Desk transform: phase A rewrites git objects, phase B runs the toolchain's
// regenerators in a worktree, verify checks a result, sync commits T(upstream) to the mirror branch.
import * as NodeFS from "node:fs";
import * as NodeUtil from "node:util";

import { regenerate } from "./phase-b.ts";
import { REVIEWED_UPSTREAM } from "./rules.ts";
import { MIRROR_BRANCH, mergedMirror, sync } from "./sync.ts";
import {
  REVIEWED_MISSING,
  driftSince,
  resolve,
  reviewedSnapshot,
  rewriteSnapshot,
  ruleDrift,
  transform,
  type RuleStat,
} from "./transform.ts";
import { verify } from "./verify.ts";

const USAGE = `usage: cli.ts transform <commit-ish> (--work <dir> | --phase-a) [--json <path>]
       cli.ts verify <tree-ish> --upstream <commit-ish> [--mainline] [--json <path>]
       cli.ts sync --work <dir> [--to <commit>] [--branch <name>] [--init] [--dry-run] [--json <path>]
`;

const say = (line: string) => process.stderr.write(`${line}\n`);

const reportDrift = (commit: string) => {
  const drift = driftSince(commit);
  if ("error" in drift) say(`Drift unknown: ${drift.error}`);
  else if (drift.changes.length > 0) {
    say(`Changed since the reviewed snapshot ${drift.reviewed}:`);
    for (const { status, path, kind } of drift.changes) say(`  ${status} ${path} (${kind})`);
  }
  return drift;
};

const reportRuleDrift = (commit: string, rules: ReadonlyArray<RuleStat>) => {
  const reviewed = reviewedSnapshot();
  if (reviewed === undefined) {
    say(`Rule drift unknown: ${REVIEWED_MISSING}`);
    return { error: REVIEWED_MISSING };
  }
  if (commit === reviewed) return [];
  const changes = ruleDrift(rules, rewriteSnapshot(reviewed).stats.rules);
  if (changes.length > 0) {
    say(`Rule matches/files changed since ${REVIEWED_UPSTREAM.slice(0, 10)}:`);
    for (const change of changes) {
      const before =
        change.reviewed === null ? "new" : `${change.reviewed.matches}/${change.reviewed.files}`;
      const tags = [change.anchored ? "anchored" : "", change.dropped ? "lost matches" : ""]
        .filter(Boolean)
        .join(", ");
      say(
        `  ${change.id}${tags ? ` (${tags})` : ""}: ${before} -> ${change.now.matches}/${change.now.files}`,
      );
    }
  }
  return changes;
};

const reportVerify = (report: ReturnType<typeof verify>) => {
  for (const line of report.summary) say(line);
  if (report.newTokens === null) say(`New identifiers unknown: ${REVIEWED_MISSING}`);
  else if (report.newTokens.glued.length + report.newTokens.identifiers.length > 0) {
    say(
      `New identifiers since ${REVIEWED_UPSTREAM.slice(0, 10)} (review, then raise REVIEWED_UPSTREAM):`,
    );
    for (const token of [...report.newTokens.glued, ...report.newTokens.identifiers])
      say(`  ${token}`);
  }
  if (report.divergence.length > 0) {
    say("Upstream-derived paths changed or dropped since the mirror (divergence, not a failure):");
    for (const { check, path } of report.divergence) say(`  ${check} ${path}`);
  }
  if (report.forkOwnedNotProvided.length > 0) {
    say("Fork-owned upstream paths left out on purpose (FORK_OWNED_NOT_PROVIDED):");
    for (const path of report.forkOwnedNotProvided) say(`  ${path}`);
  }
  const byCheck = Map.groupBy(report.unexplained, ({ check }) => check.split(" ")[0] ?? check);
  for (const [id, hits] of byCheck) {
    for (const hit of hits) say(`  ${hit.check} ${hit.path}: ${JSON.stringify(hit.context)}`);
    const finds = report.finds[id];
    if (finds !== undefined) say(`    ${id} finds ${finds}`);
  }
};

// Phase A, with its drift reported even when an anchored rule fails it.
const phaseA = (commit: string) => {
  const drift = reportDrift(commit);
  try {
    const result = transform(commit);
    return { ...result, drift, ruleDrift: reportRuleDrift(commit, result.stats.rules) };
  } catch (error) {
    reportRuleDrift(commit, rewriteSnapshot(commit).stats.rules);
    throw error;
  }
};

const main = (argv: ReadonlyArray<string>) => {
  let parsed;
  try {
    parsed = NodeUtil.parseArgs({
      args: [...argv],
      allowPositionals: true,
      options: {
        json: { type: "string" },
        upstream: { type: "string" },
        work: { type: "string" },
        to: { type: "string" },
        branch: { type: "string" },
        "phase-a": { type: "boolean" },
        mainline: { type: "boolean" },
        init: { type: "boolean" },
        "dry-run": { type: "boolean" },
      },
    });
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n${USAGE}`);
    return 2;
  }
  const { positionals, values } = parsed;
  const [command, target] = positionals;
  const writeJson = (value: unknown) => {
    if (values.json !== undefined)
      NodeFS.writeFileSync(values.json, `${JSON.stringify(value, null, 2)}\n`);
  };

  if (
    command === "transform" &&
    target !== undefined &&
    (values.work !== undefined) !== (values["phase-a"] === true)
  ) {
    const commit = resolve(`${target}^{commit}`);
    const a = phaseA(commit);
    if (values.work === undefined) {
      writeJson({
        phaseA: { tree: a.tree, stats: a.stats },
        drift: a.drift,
        ruleDrift: a.ruleDrift,
      });
      process.stdout.write(`${a.tree}\n`);
      return 0;
    }
    say(`phase A tree ${a.tree}`);
    const b = regenerate(commit, a.tree, values.work, say);
    const report = verify(b.tree, commit);
    reportVerify(report);
    writeJson({
      phaseA: { tree: a.tree, stats: a.stats },
      phaseB: b,
      verify: report,
      drift: a.drift,
      ruleDrift: a.ruleDrift,
    });
    if (report.unexplained.length > 0) {
      say(`verify failed on ${b.tree}`);
      return 1;
    }
    process.stdout.write(`${b.tree}\n`);
    return 0;
  }
  if (command === "verify" && target !== undefined && values.upstream !== undefined) {
    const report = verify(
      target,
      values.upstream,
      values.mainline === true ? { mirror: mergedMirror(target, values.upstream, say) } : {},
    );
    writeJson(report);
    reportVerify(report);
    return report.unexplained.length > 0 ? 1 : 0;
  }
  if (command === "sync" && target === undefined && values.work !== undefined) {
    const result = sync(
      {
        to: values.to,
        work: values.work,
        branch: values.branch ?? MIRROR_BRANCH,
        init: values.init === true,
        dryRun: values["dry-run"] === true,
      },
      phaseA,
      say,
    );
    writeJson(result);
    if ("verify" in result && result.verify !== undefined) reportVerify(result.verify);
    if ("failed" in result) return 1;
    if ("upToDate" in result) say(`${result.branch} already mirrors ${result.target}`);
    else
      say(
        `${result.dryRun ? "would commit" : "committed"} ${result.commit} on ${result.branch}\n${result.message}`,
      );
    process.stdout.write(`${result.commit}\n`);
    return 0;
  }
  process.stderr.write(USAGE);
  return 2;
};

if (import.meta.main) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
