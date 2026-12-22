// oxlint-disable effecttsgo/node-builtin-import -- runs on a fresh checkout before `vp i`, so only Node built-ins exist.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeZlib from "node:zlib";

import {
  CONTENT_RULES,
  FORK_OWNED,
  GZIP_TEMPLATES,
  HOST_PROJECT_FILE,
  PASSTHROUGH,
  PROJECT_FILE_TWIN,
  REVIEWED_UPSTREAM,
  UNRENAMED,
  type ContentRule,
} from "./rules.ts";

export interface TreeEntry {
  readonly mode: string;
  readonly sha: string;
  readonly path: string;
}

interface GitOptions {
  readonly input?: string | Buffer;
  readonly indexFile?: string;
  readonly cwd?: string;
  readonly env?: Readonly<Record<string, string>>;
}

const SENTINELS = /[\uF8F0\uF8F1]/;
export const REFERENCES = ".repos/**";

let repoRoot: string | undefined;

// Git exports GIT_DIR, GIT_INDEX_FILE and others to hooks; inherited, they redirect every call.
const gitFreeEnv = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
);

export const git = (args: ReadonlyArray<string>, options: GitOptions = {}) => {
  repoRoot ??= NodeChildProcess.execFileSync("git", ["rev-parse", "--show-toplevel"], {
    cwd: import.meta.dirname,
    encoding: "utf8",
    env: gitFreeEnv,
  }).trim();
  const env = { ...gitFreeEnv, ...options.env };
  if (options.indexFile !== undefined) env.GIT_INDEX_FILE = options.indexFile;
  const result = NodeChildProcess.spawnSync("git", ["-C", options.cwd ?? repoRoot, ...args], {
    input: options.input ?? "",
    maxBuffer: 2 ** 31,
    env,
  });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr.toString().trim()}`);
  }
  return result.stdout;
};

export const resolve = (revision: string) =>
  git(["rev-parse", "--verify", revision]).toString().trim();

export const UPSTREAM_URL = "https://github.com/pingdotgg/t3code.git";

// No fork branch reaches upstream commits after the fork point, so a clone can lack this one.
export const reviewedSnapshot = () => {
  try {
    return resolve(`${REVIEWED_UPSTREAM}^{commit}`);
  } catch {
    return undefined;
  }
};
export const REVIEWED_MISSING = `REVIEWED_UPSTREAM ${REVIEWED_UPSTREAM.slice(0, 10)} is not in this repository; run git fetch ${UPSTREAM_URL} ${REVIEWED_UPSTREAM}`;

export const readTree = (treeish: string): Array<TreeEntry> => {
  const listing = git(["ls-tree", "-r", "-z", "--full-tree", treeish]).toString("utf8");
  if (listing.includes("\uFFFD")) throw new Error(`${treeish} has a path that is not UTF-8`);
  return listing
    .split("\0")
    .filter(Boolean)
    .map((line) => {
      const tab = line.indexOf("\t");
      const [mode = "", , sha = ""] = line.slice(0, tab).split(" ");
      return { mode, sha, path: line.slice(tab + 1) };
    });
};

export const readBlobs = (shas: Iterable<string>) => {
  const wanted = [...new Set(shas)];
  const output = git(["cat-file", "--batch"], {
    input: wanted.map((sha) => `${sha}\n`).join(""),
  });
  const blobs = new Map<string, Buffer>();
  let offset = 0;
  for (const sha of wanted) {
    const newline = output.indexOf(10, offset);
    const [, type, size] = output.subarray(offset, newline).toString().split(" ");
    if (type !== "blob") throw new Error(`${sha} is not a blob`);
    const start = newline + 1;
    blobs.set(sha, output.subarray(start, start + Number(size)));
    offset = start + Number(size) + 1;
  }
  return blobs;
};

const globs = new Map<string, RegExp>();
const globPattern = (glob: string) => {
  let pattern = globs.get(glob);
  if (pattern === undefined) {
    const source = glob.replace(
      /\*\*|\*|\{([^}]*)\}|[.+?^$()|[\]\\]/g,
      (token, alternatives: string | undefined) => {
        if (token === "**") return ".*";
        if (token === "*") return "[^/]*";
        if (alternatives !== undefined) return `(?:${alternatives.split(",").join("|")})`;
        return `\\${token}`;
      },
    );
    pattern = new RegExp(`^${source}$`);
    globs.set(glob, pattern);
  }
  return pattern;
};

// A pattern that starts with "!" takes back what the others match.
export const matchesAny = (path: string, patterns: "*" | ReadonlyArray<string>) =>
  patterns === "*" ||
  (patterns.some((glob) => !glob.startsWith("!") && globPattern(glob).test(path)) &&
    !patterns.some((glob) => glob.startsWith("!") && globPattern(glob.slice(1)).test(path)));

const isLiteralPath = (glob: string) => !/^!|[*?{[]/.test(glob);

const PATH_RULES = CONTENT_RULES.filter((rule) => rule.appliesToPaths);

export const renamePath = (path: string) =>
  matchesAny(path, UNRENAMED)
    ? path
    : PATH_RULES.reduce((renamed, rule) => renamed.replace(rule.pattern, rule.replacement), path);

export type MatchHook = (rule: ContentRule, text: string, match: RegExpExecArray) => void;

// Counts are keyed by rule id; `path` is the upstream path that scopes are matched against.
export const applyRules = (
  text: string,
  path: string,
  rules: ReadonlyArray<ContentRule> = CONTENT_RULES,
  onMatch?: MatchHook,
) => {
  const counts = new Map<string, number>();
  for (const rule of rules) {
    if (!matchesAny(path, rule.scope)) continue;
    const matches = [...text.matchAll(rule.pattern)];
    if (matches.length === 0) continue;
    if (onMatch) for (const match of matches) onMatch(rule, text, match);
    counts.set(rule.id, matches.length);
    text = text.replace(rule.pattern, rule.replacement);
  }
  return { text, counts };
};

export const isBinary = (bytes: Buffer) => bytes.subarray(0, 8192).includes(0);

export const decodeText = (bytes: Buffer, path: string) => {
  const text = bytes.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(bytes)) {
    throw new Error(`${path} does not round-trip through UTF-8; list it in PASSTHROUGH`);
  }
  if (SENTINELS.test(text)) throw new Error(`${path} already contains a sentinel code point`);
  return text;
};

// Stored deflate blocks and a fixed header: zlib builds compress differently, so this is the only
// byte-identical output across Node binaries and platforms.
const gzipStored = (data: Buffer) => {
  const parts: Array<Buffer> = [Buffer.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 3])];
  let offset = 0;
  do {
    const block = data.subarray(offset, offset + 0xffff);
    offset += block.length;
    const header = Buffer.alloc(5);
    header[0] = offset >= data.length ? 1 : 0;
    header.writeUInt16LE(block.length, 1);
    header.writeUInt16LE(~block.length & 0xffff, 3);
    parts.push(header, block);
  } while (offset < data.length);
  const trailer = Buffer.alloc(8);
  trailer.writeUInt32LE(NodeZlib.crc32(data), 0);
  trailer.writeUInt32LE(data.length >>> 0, 4);
  parts.push(trailer);
  return Buffer.concat(parts);
};

const withoutSchemaLine = (text: string) => {
  const kept = text.replace(/^[ \t]*"\$schema"[ \t]*:[^\n]*\n/m, "");
  try {
    JSON.parse(kept);
  } catch (error) {
    throw new Error(`${HOST_PROJECT_FILE} without its $schema line: ${String(error)}`, {
      cause: error,
    });
  }
  if (kept.includes('"$schema"')) throw new Error(`${HOST_PROJECT_FILE} kept its $schema entry`);
  return kept;
};

const writeTree = (entries: ReadonlyArray<TreeEntry>, contents: ReadonlyMap<string, Buffer>) => {
  const scratch = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "fork-transform-"));
  try {
    const files = [...contents].map(([path, content], index) => {
      const file = NodePath.join(scratch, String(index));
      NodeFS.writeFileSync(file, content);
      return { path, file };
    });
    const shas = git(["hash-object", "-w", "--no-filters", "--stdin-paths"], {
      input: files.map(({ file }) => `${file}\n`).join(""),
    })
      .toString()
      .split("\n");
    const written = new Map(files.map(({ path }, index) => [path, shas[index] ?? ""]));
    const indexFile = NodePath.join(scratch, "index");
    const info = entries
      .map(({ mode, sha, path }) => `${mode} ${written.get(path) ?? sha}\t${path}\0`)
      .join("");
    git(["update-index", "-z", "--index-info"], { input: info, indexFile });
    return git(["write-tree"], { indexFile }).toString().trim();
  } finally {
    NodeFS.rmSync(scratch, { recursive: true, force: true });
  }
};

type DriftKind = "passthrough" | "forkOwned" | "artwork" | "binary";

// Text formats that carry brand artwork, which no rule recognises.
const ARTWORK = ["*.svg", "**/*.svg", "**/res/drawable*/*.xml"];

// Protected, artwork and binary paths that differ from the reviewed snapshot, for a human to look at.
export const driftSince = (commit: string) => {
  try {
    const fields = git([
      "diff-tree",
      "-r",
      "-z",
      "--no-renames",
      "--raw",
      REVIEWED_UPSTREAM,
      commit,
    ])
      .toString("utf8")
      .split("\0");
    const changes: Array<{ status: string; path: string; kind: DriftKind }> = [];
    const unclassified: Array<{ status: string; path: string; sha: string }> = [];
    for (let index = 0; index + 1 < fields.length; index += 2) {
      const [, , oldSha = "", newSha = "", status = ""] = (fields[index] ?? "").split(" ");
      const path = fields[index + 1] ?? "";
      if (matchesAny(path, [REFERENCES])) continue;
      if (matchesAny(path, FORK_OWNED)) changes.push({ status, path, kind: "forkOwned" });
      else if (matchesAny(path, PASSTHROUGH)) changes.push({ status, path, kind: "passthrough" });
      else if (status !== "D" && matchesAny(path, ARTWORK))
        changes.push({ status, path, kind: "artwork" });
      else unclassified.push({ status, path, sha: status === "D" ? oldSha : newSha });
    }
    const blobs = readBlobs(
      unclassified.filter(({ sha }) => !/^0+$/.test(sha)).map(({ sha }) => sha),
    );
    for (const { status, path, sha } of unclassified) {
      const bytes = blobs.get(sha);
      if (bytes !== undefined && isBinary(bytes)) changes.push({ status, path, kind: "binary" });
    }
    changes.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
    return { reviewed: REVIEWED_UPSTREAM, changes };
  } catch (error) {
    return {
      reviewed: REVIEWED_UPSTREAM,
      error: reviewedSnapshot() === undefined ? REVIEWED_MISSING : String(error),
    };
  }
};

export interface RuleStat {
  readonly id: string;
  readonly kind: string;
  readonly anchored: boolean;
  readonly matches: number;
  readonly files: number;
}

// The phase-A rewrite of one snapshot, on git objects only.
export const rewriteSnapshot = (commit: string) => {
  const upstream = readTree(commit);
  const files = {
    tracked: 0,
    references: 0,
    text: 0,
    changed: 0,
    binary: 0,
    passthrough: 0,
    forkOwned: 0,
    symlinks: 0,
    templates: 0,
  };
  // Rule id to the upstream paths it matched, with the match count per path.
  const hits = new Map<string, Map<string, number>>();
  const derived: Record<string, { from: string; rules: Record<string, number> }> = {};
  const output: Array<TreeEntry> = [];
  const contents = new Map<string, Buffer>();
  // Lower-cased output path to the upstream path it came from.
  const owners = new Map<string, string>();
  const moves: Array<{ from: string; to: string }> = [];
  const dropped: Array<{ path: string; renamed: string }> = [];

  const readable = upstream.filter(
    ({ mode, path }) =>
      (mode === "100644" || mode === "100755" || mode === "120000") &&
      !matchesAny(path, [REFERENCES]) &&
      !matchesAny(path, FORK_OWNED) &&
      (mode === "120000" ||
        !matchesAny(path, PASSTHROUGH) ||
        path === HOST_PROJECT_FILE ||
        matchesAny(path, [GZIP_TEMPLATES])),
  );
  const blobs = readBlobs(readable.map(({ sha }) => sha));
  const content = (sha: string) => blobs.get(sha) ?? Buffer.alloc(0);
  const tracks = (target: string) =>
    upstream.some(({ path }) => path === target || path.startsWith(`${target}/`));

  const rewrite = (text: string, path: string, into?: string) => {
    const result = applyRules(text, path);
    for (const [id, count] of result.counts) {
      const paths = hits.get(id) ?? new Map<string, number>();
      paths.set(path, (paths.get(path) ?? 0) + count);
      hits.set(id, paths);
    }
    if (into !== undefined)
      derived[into] = { from: path, rules: Object.fromEntries(result.counts) };
    if (SENTINELS.test(result.text)) throw new Error(`a sentinel survives in ${into ?? path}`);
    return result;
  };

  for (const entry of upstream) {
    if (matchesAny(entry.path, [REFERENCES])) {
      files.references++;
      output.push(entry);
      continue;
    }
    files.tracked++;
    const path = renamePath(entry.path);
    if (matchesAny(entry.path, FORK_OWNED)) {
      files.forkOwned++;
      dropped.push({ path: entry.path, renamed: path });
      continue;
    }
    if (path !== entry.path) moves.push({ from: entry.path, to: path });
    const emit = (bytes?: Buffer, at = path) => {
      const owner = owners.get(at.toLowerCase());
      if (owner !== undefined) throw new Error(`${owner} and ${entry.path} both become ${at}`);
      owners.set(at.toLowerCase(), entry.path);
      output.push({ mode: entry.mode, sha: entry.sha, path: at });
      if (bytes !== undefined) contents.set(at, bytes);
    };

    if (entry.mode === "120000") {
      files.symlinks++;
      const link = content(entry.sha).toString();
      const reachedFrom = (place: string) =>
        NodePath.posix.join(NodePath.posix.dirname(place), link);
      const target = reachedFrom(entry.path);
      const renamed = renamePath(target);
      if (reachedFrom(path) === renamed) emit();
      else if (tracks(target)) {
        emit(Buffer.from(NodePath.posix.relative(NodePath.posix.dirname(path), renamed)));
      } else {
        throw new Error(
          `symlink ${entry.path} points at ${link}, which the path rules rename but upstream does not track`,
        );
      }
    } else if (entry.mode === "160000") {
      files.symlinks++;
      emit();
    } else if (entry.path === HOST_PROJECT_FILE) {
      files.passthrough++;
      const text = decodeText(content(entry.sha), entry.path);
      emit(Buffer.from(withoutSchemaLine(text)));
      emit(Buffer.from(rewrite(text, entry.path, PROJECT_FILE_TWIN).text), PROJECT_FILE_TWIN);
    } else if (matchesAny(entry.path, [GZIP_TEMPLATES])) {
      files.templates++;
      const text = decodeText(NodeZlib.gunzipSync(content(entry.sha)), entry.path);
      emit(gzipStored(Buffer.from(rewrite(text, entry.path, path).text)));
    } else if (matchesAny(entry.path, PASSTHROUGH)) {
      files.passthrough++;
      emit();
    } else if (isBinary(content(entry.sha))) {
      files.binary++;
      emit();
    } else {
      files.text++;
      const text = decodeText(content(entry.sha), entry.path);
      const result = rewrite(text, entry.path);
      if (result.text === text) emit();
      else {
        files.changed++;
        emit(Buffer.from(result.text));
      }
    }
  }

  // update-index --index-info silently replaces a file that another path needs as a directory.
  for (const [key, source] of owners) {
    for (let slash = key.indexOf("/"); slash !== -1; slash = key.indexOf("/", slash + 1)) {
      const file = owners.get(key.slice(0, slash));
      if (file !== undefined)
        throw new Error(`${file} becomes a file where ${source} needs a directory`);
    }
  }

  const rules: Array<RuleStat> = CONTENT_RULES.map(({ id, kind, anchored }) => {
    const paths = hits.get(id) ?? new Map<string, number>();
    return {
      id,
      kind,
      anchored,
      matches: [...paths.values()].reduce((sum, count) => sum + count, 0),
      files: paths.size,
    };
  });
  const unanchored = CONTENT_RULES.filter((rule) => rule.anchored).flatMap((rule) => {
    const paths = hits.get(rule.id);
    const missing =
      paths === undefined || rule.scope === "*"
        ? []
        : rule.scope.filter((glob) => isLiteralPath(glob) && !paths.has(glob));
    return paths === undefined || missing.length > 0 ? [{ rule, missing }] : [];
  });

  return {
    upstream,
    output,
    contents,
    unanchored,
    stats: {
      input: { commit, tree: resolve(`${commit}^{tree}`) },
      files,
      pathsMoved: moves.length,
      rules,
      derived,
      moves,
      dropped,
    },
  };
};

// Rules whose match or file count differs from the reviewed snapshot: upstream moved under them.
// Lost matches come first: a rule that still matches somewhere can have lost the one that counts.
export const ruleDrift = (now: ReadonlyArray<RuleStat>, reviewed: ReadonlyArray<RuleStat>) => {
  const before = new Map(reviewed.map((rule) => [rule.id, rule]));
  return now
    .flatMap((rule) => {
      const old = before.get(rule.id);
      if (old !== undefined && old.matches === rule.matches && old.files === rule.files) return [];
      return [
        {
          id: rule.id,
          anchored: rule.anchored,
          dropped: old !== undefined && rule.matches < old.matches,
          reviewed: old === undefined ? null : { matches: old.matches, files: old.files },
          now: { matches: rule.matches, files: rule.files },
        },
      ];
    })
    .sort((left, right) => Number(right.dropped) - Number(left.dropped));
};

export const transform = (commitish: string) => {
  const commit = resolve(`${commitish}^{commit}`);
  const snapshot = rewriteSnapshot(commit);
  if (snapshot.unanchored.length > 0) {
    const range = `${REVIEWED_UPSTREAM.slice(0, 10)} ${commit.slice(0, 10)}`;
    const failures = snapshot.unanchored.map(({ rule, missing }) => {
      const scope =
        rule.scope === "*" ? "" : ` -- ${rule.scope.map((glob) => `'${glob}'`).join(" ")}`;
      const where = missing.length > 0 ? ` (${missing.join(", ")})` : "";
      return `  ${rule.id}${where}: ${rule.purpose}\n    git diff ${range}${scope}`;
    });
    throw new Error(`anchored rules matched nothing:\n${failures.join("\n")}`);
  }

  const tree = writeTree(snapshot.output, snapshot.contents);
  const written = readTree(tree);
  const modes = (entries: ReadonlyArray<TreeEntry>) =>
    entries
      .map(({ mode }) => mode)
      .sort()
      .join();
  if (written.length !== snapshot.output.length || modes(written) !== modes(snapshot.output)) {
    throw new Error(`tree ${tree} does not hold the ${snapshot.output.length} transformed entries`);
  }
  if (
    snapshot.stats.files.references > 0 &&
    resolve(`${tree}:.repos`) !== resolve(`${commit}:.repos`)
  ) {
    throw new Error(`tree ${tree} changed .repos`);
  }
  return { tree, stats: { ...snapshot.stats, input: { commitish, ...snapshot.stats.input } } };
};
