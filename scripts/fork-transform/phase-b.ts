// oxlint-disable effecttsgo/node-builtin-import -- drives the repository's own tools from outside the tree it regenerates, before and around its install.
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import {
  REFERENCES,
  applyRules,
  git,
  matchesAny,
  readTree,
  renamePath,
  resolve,
} from "./transform.ts";

export const SYNC_IDENTITY = { name: "Desk Upstream Sync", email: "sync@desk.invalid" };

interface Work {
  readonly dir: string;
  readonly upstream: string;
}

type Catalog = Record<string, unknown>;

const LOCKFILE = "pnpm-lock.yaml";
const I18N_APPS = ["apps/web", "apps/mobile", "apps/desktop"];
const BUDGET_TEST = "src/provider/AgentContextBudget.test.ts";
const BUDGET_FILE = "src/provider/agentContextBudget.json";
// The directories scripts/mobile-native-static-check.ts does not lint.
const KOTLIN_SKIPPED_DIRS = new Set([
  ".expo",
  ".git",
  "build",
  "DerivedData",
  "nitrogen",
  "node_modules",
  "Pods",
  "Vendor",
]);

const tail = (text: string) => text.trim().split("\n").slice(-12).join("\n");

// Host shells leak T3CODE_* and other session variables, git hooks export GIT_DIR and
// GIT_INDEX_FILE, and CI=true would freeze the lockfile.
const childEnv = (dirs: ReadonlyArray<string> = []) => {
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined && !/^(?:T3CODE_|DESK_|GIT_|CI$|GITHUB_ACTIONS$)/.test(name)) {
      env[name] = value;
    }
  }
  const path = [...dirs, env.PATH ?? ""].join(NodePath.delimiter);
  return { ...env, PATH: path, VP_GIT_HOOKS: "0", TZ: "UTC", NO_COLOR: "1", FORCE_COLOR: "0" };
};

const run = (
  work: Work,
  command: string,
  args: ReadonlyArray<string>,
  options: { readonly cwd?: string; readonly binDirs?: ReadonlyArray<string> } = {},
) => {
  const cwd = NodePath.join(work.dir, options.cwd ?? ".");
  const result = NodeChildProcess.spawnSync(command, args, {
    cwd,
    env: childEnv((options.binDirs ?? []).map((dir) => NodePath.join(work.dir, dir))),
    encoding: "utf8",
    maxBuffer: 2 ** 30,
    timeout: 45 * 60_000,
  });
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(" ")} (in ${options.cwd ?? "."}) exited ${result.error?.message ?? result.status ?? result.signal}:\n${tail(`${result.stdout ?? ""}\n${result.stderr ?? ""}`)}`,
    );
  }
  return result.stdout;
};

const TOOLCHAIN = ["node", "pnpm", "vp", "cargo", "ktlint", "detekt", "swiftlint"];

const toolchain = (work: Work) => {
  const versions: Record<string, string> = {};
  for (const tool of TOOLCHAIN) {
    let output: string;
    try {
      output = run(work, tool, ["--version"]);
    } catch (error) {
      throw new Error(
        `phase B preflight: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
    const version = /\d+(?:\.\d+)+/.exec(output)?.[0];
    if (version === undefined)
      throw new Error(`phase B preflight: ${tool} --version printed no version:\n${output}`);
    versions[tool] = version;
  }
  if (`v${versions.node}` !== process.version)
    throw new Error(
      `phase B preflight: node on PATH is ${versions.node}, this is ${process.version}`,
    );
  return versions;
};

const readJson = (work: Work, path: string) =>
  JSON.parse(NodeFS.readFileSync(NodePath.join(work.dir, path), "utf8"));
const writeJson = (work: Work, path: string, value: unknown) =>
  NodeFS.writeFileSync(NodePath.join(work.dir, path), `${JSON.stringify(value, null, 2)}\n`);
const upstreamText = (work: Work, path: string) =>
  git(["show", `${work.upstream}:${path}`]).toString("utf8");

// A package.json script run the way pnpm runs it, without vp's task cache.
const script = (
  work: Work,
  upstreamDir: string,
  name: string,
  extra: ReadonlyArray<string> = [],
) => {
  const dir = renamePath(upstreamDir);
  const command: unknown = readJson(work, NodePath.join(dir, "package.json")).scripts?.[name];
  if (typeof command !== "string") throw new Error(`${dir}/package.json has no ${name} script`);
  return run(work, "sh", ["-c", [command, ...extra].join(" ")], {
    cwd: dir,
    binDirs: [NodePath.join(dir, "node_modules/.bin"), "node_modules/.bin"],
  });
};

export const commitTree = (
  tree: string,
  parent: string,
  message: string,
  dates: { readonly author: string; readonly committer: string },
) =>
  git(["commit-tree", tree, "-p", parent, "-F", "-"], {
    input: message,
    env: {
      GIT_AUTHOR_NAME: SYNC_IDENTITY.name,
      GIT_AUTHOR_EMAIL: SYNC_IDENTITY.email,
      GIT_AUTHOR_DATE: dates.author,
      GIT_COMMITTER_NAME: SYNC_IDENTITY.name,
      GIT_COMMITTER_EMAIL: SYNC_IDENTITY.email,
      GIT_COMMITTER_DATE: dates.committer,
    },
  })
    .toString()
    .trim();

export const commitDates = (commit: string) => {
  const [author = "", committer = ""] = git([
    "log",
    "-1",
    "--format=%ad%n%cd",
    "--date=raw",
    commit,
  ])
    .toString()
    .trim()
    .split("\n");
  return { author, committer };
};

const checkout = (work: Work, commit: string) =>
  git(["-c", "core.hooksPath=/dev/null", "checkout", "--quiet", "--detach", "--force", commit], {
    cwd: work.dir,
  });

const capture = (work: Work) => {
  git(["add", "--all"], { cwd: work.dir });
  return git(["write-tree"], { cwd: work.dir }).toString().trim();
};

const changedPaths = (from: string, to: string) =>
  git(["diff-tree", "-r", "-z", "--no-renames", "--name-status", from, to])
    .toString("utf8")
    .split("\0")
    .filter(Boolean)
    .reduce<Array<string>>((lines, field, index, fields) => {
      if (index % 2 === 0) lines.push(`${field} ${fields[index + 1] ?? ""}`);
      return lines;
    }, []);

const discover = (tree: string, file: string) =>
  readTree(tree)
    .map(({ path }) => path)
    .filter((path) => NodePath.posix.basename(path) === file && !matchesAny(path, [REFERENCES]))
    .map((path) => NodePath.posix.dirname(path));

// Every upstream line that is gone must come back as the content rules rename it, and nothing
// else may be added: a re-resolved package changes its version, integrity or edges.
export const auditLines = (before: string, after: string) => {
  const added = new Map<string, number>();
  for (const line of after.split("\n")) added.set(line, (added.get(line) ?? 0) + 1);
  const removed: Array<string> = [];
  for (const line of before.split("\n")) {
    const left = added.get(line) ?? 0;
    if (left > 0) added.set(line, left - 1);
    else removed.push(line);
  }
  let renamed = 0;
  const unexplained: Array<string> = [];
  for (const line of removed) {
    const to = applyRules(line, "lockfile").text;
    const left = added.get(to) ?? 0;
    if (to !== line && left > 0) {
      added.set(to, left - 1);
      renamed++;
    } else unexplained.push(`removed ${line}`);
  }
  for (const [line, left] of added) {
    for (let count = 0; count < left; count++) unexplained.push(`added ${line}`);
  }
  return { renamed, unexplained };
};

// The checksum of the renamed .pnpmfile.cjs changes with it; it is reported, not audited.
const PNPMFILE_CHECKSUM = /^pnpmfileChecksum: (.*)$/m;

const sha256 = (text: string) => NodeCrypto.createHash("sha256").update(text).digest("hex");

// pnpm names a patched package by the checksum of its patch, which phase A may have renamed.
const withPatchChecksums = (work: Work, lockfile: string) =>
  readTree(work.upstream)
    .map(({ path }) => path)
    .filter((path) => path.startsWith("patches/"))
    .reduce((text, path) => {
      const patch = NodeFS.readFileSync(NodePath.join(work.dir, renamePath(path)), "utf8");
      return text.replaceAll(sha256(upstreamText(work, path)), sha256(patch));
    }, lockfile);

const auditPnpmLock = (work: Work) => {
  const before = withPatchChecksums(work, upstreamText(work, LOCKFILE));
  const after = NodeFS.readFileSync(NodePath.join(work.dir, LOCKFILE), "utf8");
  const audit = auditLines(
    before.replace(PNPMFILE_CHECKSUM, ""),
    after.replace(PNPMFILE_CHECKSUM, ""),
  );
  if (audit.unexplained.length > 0)
    throw new Error(`lockfile lines changed: ${audit.unexplained.slice(0, 20).join("; ")}`);
  return {
    ...audit,
    pnpmfileChecksum: {
      before: PNPMFILE_CHECKSUM.exec(before)?.[1] ?? null,
      after: PNPMFILE_CHECKSUM.exec(after)?.[1] ?? null,
    },
  };
};

const auditCargoLock = (work: Work, dir: string) => {
  const audit = auditLines(
    upstreamText(work, `${dir}/Cargo.lock`),
    NodeFS.readFileSync(NodePath.join(work.dir, renamePath(dir), "Cargo.lock"), "utf8"),
  );
  if (audit.unexplained.length > 0)
    throw new Error(`${dir}/Cargo.lock changed: ${audit.unexplained.slice(0, 20).join("; ")}`);
  return { dir: renamePath(dir), ...audit };
};

// gt's key: the first 16 hex digits of sha256 over key-sorted JSON (generaltranslation hashSource).
const stable = (value: unknown): string | undefined => {
  if (value === undefined) return undefined;
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => stable(item) ?? "null").join(",")}]`;
  const fields = Object.keys(value)
    .sort()
    .flatMap((key) => {
      const encoded = stable((value as Record<string, unknown>)[key]);
      return encoded === undefined ? [] : [`${JSON.stringify(key)}:${encoded}`];
    });
  return `{${fields.join(",")}}`;
};
const sanitizeJsx = (children: unknown): unknown => {
  if (Array.isArray(children)) return children.map(sanitizeJsx);
  if (children === null || typeof children !== "object") return children;
  const node = children as Record<string, unknown>;
  if (typeof node.v === "string") return { ...(node.k ? { k: node.k } : {}), v: node.v };
  const branches = (node.d as { b?: Record<string, unknown>; t?: unknown } | undefined) ?? {};
  return {
    ...(node.c ? { c: sanitizeJsx(node.c) } : {}),
    ...(branches.b
      ? { b: Object.fromEntries(Object.entries(branches.b).map(([k, v]) => [k, sanitizeJsx(v)])) }
      : {}),
    ...(branches.t ? { t: branches.t } : {}),
  };
};
const gtKey = (source: unknown, format: string, context: string | undefined) =>
  NodeCrypto.createHash("sha256")
    .update(
      stable({
        source: format === "JSX" ? sanitizeJsx(source) : source,
        ...(context ? { context } : {}),
        dataFormat: format,
      }) ?? "",
    )
    .digest("hex")
    .slice(0, 16);

// Catalog text compared as rendered: the formatter may merge or split adjacent JSX text nodes.
const rendered = (value: unknown): string => {
  const merge = (node: unknown): unknown => {
    if (Array.isArray(node)) {
      const children: Array<unknown> = [];
      for (const child of node.map(merge)) {
        const last = children.length - 1;
        if (typeof child === "string" && typeof children[last] === "string")
          children[last] += child;
        else children.push(child);
      }
      return children.length === 1 && typeof children[0] === "string" ? children[0] : children;
    }
    if (node === null || typeof node !== "object") return node;
    return Object.fromEntries(Object.entries(node).map(([key, child]) => [key, merge(child)]));
  };
  return JSON.stringify(merge(value));
};

const CONTEXT =
  /\bcontext\s*[:=]\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|\{\s*"((?:[^"\\]|\\.)*)"\s*\})/g;
const contextsIn = (texts: Iterable<string>) => {
  const found = new Set<string>();
  for (const text of texts) {
    for (const match of text.matchAll(CONTEXT)) {
      const raw =
        match[1] ?? match[3] ?? (match[2] ?? "").replaceAll("\\'", "'").replaceAll('"', '\\"');
      try {
        found.add(JSON.parse(`"${raw}"`));
      } catch {
        found.add(raw);
      }
    }
  }
  return found;
};
const recoverKey = (key: string, source: unknown, contexts: ReadonlySet<string>) => {
  for (const format of ["MESSAGE_TREE", "JSX"]) {
    for (const context of [undefined, ...contexts]) {
      if (gtKey(source, format, context) === key) return { format, context };
    }
  }
  return undefined;
};

const sourceTexts = (tree: string, appDir: string) => {
  const paths = readTree(tree)
    .map(({ path }) => path)
    .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
    .filter((path) =>
      [appDir, "apps/mobile-nitro", "packages/client-runtime", "packages/shared"].some((dir) =>
        path.startsWith(`${dir}/`),
      ),
    );
  return paths.map((path) => git(["show", `${tree}:${path}`]).toString("utf8"));
};

// Moves every catalog entry to the key gt derives from its renamed English text. Values were
// renamed by phase A in every locale; only the keys are stale.
const rekeyApp = (work: Work, upstreamDir: string, phaseA: string) => {
  const dir = renamePath(upstreamDir);
  const config = readJson(work, NodePath.join(dir, "gt.config.json"));
  const catalogDir = NodePath.join(dir, NodePath.dirname(config.files.gt.output));
  const locales: Array<string> = [config.defaultLocale, ...config.locales];
  const catalogs = new Map<string, Catalog>(
    locales.map((locale) => [locale, readJson(work, NodePath.join(catalogDir, `${locale}.json`))]),
  );
  const english = catalogs.get(config.defaultLocale) ?? {};

  const tmp = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "fork-transform-i18n-"));
  let generated: Catalog;
  try {
    const tmpConfig = NodePath.join(tmp, "gt.config.json");
    NodeFS.writeFileSync(
      tmpConfig,
      JSON.stringify({ ...config, locales: [], files: { gt: { output: `${tmp}/[locale].json` } } }),
    );
    script(work, upstreamDir, "i18n:generate", ["--config", tmpConfig]);
    generated = JSON.parse(
      NodeFS.readFileSync(NodePath.join(tmp, `${config.defaultLocale}.json`), "utf8"),
    );
  } finally {
    NodeFS.rmSync(tmp, { recursive: true, force: true });
  }

  const byValue = new Map<string, Array<string>>();
  for (const [key, value] of Object.entries(generated)) {
    const text = rendered(value);
    byValue.set(text, [...(byValue.get(text) ?? []), key]);
  }
  const mapping = new Map<string, string>();
  const claimed = new Set<string>();
  const claim = (from: string, to: string) => {
    mapping.set(from, to);
    claimed.add(to);
  };
  for (const [key, value] of Object.entries(english)) {
    if (Object.hasOwn(generated, key) && rendered(generated[key]) === rendered(value)) {
      claim(key, key);
    }
  }
  const problems: Array<string> = [];
  const ambiguous: Array<[string, Array<string>]> = [];
  for (const [key, value] of Object.entries(english)) {
    if (mapping.has(key)) continue;
    const candidates = (byValue.get(rendered(value)) ?? []).filter((to) => !claimed.has(to));
    if (candidates.length === 1) claim(key, candidates[0] ?? "");
    else if (candidates.length === 0)
      problems.push(`${key} ${JSON.stringify(value)} has no new key`);
    else ambiguous.push([key, candidates]);
  }
  if (ambiguous.length > 0) {
    const oldContexts = contextsIn(sourceTexts(work.upstream, upstreamDir));
    const newContexts = contextsIn(sourceTexts(phaseA, dir));
    const pristine: Catalog = JSON.parse(
      upstreamText(
        work,
        NodePath.join(
          upstreamDir,
          NodePath.dirname(config.files.gt.output),
          `${config.defaultLocale}.json`,
        ),
      ),
    );
    for (const [key, candidates] of ambiguous) {
      const old = recoverKey(key, pristine[key], oldContexts);
      const matches = candidates.filter((to) => {
        const now = recoverKey(to, generated[to], newContexts);
        return (
          old !== undefined &&
          now !== undefined &&
          now.format === old.format &&
          (now.context ?? "") === applyRules(old.context ?? "", "context.ts").text
        );
      });
      if (matches.length === 1 && !claimed.has(matches[0] ?? "")) claim(key, matches[0] ?? "");
      else problems.push(`${key} cannot choose between ${candidates.join(", ")}`);
    }
  }
  for (const key of Object.keys(generated)) {
    if (!claimed.has(key))
      problems.push(`${key} ${JSON.stringify(generated[key])} has no old entry`);
  }
  if (problems.length > 0) throw new Error(`${dir}: ${problems.join("; ")}`);

  const translated = (catalog: Catalog, englishCatalog: Catalog) =>
    Object.keys(catalog).filter((key) => rendered(catalog[key]) !== rendered(englishCatalog[key]))
      .length;
  const counts: Record<string, { before: number; after: number }> = {};
  const rekeyed = new Map<string, Catalog>();
  for (const [locale, catalog] of catalogs) {
    const next: Catalog = {};
    for (const [key, value] of Object.entries(catalog)) {
      const to = mapping.get(key);
      if (to === undefined)
        throw new Error(`${dir}: ${locale}.json has ${key}, which en.json lacks`);
      // English, and a locale entry still equal to it, take the text as gt now extracts it.
      next[to] = rendered(value) === rendered(english[key]) ? generated[to] : value;
    }
    rekeyed.set(locale, next);
  }
  const newEnglish = rekeyed.get(config.defaultLocale) ?? {};
  for (const [locale, catalog] of catalogs) {
    if (locale === config.defaultLocale) continue;
    const before = translated(catalog, english);
    const after = translated(rekeyed.get(locale) ?? {}, newEnglish);
    counts[locale] = { before, after };
    if (before !== after)
      throw new Error(
        `${dir}: ${locale} has ${before} translated entries before and ${after} after`,
      );
    if (
      Object.keys(rekeyed.get(locale) ?? {})
        .sort()
        .join() !== Object.keys(generated).sort().join()
    ) {
      throw new Error(`${dir}: ${locale}.json keys differ from the regenerated English catalog`);
    }
  }
  for (const [locale, catalog] of rekeyed)
    writeJson(work, NodePath.join(catalogDir, `${locale}.json`), catalog);
  return {
    dir,
    keys: Object.keys(generated).length,
    rekeyed: [...mapping].filter(([from, to]) => from !== to).length,
    ambiguous: ambiguous.length,
    translated: counts,
  };
};

interface Regenerator {
  readonly name: string;
  readonly run: (work: Work, phaseA: string) => unknown;
  readonly check: (work: Work) => unknown;
}

// Re-running a generator that has no check mode must leave the tree as it is.
const idempotent = (work: Work, regenerate: () => unknown) => {
  const before = capture(work);
  regenerate();
  const after = capture(work);
  if (before !== after)
    throw new Error(`a second run changed ${changedPaths(before, after).join(", ")}`);
};

const REGENERATORS: ReadonlyArray<Regenerator> = [
  {
    name: "pnpm-lockfile",
    run: (work) => {
      run(work, "vp", ["install", "--prefer-offline"]);
      return auditPnpmLock(work);
    },
    check: (work) => {
      run(work, "vp", ["install", "--frozen-lockfile", "--prefer-offline"]);
      return auditPnpmLock(work);
    },
  },
  {
    name: "cargo-locks",
    run: (work) =>
      discover(resolve(`${work.upstream}^{tree}`), "Cargo.lock").map((dir) => {
        run(work, "cargo", [
          "update",
          "--workspace",
          "--offline",
          "--manifest-path",
          `${renamePath(dir)}/Cargo.toml`,
        ]);
        return auditCargoLock(work, dir);
      }),
    check: (work) =>
      discover(resolve(`${work.upstream}^{tree}`), "Cargo.lock").map((dir) => {
        run(work, "cargo", [
          "update",
          "--workspace",
          "--locked",
          "--offline",
          "--manifest-path",
          `${renamePath(dir)}/Cargo.toml`,
        ]);
        return auditCargoLock(work, dir);
      }),
  },
  {
    name: "graphql-operations",
    run: (work) => {
      for (const dir of discover(resolve(`${work.upstream}^{tree}`), "graphql.config.ts"))
        script(work, dir, "generate");
    },
    check: (work) => {
      for (const dir of discover(resolve(`${work.upstream}^{tree}`), "graphql.config.ts")) {
        script(work, dir, "generate", ["--check"]);
      }
    },
  },
  {
    name: "nitrogen",
    run: (work) => script(work, "apps/mobile", "generate:nitro"),
    check: (work) => idempotent(work, () => script(work, "apps/mobile", "generate:nitro")),
  },
  {
    name: "uniwind-themes",
    run: (work) => script(work, "apps/mobile", "generate"),
    check: (work) => script(work, "apps/mobile", "generate", ["--check"]),
  },
  {
    name: "annotation-css",
    run: (work) =>
      run(work, process.execPath, ["apps/desktop/scripts/build-preview-annotation-css.mjs"]),
    check: (work) =>
      idempotent(work, () =>
        run(work, process.execPath, ["apps/desktop/scripts/build-preview-annotation-css.mjs"]),
      ),
  },
  {
    name: "html-render",
    run: (work) => script(work, ".", "html-render:generate"),
    check: (work) => script(work, ".", "html-render:generate", ["--check"]),
  },
  {
    name: "agent-context-budget",
    // The test prints the measured sizes as the received side of its diff.
    run: (work) => {
      const server = renamePath("apps/server");
      const result = NodeChildProcess.spawnSync("vp", ["test", "run", BUDGET_TEST], {
        cwd: NodePath.join(work.dir, server),
        env: childEnv(),
        encoding: "utf8",
        maxBuffer: 2 ** 30,
        timeout: 15 * 60_000,
      });
      if (result.status === 0) return { changed: false };
      const output = `${result.stdout}\n${result.stderr}`;
      const measured = [...output.matchAll(/^\+\s+"(\w+)": (\d+),?$/gm)];
      if (measured.length === 0)
        throw new Error(`the budget test failed without a measurement:\n${tail(output)}`);
      const budget = readJson(work, NodePath.join(server, BUDGET_FILE));
      for (const [, key = "", value = ""] of measured) budget[key] = Number(value);
      writeJson(work, NodePath.join(server, BUDGET_FILE), budget);
      return { changed: true, budget };
    },
    check: (work) =>
      run(work, "vp", ["test", "run", BUDGET_TEST], { cwd: renamePath("apps/server") }),
  },
  {
    name: "licence-notices",
    run: (work) => script(work, ".", "licenses:sync"),
    check: (work) => idempotent(work, () => script(work, ".", "licenses:sync")),
  },
  {
    name: "i18n-rekey",
    // gt hashes JSX children as the formatter leaves them, so the sources are formatted first.
    run: (work, phaseA) => {
      script(work, ".", "fmt");
      return I18N_APPS.map((app) => rekeyApp(work, app, phaseA));
    },
    check: (work) => script(work, ".", "i18n:check"),
  },
  {
    name: "formatter",
    run: (work) => {
      script(work, ".", "fmt");
      // vp fmt leaves Kotlin alone; longer names push mobile lines past ktlint's limit.
      const mobile = renamePath("apps/mobile");
      const kotlin = readTree(capture(work))
        .map(({ path }) => path)
        .filter((path) => path.startsWith(`${mobile}/`) && /\.kts?$/.test(path))
        .map((path) => NodePath.posix.relative(mobile, path))
        .filter((path) => {
          const dirs = path.split("/").slice(0, -1);
          return (
            !dirs.some((dir) => KOTLIN_SKIPPED_DIRS.has(dir)) &&
            !["android", "ios"].includes(dirs[0] ?? "")
          );
        });
      if (kotlin.length > 0) run(work, "ktlint", ["--format", ...kotlin], { cwd: mobile });
    },
    check: (work) => {
      script(work, ".", "fmt:check");
      script(work, ".", "lint:mobile");
    },
  },
];

// Command output carries timings; only structured results go into the report.
const step = (name: string, effect: () => unknown) => {
  try {
    const result = effect();
    return typeof result === "string" || result === undefined ? "ok" : result;
  } catch (error) {
    throw new Error(
      `phase B ${name} failed: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
};

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
};

const checkedOutBranch = (dir: string) => {
  try {
    return git(["symbolic-ref", "-q", "HEAD"], { cwd: dir }).toString().trim();
  } catch {
    return undefined;
  }
};

// Node runs no finally block on Ctrl-C, so a dead holder's lock is taken over.
const lockWork = (lock: string, dir: string) => {
  try {
    NodeFS.writeFileSync(lock, `${process.pid}\n`, { flag: "wx" });
  } catch (error) {
    const holder = Number(NodeFS.readFileSync(lock, "utf8"));
    if (alive(holder)) {
      throw new Error(`phase B is already running in ${dir} as PID ${holder} (${lock})`, {
        cause: error,
      });
    }
    NodeFS.writeFileSync(lock, `${process.pid}\n`);
  }
};

// Phase B: the regenerators that need the toolchain, run in a worktree of this repository.
export const regenerate = (
  upstream: string,
  phaseA: string,
  workDir: string,
  log: (line: string) => void,
) => {
  const work: Work = { dir: NodePath.resolve(workDir), upstream };
  const commonDir = ["rev-parse", "--path-format=absolute", "--git-common-dir"];
  const ours = git(commonDir).toString().trim();
  const theirs = git(commonDir, { cwd: work.dir }).toString().trim();
  if (ours !== theirs) throw new Error(`${work.dir} is not a worktree of this repository`);
  const toolTop = git(["rev-parse", "--show-toplevel"]).toString().trim();
  if (git(["rev-parse", "--show-toplevel"], { cwd: work.dir }).toString().trim() === toolTop) {
    throw new Error(`${work.dir} is the tool's own checkout: give phase B a worktree of its own`);
  }
  const branch = checkedOutBranch(work.dir);
  if (branch !== undefined) {
    throw new Error(
      `${work.dir} has ${branch} checked out: give phase B a detached worktree (git worktree add --detach)`,
    );
  }
  const lock = NodePath.join(
    git(["rev-parse", "--path-format=absolute", "--git-dir"], { cwd: work.dir }).toString().trim(),
    "fork-transform.lock",
  );
  lockWork(lock, work.dir);
  try {
    const status = git(["status", "--porcelain"], { cwd: work.dir }).toString();
    const [author, subject] = git(["log", "-1", "--format=%ae%n%s"], { cwd: work.dir })
      .toString()
      .split("\n");
    const leftover =
      author === SYNC_IDENTITY.email && /^fork-transform phase [AB]$/.test(subject ?? "");
    if (status !== "" && !leftover) {
      throw new Error(`${work.dir} has uncommitted changes:\n${tail(status)}`);
    }
    const manifest = JSON.parse(git(["show", `${upstream}:package.json`]).toString());
    const engines = manifest.engines?.node;
    if (engines !== undefined && process.version !== `v${engines}`) {
      throw new Error(
        `phase B needs Node ${engines} (the repository's engines.node); this is ${process.version}`,
      );
    }

    const dates = commitDates(upstream);
    step("checkout", () => {
      checkout(work, commitTree(phaseA, upstream, "fork-transform phase A\n", dates));
      const stray = git(["ls-files", "--others", "--exclude-standard", "-z"], { cwd: work.dir })
        .toString()
        .split("\0")
        .filter(Boolean);
      if (stray.length > 0)
        throw new Error(`${work.dir} has untracked files: ${stray.slice(0, 20).join(", ")}`);
      const roundTrip = capture(work);
      if (roundTrip !== phaseA)
        throw new Error(
          `checking out ${phaseA} gives ${roundTrip}: ${changedPaths(phaseA, roundTrip).join(", ")}`,
        );
    });

    // pnpm runs as the version the package.json in its directory names, so this follows the checkout.
    const versions = toolchain(work);
    const pnpm = /^pnpm@(\d+(?:\.\d+)+)/.exec(manifest.packageManager ?? "")?.[1];
    if (pnpm !== undefined && versions.pnpm !== pnpm) {
      throw new Error(
        `phase B needs pnpm ${pnpm} (the repository's packageManager); this is ${versions.pnpm}`,
      );
    }
    log(
      `phase B toolchain: ${Object.entries(versions)
        .map(([tool, version]) => `${tool} ${version}`)
        .join(", ")}`,
    );

    const results: Array<{ name: string; changed: Array<string>; result: unknown }> = [];
    let tree = phaseA;
    for (const regenerator of REGENERATORS) {
      const started = process.hrtime.bigint();
      const result = step(regenerator.name, () => regenerator.run(work, phaseA));
      const next = capture(work);
      const changed = changedPaths(tree, next);
      tree = next;
      results.push({ name: regenerator.name, changed, result });
      log(
        `phase B ${regenerator.name}: ${changed.length} paths changed in ${(process.hrtime.bigint() - started) / 1_000_000_000n} s`,
      );
    }
    const checks: Record<string, unknown> = {};
    for (const regenerator of REGENERATORS) {
      checks[regenerator.name] = step(`${regenerator.name} check`, () => regenerator.check(work));
      log(`phase B ${regenerator.name} check: ok`);
    }
    const final = capture(work);
    if (final !== tree)
      throw new Error(`phase B checks changed the tree: ${changedPaths(tree, final).join(", ")}`);
    checkout(work, commitTree(final, upstream, "fork-transform phase B\n", dates));
    return { tree: final, toolchain: versions, regenerators: results, checks };
  } finally {
    NodeFS.rmSync(lock, { force: true });
  }
};
