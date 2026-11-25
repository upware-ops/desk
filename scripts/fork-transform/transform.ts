// @effect-diagnostics nodeBuiltinImport:off - runs on a fresh checkout before `vp i`, so only Node built-ins exist.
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

const SENTINELS = /[\uF8F0\uF8F1]/;
const REFERENCES = ".repos/**";

let repoRoot: string | undefined;

export const git = (
  args: ReadonlyArray<string>,
  input: string | Buffer = "",
  indexFile?: string,
) => {
  repoRoot ??= NodeChildProcess.execFileSync("git", ["rev-parse", "--show-toplevel"], {
    cwd: import.meta.dirname,
    encoding: "utf8",
  }).trim();
  const result = NodeChildProcess.spawnSync("git", ["-C", repoRoot, ...args], {
    input,
    maxBuffer: 2 ** 31,
    env: indexFile === undefined ? process.env : { ...process.env, GIT_INDEX_FILE: indexFile },
  });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr.toString().trim()}`);
  }
  return result.stdout;
};

export const resolve = (revision: string) =>
  git(["rev-parse", "--verify", revision]).toString().trim();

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
  const output = git(["cat-file", "--batch"], wanted.map((sha) => `${sha}\n`).join(""));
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

export const matchesAny = (path: string, patterns: "*" | ReadonlyArray<string>) =>
  patterns === "*" || patterns.some((glob) => globPattern(glob).test(path));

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
  const parts = [Buffer.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 3])];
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
  JSON.parse(kept);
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
    const shas = git(
      ["hash-object", "-w", "--no-filters", "--stdin-paths"],
      files.map(({ file }) => `${file}\n`).join(""),
    )
      .toString()
      .split("\n");
    const written = new Map(files.map(({ path }, index) => [path, shas[index] ?? ""]));
    const indexFile = NodePath.join(scratch, "index");
    const info = entries
      .map(({ mode, sha, path }) => `${mode} ${written.get(path) ?? sha}\t${path}\0`)
      .join("");
    git(["update-index", "-z", "--index-info"], info, indexFile);
    return git(["write-tree"], undefined, indexFile).toString().trim();
  } finally {
    NodeFS.rmSync(scratch, { recursive: true, force: true });
  }
};

export const driftSince = (commit: string) => {
  try {
    const fields = git([
      "diff-tree",
      "-r",
      "-z",
      "--no-renames",
      "--name-status",
      REVIEWED_UPSTREAM,
      commit,
    ])
      .toString("utf8")
      .split("\0");
    const changes: Array<{ status: string; path: string; kind: "passthrough" | "forkOwned" }> = [];
    for (let index = 0; index + 1 < fields.length; index += 2) {
      const status = fields[index] ?? "";
      const path = fields[index + 1] ?? "";
      if (matchesAny(path, [REFERENCES])) continue;
      if (matchesAny(path, FORK_OWNED)) changes.push({ status, path, kind: "forkOwned" });
      else if (matchesAny(path, PASSTHROUGH)) changes.push({ status, path, kind: "passthrough" });
    }
    return { reviewed: REVIEWED_UPSTREAM, changes };
  } catch (error) {
    return { reviewed: REVIEWED_UPSTREAM, error: String(error) };
  }
};

export const transform = (commitish: string) => {
  const started = process.hrtime.bigint();
  const commit = resolve(`${commitish}^{commit}`);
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
  const ruleTotals = new Map<string, { matches: number; files: number }>();
  const scopeHits = new Map<string, number>();
  const derived: Record<string, { from: string; rules: Record<string, number> }> = {};
  const output: Array<TreeEntry> = [];
  const contents = new Map<string, Buffer>();
  // Lower-cased output path to the upstream path it came from.
  const owners = new Map<string, string>();
  const moves: Array<{ from: string; to: string }> = [];
  const dropped: Array<{ path: string; renamed: string }> = [];

  const readable = upstream.filter(
    ({ mode, path }) =>
      (mode === "100644" || mode === "100755") &&
      !matchesAny(path, [REFERENCES]) &&
      !matchesAny(path, FORK_OWNED) &&
      (!matchesAny(path, PASSTHROUGH) ||
        path === HOST_PROJECT_FILE ||
        matchesAny(path, [GZIP_TEMPLATES])),
  );
  const blobs = readBlobs(readable.map(({ sha }) => sha));
  const content = (sha: string) => blobs.get(sha) ?? Buffer.alloc(0);

  const rewrite = (text: string, path: string, into?: string) => {
    const result = applyRules(text, path);
    for (const [id, count] of result.counts) scopeHits.set(id, (scopeHits.get(id) ?? 0) + count);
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

    if (entry.mode === "120000" || entry.mode === "160000") {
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
      for (const [id, count] of result.counts) {
        const total = ruleTotals.get(id) ?? { matches: 0, files: 0 };
        ruleTotals.set(id, { matches: total.matches + count, files: total.files + 1 });
      }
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
  const unanchored = CONTENT_RULES.filter((rule) => rule.anchored && !scopeHits.has(rule.id));
  if (unanchored.length > 0) {
    throw new Error(
      `anchored rules matched nothing: ${unanchored.map((rule) => rule.id).join(", ")}`,
    );
  }

  const tree = writeTree(output, contents);
  const written = readTree(tree);
  const modes = (entries: ReadonlyArray<TreeEntry>) =>
    entries
      .map(({ mode }) => mode)
      .sort()
      .join();
  if (written.length !== output.length || modes(written) !== modes(output)) {
    throw new Error(`tree ${tree} does not hold the ${output.length} transformed entries`);
  }
  if (files.references > 0 && resolve(`${tree}:.repos`) !== resolve(`${commit}:.repos`)) {
    throw new Error(`tree ${tree} changed .repos`);
  }
  return {
    tree,
    stats: {
      input: { commitish, commit, tree: resolve(`${commit}^{tree}`) },
      output: { tree },
      wallSeconds: Number(process.hrtime.bigint() - started) / 1e9,
      files,
      pathsMoved: moves.length,
      rules: CONTENT_RULES.map(({ order, id, kind, anchored }) => ({
        order,
        id,
        kind,
        anchored,
        ...(ruleTotals.get(id) ?? { matches: 0, files: 0 }),
      })),
      derived,
      moves,
      dropped,
    },
  };
};
