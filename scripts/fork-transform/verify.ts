// @effect-diagnostics nodeBuiltinImport:off - runs on a fresh checkout before `vp i`, so only Node built-ins exist.
import * as NodeZlib from "node:zlib";

import {
  CHECK_SAMPLES,
  CONTENT_RULES,
  FORK_OWNED,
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
import { MESSAGE_SAMPLE, auditKeys, mirrorMessageBody } from "./phase-b.ts";
import {
  REFERENCES,
  applyRules,
  decodeText,
  isBinary,
  matchesAny,
  readBlobs,
  readTree,
  renamePath,
  resolve,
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
  /(?<=[A-Za-z][A-Za-z0-9+.-]*:\/\/|[A-Za-z0-9._%+-]@)(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,24}(?![A-Za-z0-9_-])/g;
const REVIEWED_HOST_NAMES = new Set(REVIEWED_HOSTS.map(([host]) => host));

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
  const skipped = (path: string) => {
    const from = origin.get(path);
    return (
      matchesAny(path, [REFERENCES]) ||
      (mainline &&
        (matchesAny(path, [TOOL_DIR]) || from === undefined || matchesAny(from, FORK_OWNED)))
    );
  };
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

  for (const entry of targets) {
    const bytes = blobs.get(entry.sha) ?? Buffer.alloc(0);
    const upstreamPath = origin.get(entry.path) ?? entry.path;

    for (const check of IDENTITIES) {
      const text = anyText(bytes);
      for (const match of text.matchAll(check.pattern)) {
        record(check.id, entry.path, text, match.index, match.index + match[0].length);
      }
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
    for (const { host, index } of brandedHosts(text)) {
      tally(hosts, host);
      if (upstreamHosts.has(host) || REVIEWED_HOST_NAMES.has(host)) continue;
      unexplained.push({ check: "host", path: entry.path, context: around(text, index) });
    }
  }
  return { counts, unexplained, unmapped, hosts };
};

// Rule matches on an upstream snapshot: glued tokens (O1), identifiers (O2), positional series
// and instance names (O3), renames beside base64-like data (O4), and every host it names.
const probe = (commit: string) => {
  const upstream = readTree(commit);
  const glued = new Map<string, number>();
  const neighbours = new Map<string, number>();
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
    if (o1.has(rule.id)) {
      tally(neighbours, `${rule.id} ${gluedBefore ? before : "_"}|${gluedAfter ? after : "_"}`);
      if (gluedBefore || gluedAfter) tally(glued, tokenAround(text, index, end, /[A-Za-z0-9_]/));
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
  return { upstream, glued, neighbours, identifiers, hosts, unexplained };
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
    const check = TEXT_CHECKS.find((candidate) => candidate.id === id);
    if (check === undefined || sample.match(check.pattern) === null)
      fail(`${id} self-test`, sample);
  }
  if (brandedHosts(HOST_SAMPLE).length === 0) fail("host self-test", HOST_SAMPLE);
  const message = mirrorMessageBody(MESSAGE_SAMPLE);
  if (/#\d/.test(message)) fail("message self-test", message);
  const audit = auditKeys(new Set(["packages a@1.0.0"]), new Set(["packages a@1.0.1"]), /file:/);
  if (audit.unexplained.length !== 2) fail("lockfile audit self-test", JSON.stringify(audit));
  return failures;
};

export const verify = (
  treeish: string,
  upstreamish: string,
  options: { mainline?: boolean } = {},
) => {
  const commit = resolve(`${upstreamish}^{commit}`);
  const target = probe(commit);
  const reviewed = commit === resolve(REVIEWED_UPSTREAM) ? target : probe(REVIEWED_UPSTREAM);
  const output = readTree(resolve(`${treeish}^{tree}`));
  const origin = new Map<string, string>();
  for (const { path } of target.upstream) origin.set(renamePath(path), path);
  origin.set(PROJECT_FILE_TWIN, HOST_PROJECT_FILE);

  const present = new Set(output.map(({ path }) => path));
  const expected = target.upstream
    .filter(({ path }) => !matchesAny(path, FORK_OWNED))
    .map(({ path }) => renamePath(path));
  if (target.upstream.some(({ path }) => path === HOST_PROJECT_FILE)) {
    expected.push(PROJECT_FILE_TWIN);
  }
  const missing = expected
    .filter((path) => !present.has(path))
    .map((path) => ({ check: "missing", path, context: `no entry for ${origin.get(path)}` }));

  const found = scan(output, origin, target.hosts, options.mainline === true);
  const failures = negatives();
  const unexplained = [...missing, ...found.unexplained, ...target.unexplained, ...failures];
  const byCheck = new Map<string, number>();
  for (const hit of unexplained) tally(byCheck, hit.check.split(" ")[0] ?? hit.check);
  const newTokens = {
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
    `hosts with a desk or upware label outside reserved TLDs: ${[...found.hosts.keys()].sort().join(", ") || "none"}`,
    `O1: ${target.glued.size} glued tokens, ${newTokens.glued.length} new since ${REVIEWED_UPSTREAM.slice(0, 10)}; O2: ${target.identifiers.size} identifiers, ${newTokens.identifiers.length} new`,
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
    hosts: Object.fromEntries([...found.hosts].sort()),
    newTokens,
    probes: {
      glued: Object.fromEntries([...target.glued].sort()),
      neighbours: Object.fromEntries([...target.neighbours].sort()),
      identifiers: Object.fromEntries([...target.identifiers].sort()),
    },
    unexplained,
  };
};
