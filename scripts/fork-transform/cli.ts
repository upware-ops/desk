// @effect-diagnostics nodeBuiltinImport:off - runs on a fresh checkout before `vp i`, so only Node built-ins exist.
// Phase A of the upstream-to-Desk transform. `transform` prints the tree id that the toolchain
// regenerators (formatter, i18n re-key, lockfile, generated code) take as their input.
//
//   node scripts/fork-transform/cli.ts transform <commit-ish> [--json <path>]
//   node scripts/fork-transform/cli.ts verify <tree-ish> --upstream <commit-ish> [--json <path>]
import * as NodeFS from "node:fs";
import * as NodeUtil from "node:util";

import { driftSince, resolve, transform } from "./transform.ts";
import { verify } from "./verify.ts";

const { positionals, values } = NodeUtil.parseArgs({
  allowPositionals: true,
  options: { json: { type: "string" }, upstream: { type: "string" } },
});
const [command, target] = positionals;

const writeJson = (value: unknown) => {
  if (values.json !== undefined)
    NodeFS.writeFileSync(values.json, `${JSON.stringify(value, null, 2)}\n`);
};

const run = () => {
  if (command === "transform" && target !== undefined) {
    const drift = driftSince(resolve(`${target}^{commit}`));
    if ("error" in drift) process.stderr.write(`Drift unknown: ${drift.error}\n`);
    else if (drift.changes.length > 0) {
      process.stderr.write(
        `Changed since the reviewed snapshot ${drift.reviewed}:\n${drift.changes
          .map(({ status, path, kind }) => `  ${status} ${path} (${kind})`)
          .join("\n")}\n`,
      );
    }
    const { tree, stats } = transform(target);
    writeJson({ ...stats, drift });
    process.stdout.write(`${tree}\n`);
  } else if (command === "verify" && target !== undefined && values.upstream !== undefined) {
    const report = verify(target, values.upstream);
    writeJson(report);
    for (const line of report.summary) process.stdout.write(`${line}\n`);
    for (const hit of report.unexplained) {
      process.stdout.write(`  ${hit.check} ${hit.path}: ${JSON.stringify(hit.context)}\n`);
    }
    process.exitCode = report.unexplained.length > 0 ? 1 : 0;
  } else {
    process.stderr.write(
      "usage: cli.ts transform <commit-ish> [--json <path>]\n" +
        "       cli.ts verify <tree-ish> --upstream <commit-ish> [--json <path>]\n",
    );
    process.exitCode = 2;
  }
};

try {
  run();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
