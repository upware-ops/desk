// oxlint-disable effecttsgo/node-builtin-import -- runs on a fresh checkout before `vp i`, so only Node built-ins exist.
import * as NodePath from "node:path";
import * as NodeZlib from "node:zlib";

import {
  CHECK_SAMPLES,
  CONTENT_RULES,
  FORK_OWNED,
  FORK_OWNED_NOT_PROVIDED,
  GZIP_TEMPLATES,
  HOST_PROJECT_FILE,
  HOST_SAMPLE,
  IDENTITIES,
  LOOKALIKES,
  O1_RULES,
  O2_RULES,
  O3_REVIEWED,
  O3_RULES,
  O4_REVIEWED,
  OPAQUE_SAMPLE,
  PASSTHROUGH,
  PROJECT_FILE_TWIN,
  REGRESSIONS,
  RESERVED_TLDS,
  RESIDUE,
  RESIDUE_ALLOWLIST,
  REVIEWED_HOSTS,
  REVIEWED_UPSTREAM,
  TEXT_CHECKS,
  TOOL_DIR,
  UNRENAMED,
  type ContentRule,
  type ResidueCheck,
} from "./rules.ts";
import { auditLines } from "./phase-b.ts";
import {
  REFERENCES,
  applyRules,
  decodeText,
  git,
  isBinary,
  matchesAny,
  readBlobs,
  readTree,
  renamePath,
  resolve,
  reviewedSnapshot,
  type MatchHook,
  type TreeEntry,
} from "./transform.ts";

interface Hit {
  readonly check: string;
  readonly path: string;
  readonly context: string;
}

const PROTECT = CONTENT_RULES.filter((rule) => rule.kind === "protect");
const PATH_PROTECT = PROTECT.filter((rule) => rule.appliesToPaths);
const ALPHANUMERIC = /[A-Za-z0-9]/;
const BASE64_RUN = /^[A-Za-z0-9+/=_-]+$/;
const WORD = /[a-z]{4}|[A-Z][a-z]{3}/;
const INSTANCE_OR_TELECOM = /^(?:\.(?:nano|micro|small|medium|large|\d*xlarge)\b| lines?\b)/;
const HOST =
  /(?<=[A-Za-z][A-Za-z0-9+.-]*:\/\/|[A-Za-z0-9._%+-]@|\b(?:curl|wget)(?:\s+-\S+)*\s+)(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,24}(?![A-Za-z0-9_-])/g;
const REVIEWED_HOST_NAMES = new Set(REVIEWED_HOSTS.map(([host]) => host));
// Fork-owned and fork-only text keeps upstream's names on purpose; these checks still apply.
const FORK_TEXT_CHECKS = [...RESIDUE, ...TEXT_CHECKS].filter(({ id }) =>
  ["Z6", "P1", "N1", "N4"].includes(id),
);

const around = (text: string, index: number, end = index) =>
  text.slice(Math.max(0, index - 30), end + 30);

const tokenAround = (text: string, index: number, end: number, word: RegExp) => {
  let start = index;
  while (start > 0 && word.test(text[start - 1] ?? "")) start--;
  if (text[start - 1] === "\\") start--;
  let stop = end;
  while (stop < text.length && word.test(text[stop] ?? "")) stop++;
  return text.slice(start, stop);
};

const isBase64Like = (window: string) =>
  window.length >= 14 &&
  BASE64_RUN.test(window) &&
  /[a-z]/.test(window) &&
  /[A-Z]/.test(window) &&
  /[0-9]/.test(window) &&
  !WORD.test(window);

// O4: a rename with base64-like data on either side, unless a reviewer listed its context.
const opaqueRename = (rule: ContentRule, text: string, match: RegExpExecArray) => {
  if (rule.kind !== "rename") return false;
  const end = match.index + match[0].length;
  return (
    (isBase64Like(text.slice(Math.max(0, match.index - 15), match.index)) ||
      isBase64Like(text.slice(end, end + 15))) &&
    !O4_REVIEWED.some((pattern) => pattern.test(around(text, match.index, end)))
  );
};

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const tally = (counts: Map<string, number>, key: string) =>
  counts.set(key, (counts.get(key) ?? 0) + 1);

const textOf = (bytes: Buffer, path: string) =>
  matchesAny(path, [GZIP_TEMPLATES])
    ? decodeText(NodeZlib.gunzipSync(bytes), path)
    : decodeText(bytes, path);

// Any blob as searchable text: gzip content unpacked, binary bytes one character each.
const anyText = (bytes: Buffer) => {
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    try {
      return NodeZlib.gunzipSync(bytes).toString("latin1");
    } catch {
      return bytes.toString("latin1");
    }
  }
  if (isBinary(bytes)) return bytes.toString("latin1");
  const text = bytes.toString("utf8");
  return text.includes("\uFFFD") ? bytes.toString("latin1") : text;
};

const brandedHosts = (text: string) =>
  [...text.matchAll(HOST)].flatMap((match) => {
    const host = match[0].toLowerCase();
    const labels = host.split(".");
    return labels.some((label) => /desk|upware/.test(label)) &&
      !RESERVED_TLDS.includes(labels.at(-1) ?? "")
      ? [{ host, index: match.index }]
      : [];
  });

const inScope = (check: ResidueCheck, path: string, text: string) =>
  (check.scope === undefined || matchesAny(path, check.scope)) &&
  (check.when === undefined || check.when.test(text));

const upstreamDerivedText = (entry: TreeEntry, upstreamPath: string) =>
  (entry.mode === "100644" || entry.mode === "100755") &&
  !matchesAny(upstreamPath, FORK_OWNED) &&
  (entry.path === PROJECT_FILE_TWIN ||
    matchesAny(upstreamPath, [GZIP_TEMPLATES]) ||
    !matchesAny(upstreamPath, PASSTHROUGH));

const allowedSpans = (masked: string, upstreamPath: string) =>
  RESIDUE_ALLOWLIST.filter(({ scope }) => matchesAny(upstreamPath, scope)).flatMap(
    ({ text: allowed }) => {
      if (typeof allowed !== "string") {
        return [...masked.matchAll(allowed)].map(
          (match) => [match.index, match.index + match[0].length] as const,
        );
      }
      const found: Array<readonly [number, number]> = [];
      for (let at = masked.indexOf(allowed); at !== -1; at = masked.indexOf(allowed, at + 1)) {
        found.push([at, at + allowed.length]);
      }
      return found;
    },
  );

const isForkFile = (origin: ReadonlyMap<string, string>, path: string) => {
  const from = origin.get(path);
  return from === undefined || matchesAny(from, FORK_OWNED);
};

const scan = (
  output: ReadonlyArray<TreeEntry>,
  origin: ReadonlyMap<string, string>,
  upstreamHosts: ReadonlySet<string>,
  mainline: boolean,
) => {
  const counts: Record<string, { hits: number; allowed: number }> = {};
  for (const check of [...RESIDUE, ...TEXT_CHECKS, ...IDENTITIES]) {
    counts[check.id] = { hits: 0, allowed: 0 };
  }
  const unexplained: Array<Hit> = [];
  const hosts = new Map<string, number>();
  const skipped = (path: string) =>
    matchesAny(path, [REFERENCES]) || (mainline && matchesAny(path, [TOOL_DIR]));
  const targets = output.filter((entry) => entry.mode !== "160000" && !skipped(entry.path));
  const unmapped = targets.filter(({ path }) => !origin.has(path)).map(({ path }) => path);
  const blobs = readBlobs(targets.map(({ sha }) => sha));

  const record = (check: string, path: string, source: string, index: number, end: number) => {
    const counter = counts[check] ?? { hits: 0, allowed: 0 };
    counter.hits++;
    counts[check] = counter;
    unexplained.push({ check, path, context: around(source, index, end) });
  };
  const residueIn = (
    masked: string,
    path: string,
    where: string,
    spans: ReadonlyArray<readonly [number, number]>,
  ) => {
    for (const check of RESIDUE) {
      for (const match of masked.matchAll(check.pattern)) {
        const end = match.index + match[0].length;
        if (spans.some(([start, stop]) => start <= match.index && end <= stop)) {
          const counter = counts[check.id] ?? { hits: 0, allowed: 0 };
          counter.hits++;
          counter.allowed++;
        } else {
          record(
            where === "text" ? check.id : `${check.id} ${where}`,
            path,
            masked,
            match.index,
            end,
          );
        }
      }
    }
  };
  const hostsIn = (text: string, path: string) => {
    for (const { host, index } of brandedHosts(text)) {
      tally(hosts, host);
      if (upstreamHosts.has(host) || REVIEWED_HOST_NAMES.has(host)) continue;
      unexplained.push({ check: "host", path, context: around(text, index) });
    }
  };

  for (const entry of targets) {
    const bytes = blobs.get(entry.sha) ?? Buffer.alloc(0);
    const upstreamPath = origin.get(entry.path) ?? entry.path;

    for (const check of IDENTITIES) {
      const text = anyText(bytes);
      for (const match of text.matchAll(check.pattern)) {
        record(check.id, entry.path, text, match.index, match.index + match[0].length);
      }
    }
    if (mainline && isForkFile(origin, entry.path)) {
      if (entry.mode === "120000" || isBinary(bytes)) continue;
      const text = bytes.toString("utf8");
      for (const check of FORK_TEXT_CHECKS) {
        if (!inScope(check, upstreamPath, text)) continue;
        for (const match of text.matchAll(check.pattern)) {
          record(check.id, entry.path, text, match.index, match.index + match[0].length);
        }
      }
      hostsIn(text, entry.path);
      continue;
    }
    if (!matchesAny(upstreamPath, UNRENAMED)) {
      residueIn(applyRules(entry.path, upstreamPath, PATH_PROTECT).text, entry.path, "path", []);
    }
    if (entry.mode === "120000") {
      residueIn(applyRules(bytes.toString(), upstreamPath, PROTECT).text, entry.path, "link", []);
      continue;
    }
    if (!upstreamDerivedText(entry, upstreamPath)) continue;
    if (!matchesAny(upstreamPath, [GZIP_TEMPLATES]) && isBinary(bytes)) continue;

    let text: string;
    try {
      text = textOf(bytes, upstreamPath);
    } catch (error) {
      unexplained.push({ check: "decode", path: entry.path, context: String(error) });
      continue;
    }
    const masked = applyRules(text, upstreamPath, PROTECT).text;
    residueIn(masked, entry.path, "text", allowedSpans(masked, upstreamPath));
    for (const check of TEXT_CHECKS) {
      if (!inScope(check, upstreamPath, masked)) continue;
      for (const match of masked.matchAll(check.pattern)) {
        record(check.id, entry.path, masked, match.index, match.index + match[0].length);
      }
    }
    hostsIn(text, entry.path);
  }
  return { counts, unexplained, unmapped, hosts, blobs };
};

const mirrorEdits = (mirror: string, treeish: string) => {
  const fields = git([
    "diff-tree",
    "-r",
    "-z",
    "--no-renames",
    "--name-status",
    "--diff-filter=DMT",
    `${mirror}^{tree}`,
    `${treeish}^{tree}`,
  ])
    .toString("utf8")
    .split("\0")
    .filter(Boolean);
  const hits: Array<Hit> = [];
  for (let index = 0; index + 1 < fields.length; index += 2) {
    const dropped = fields[index] === "D";
    hits.push({
      check: dropped ? "dropped" : "edited",
      path: fields[index + 1] ?? "",
      context: `${dropped ? "dropped" : "changed"} since mirror ${mirror.slice(0, 10)}`,
    });
  }
  return hits;
};

const MARKDOWN_LINKS = [
  /!?\[(?:[^\][]|\[[^\]]*\])*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g,
  /^ {0,3}\[[^\]]+\]:\s*<?(\S+?)>?(?:\s+"[^"]*")?\s*$/gm,
  /<(?:a|img|source|link)\b[^>]*?\b(?:href|src)="([^"]+)"/gi,
];

const outsideCode = (text: string) => {
  let code = false;
  return text.split("\n").map((line) => {
    if (/^\s*(?:```|~~~)/.test(line)) {
      code = !code;
      return "";
    }
    return code ? "" : line;
  });
};

// GitHub's heading anchors: markup and punctuation dropped, spaces as hyphens, repeats numbered.
const anchorsOf = (text: string) => {
  const anchors = new Set<string>();
  const seen = new Map<string, number>();
  for (const line of outsideCode(text)) {
    const heading = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading !== null) {
      const slug = (heading[1] ?? "")
        .replace(/<[^>]+>/g, "")
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replaceAll("`", "")
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}_\- ]/gu, "")
        .replaceAll(" ", "-");
      const repeat = seen.get(slug) ?? 0;
      seen.set(slug, repeat + 1);
      anchors.add(repeat === 0 ? slug : `${slug}-${repeat}`);
    }
    for (const match of line.matchAll(/<a\s[^>]*?\bname="([^"]+)"|\bid="([^"]+)"/g)) {
      anchors.add(match[1] ?? match[2] ?? "");
    }
  }
  return anchors;
};

const TEXT_LINKS = /(?:\/blob\/main\/|(?<![\w./-]))((?:[\w.-]+\/)*[\w.-]+\.md)#([\w-]+)/g;

// Relative Markdown links in fork files must resolve, and so must anchors that upstream text
// links to in them: the fork's own copy of a page can lack a heading upstream's has. Outside
// Markdown, a link is a blob URL on main or a path from the repository root.
const brokenLinks = (
  output: ReadonlyArray<TreeEntry>,
  blobs: ReadonlyMap<string, Buffer>,
  forkFile: (path: string) => boolean,
) => {
  const files = new Set(output.map(({ path }) => path));
  const dirs = new Set(
    output.flatMap(({ path }) =>
      path
        .split("/")
        .slice(0, -1)
        .map((_, index, parts) => parts.slice(0, index + 1).join("/")),
    ),
  );
  const scanned = output.filter(({ path }) => !matchesAny(path, [REFERENCES, TOOL_DIR]));
  const bytesOf = (sha: string) => blobs.get(sha) ?? Buffer.alloc(0);
  const texts = new Map(
    scanned
      .filter(({ path }) => path.endsWith(".md"))
      .map(({ path, sha }) => [path, bytesOf(sha).toString("utf8")]),
  );
  const anchors = new Map<string, Set<string>>();
  const hits: Array<Hit> = [];
  const checkAnchor = (
    file: string,
    line: number,
    url: string,
    target: string,
    fragment: string,
  ) => {
    if (fragment === "" || !target.endsWith(".md") || !texts.has(target)) return;
    if (!anchors.has(target)) anchors.set(target, anchorsOf(texts.get(target) ?? ""));
    const known = anchors.get(target) ?? new Set<string>();
    if (!known.has(fragment) && !known.has(fragment.toLowerCase())) {
      hits.push({ check: "link", path: file, context: `line ${line}: ${url} has no anchor` });
    }
  };

  for (const [file, text] of texts) {
    const body = outsideCode(text).join("\n");
    for (const pattern of MARKDOWN_LINKS) {
      for (const match of body.matchAll(pattern)) {
        const url = match[1] ?? "";
        if (/^(?:[A-Za-z][A-Za-z0-9+.-]*:|\/\/)/.test(url)) continue;
        const [link = "", fragment = ""] = url.split("#", 2);
        const relative = link.split("?")[0] ?? "";
        const target = (
          relative === ""
            ? file
            : relative.startsWith("/")
              ? relative.slice(1)
              : NodePath.posix.join(NodePath.posix.dirname(file), relative)
        ).replace(/\/$/, "");
        const line = body.slice(0, match.index).split("\n").length;
        if (!forkFile(file)) {
          if (fragment === "" || !files.has(target) || !forkFile(target)) continue;
        } else if (!files.has(target) && !dirs.has(target) && target !== ".") {
          hits.push({ check: "link", path: file, context: `line ${line}: ${url} has no target` });
          continue;
        }
        checkAnchor(file, line, url, target, fragment);
      }
    }
  }

  for (const { path, sha } of scanned) {
    const bytes = bytesOf(sha);
    if (path.endsWith(".md") || !bytes.includes(".md#") || isBinary(bytes)) continue;
    const text = bytes.toString("utf8");
    for (const match of text.matchAll(TEXT_LINKS)) {
      const target = NodePath.posix.normalize(match[1] ?? "");
      if (!files.has(target) || !forkFile(target)) continue;
      const line = text.slice(0, match.index).split("\n").length;
      checkAnchor(path, line, match[0], target, match[2] ?? "");
    }
  }
  return hits;
};

const PROBE_FINDS = [
  {
    id: "O3",
    finds:
      "a bare t3 or T3 that may not be the name: the file has a sibling such as t2 between the same characters, or an instance size (.large) or telecom line follows",
  },
  {
    id: "O4",
    finds: "a rename beside base64-like data, which may be part of an encoded value",
  },
];

// Rule matches on an upstream snapshot: glued tokens (O1), identifiers (O2), positional series
// and instance names (O3), renames beside base64-like data (O4), and every host it names.
const probe = (commit: string) => {
  const upstream = readTree(commit);
  const glued = new Map<string, number>();
  const identifiers = new Map<string, number>();
  const hosts = new Set<string>();
  const unexplained: Array<Hit> = [];
  let path = "";
  const o1 = new Set(O1_RULES);
  const o2 = new Set(O2_RULES);
  const o3 = new Set(O3_RULES);
  const hook: MatchHook = (rule: ContentRule, text: string, match: RegExpExecArray) => {
    const index = match.index;
    const end = index + match[0].length;
    const before = text[index - 1] ?? "";
    const after = text[end] ?? "";
    const gluedBefore = ALPHANUMERIC.test(before) && ALPHANUMERIC.test(match[0].charAt(0));
    const gluedAfter =
      ALPHANUMERIC.test(after) && ALPHANUMERIC.test(match[0].charAt(match[0].length - 1));
    if (o1.has(rule.id) && (gluedBefore || gluedAfter)) {
      tally(glued, tokenAround(text, index, end, /[A-Za-z0-9_]/));
    }
    if (o2.has(rule.id)) tally(identifiers, tokenAround(text, index, end, /[A-Za-z0-9_$]/));
    if (o3.has(rule.id)) {
      const letter = match[0].charAt(0);
      const sibling = new RegExp(`${escapeRegExp(before)}${letter}[0-24-9]${escapeRegExp(after)}`);
      if (
        before !== "" &&
        after !== "" &&
        sibling.test(text) &&
        !O3_REVIEWED.some((pattern) => pattern.test(around(text, index, end)))
      ) {
        unexplained.push({
          check: `O3 series ${rule.id}`,
          path,
          context: around(text, index, end),
        });
      }
      if (INSTANCE_OR_TELECOM.test(text.slice(end, end + 12))) {
        unexplained.push({
          check: `O3 instance ${rule.id}`,
          path,
          context: around(text, index, end),
        });
      }
    }
    if (opaqueRename(rule, text, match)) {
      unexplained.push({ check: `O4 ${rule.id}`, path, context: around(text, index, end) });
    }
  };

  const sources = upstream.filter(
    (entry) =>
      (entry.mode === "100644" || entry.mode === "100755") &&
      !matchesAny(entry.path, [REFERENCES]) &&
      !matchesAny(entry.path, FORK_OWNED) &&
      (entry.path === HOST_PROJECT_FILE ||
        matchesAny(entry.path, [GZIP_TEMPLATES]) ||
        !matchesAny(entry.path, PASSTHROUGH)),
  );
  const blobs = readBlobs(sources.map(({ sha }) => sha));
  for (const entry of sources) {
    const bytes = blobs.get(entry.sha) ?? Buffer.alloc(0);
    if (!matchesAny(entry.path, [GZIP_TEMPLATES]) && isBinary(bytes)) continue;
    path = entry.path;
    const text = textOf(bytes, entry.path);
    for (const match of text.matchAll(HOST)) hosts.add(match[0].toLowerCase());
    applyRules(text, entry.path, CONTENT_RULES, hook);
  }
  return { upstream, glued, identifiers, hosts, unexplained };
};

// Self-tests: each check must fire on its sample and stay quiet on the look-alikes.
const negatives = () => {
  const failures: Array<Hit> = [];
  const fail = (check: string, context: string) => failures.push({ check, path: "-", context });
  for (const input of LOOKALIKES) {
    const { text } = applyRules(input, "lookalike.txt");
    if (text !== input) fail("look-alike renamed", `${input} -> ${text}`);
    for (const check of RESIDUE.filter(({ id }) => ["Z1", "Z2", "Z3", "Z4", "Z5"].includes(id))) {
      if (input.match(check.pattern)) fail(`look-alike ${check.id}`, input);
    }
  }
  for (const [input, expected] of REGRESSIONS) {
    const { text } = applyRules(input, "regression.txt");
    if (text !== expected) fail("regression", `${input} -> ${text}, want ${expected}`);
  }
  let opaqueFlagged = false;
  applyRules(OPAQUE_SAMPLE, "opaque.txt", CONTENT_RULES, (rule, text, match) => {
    opaqueFlagged ||= opaqueRename(rule, text, match);
  });
  if (!opaqueFlagged) fail("O4 self-test", OPAQUE_SAMPLE);
  for (const [id, sample] of CHECK_SAMPLES) {
    const check = [...RESIDUE, ...TEXT_CHECKS, ...IDENTITIES].find(
      (candidate) => candidate.id === id,
    );
    if (check === undefined || sample.match(check.pattern) === null)
      fail(`${id} self-test`, sample);
  }
  if (brandedHosts(HOST_SAMPLE).length === 0) fail("host self-test", HOST_SAMPLE);
  const audit = auditLines("  a@1.0.0:\n", "  a@1.0.1:\n");
  if (audit.unexplained.length !== 2) fail("lockfile audit self-test", JSON.stringify(audit));
  return failures;
};

export const verify = (
  treeish: string,
  upstreamish: string,
  // Given the mirror commit a main line last merged, verify checks that main line.
  options: { mirror?: string } = {},
) => {
  const commit = resolve(`${upstreamish}^{commit}`);
  const target = probe(commit);
  const snapshot = reviewedSnapshot();
  const reviewed =
    snapshot === undefined ? undefined : snapshot === commit ? target : probe(snapshot);
  const output = readTree(resolve(`${treeish}^{tree}`));
  const origin = new Map<string, string>();
  for (const { path } of target.upstream) origin.set(renamePath(path), path);
  origin.set(PROJECT_FILE_TWIN, HOST_PROJECT_FILE);

  const mainline = options.mirror !== undefined;
  const divergence = options.mirror === undefined ? [] : mirrorEdits(options.mirror, treeish);
  const dropped = new Set(
    divergence.filter(({ check }) => check === "dropped").map(({ path }) => path),
  );

  const present = new Set(output.map(({ path }) => path));
  const expected = target.upstream
    .filter(({ path }) => !matchesAny(path, FORK_OWNED))
    .map(({ path }) => renamePath(path));
  if (target.upstream.some(({ path }) => path === HOST_PROJECT_FILE)) {
    expected.push(PROJECT_FILE_TWIN);
  }
  const missing = expected
    .filter((path) => !present.has(path) && !dropped.has(path))
    .map((path) => ({ check: "missing", path, context: `no entry for ${origin.get(path)}` }));

  const found = scan(output, origin, target.hosts, mainline);
  const links = mainline
    ? brokenLinks(output, found.blobs, (path) => isForkFile(origin, path))
    : [];
  const forkOwnedAbsent = mainline
    ? target.upstream
        .map(({ path }) => path)
        .filter((path) => matchesAny(path, FORK_OWNED) && !present.has(renamePath(path)))
    : [];
  const notProvided = forkOwnedAbsent
    .filter((path) => matchesAny(path, FORK_OWNED_NOT_PROVIDED))
    .map((path) => renamePath(path));
  const forkOwnedMissing = forkOwnedAbsent
    .filter((path) => !matchesAny(path, FORK_OWNED_NOT_PROVIDED))
    .map((path) => ({
      check: "fork-owned-missing",
      path: renamePath(path),
      context: `no fork file for ${path}`,
    }));
  const failures = negatives();
  const strays = mainline
    ? []
    : found.unmapped.map((path) => ({ check: "unmapped", path, context: "no upstream path" }));
  const unexplained = [
    ...missing,
    ...forkOwnedMissing,
    ...strays,
    ...found.unexplained,
    ...links,
    ...target.unexplained,
    ...failures,
  ];
  const byCheck = new Map<string, number>();
  for (const hit of unexplained) tally(byCheck, hit.check.split(" ")[0] ?? hit.check);
  const finds: Record<string, string> = {};
  for (const check of [...RESIDUE, ...TEXT_CHECKS, ...IDENTITIES, ...PROBE_FINDS]) {
    if (byCheck.has(check.id)) finds[check.id] = check.finds;
  }
  const newTokens =
    reviewed === undefined
      ? null
      : {
          glued: [...target.glued.keys()].filter((token) => !reviewed.glued.has(token)).sort(),
          identifiers: [...target.identifiers.keys()]
            .filter((token) => !reviewed.identifiers.has(token))
            .sort(),
        };

  const summary = [
    `checks: ${Object.entries(found.counts)
      .map(
        ([id, { hits, allowed }]) => `${id} ${hits}${allowed ? ` (${allowed} allowlisted)` : ""}`,
      )
      .join(", ")}`,
    `missing upstream paths: ${missing.length}, unmapped output paths: ${found.unmapped.length}`,
    ...(options.mirror === undefined
      ? []
      : [
          `main line since mirror ${options.mirror.slice(0, 10)}: ${divergence.length} upstream-derived paths changed or dropped, ${links.length} broken links, ${forkOwnedMissing.length} fork-owned upstream paths without a fork file, ${notProvided.length} left out on purpose`,
        ]),
    `hosts with a desk or upware label outside reserved TLDs: ${[...found.hosts.keys()].sort().join(", ") || "none"}`,
    newTokens === null
      ? `O1: ${target.glued.size} glued tokens; O2: ${target.identifiers.size} identifiers; new ones unknown`
      : `O1: ${target.glued.size} glued tokens, ${newTokens.glued.length} new since ${REVIEWED_UPSTREAM.slice(0, 10)}; O2: ${target.identifiers.size} identifiers, ${newTokens.identifiers.length} new`,
    `self-tests: ${LOOKALIKES.length} look-alikes, ${REGRESSIONS.length} regressions, ${CHECK_SAMPLES.length} check samples, failures: ${failures.length}`,
    `unexplained: ${unexplained.length}${
      byCheck.size
        ? ` (${[...byCheck].map(([check, count]) => `${check} ${count}`).join(", ")})`
        : ""
    }`,
  ];
  return {
    summary,
    checks: found.counts,
    unmapped: found.unmapped,
    divergence,
    forkOwnedNotProvided: notProvided,
    hosts: Object.fromEntries([...found.hosts].sort()),
    newTokens,
    probes: {
      glued: Object.fromEntries([...target.glued].sort()),
      identifiers: Object.fromEntries([...target.identifiers].sort()),
    },
    unexplained,
    finds,
  };
};
