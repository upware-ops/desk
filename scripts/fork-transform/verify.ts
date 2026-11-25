// @effect-diagnostics nodeBuiltinImport:off - runs on a fresh checkout before `vp i`, so only Node built-ins exist.
import * as NodeZlib from "node:zlib";

import {
  CONTENT_RULES,
  FORK_OWNED,
  GZIP_TEMPLATES,
  HOST_PROJECT_FILE,
  LOOKALIKES,
  O1_REVIEWED,
  O1_RULES,
  O2_REVIEWED,
  O2_RULES,
  O3_RULES,
  O4_REVIEWED,
  OPAQUE_SAMPLE,
  PASSTHROUGH,
  PROJECT_FILE_TWIN,
  REGRESSIONS,
  RESIDUE,
  RESIDUE_ALLOWLIST,
  UNMASKED_RESIDUE,
  type ContentRule,
} from "./rules.ts";
import {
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
const ALPHANUMERIC = /[A-Za-z0-9]/;
const BASE64_RUN = /^[A-Za-z0-9+/=_-]+$/;
const WORD = /[a-z]{4}|[A-Z][a-z]{3}/;
const INSTANCE_OR_TELECOM = /^(?:\.(?:nano|micro|small|medium|large|\d*xlarge)\b| lines?\b)/;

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

const lineWindow = (text: string, index: number, lines: number) => {
  let start = index;
  for (let seen = 0; start > 0 && seen <= lines; start--) if (text[start - 1] === "\n") seen++;
  let stop = index;
  for (let seen = 0; stop < text.length && seen <= lines; stop++) if (text[stop] === "\n") seen++;
  return text.slice(start, stop);
};

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const tally = (counts: Map<string, number>, key: string) =>
  counts.set(key, (counts.get(key) ?? 0) + 1);

const scanned = (entry: TreeEntry, upstreamPath: string) =>
  (entry.mode === "100644" || entry.mode === "100755") &&
  !matchesAny(upstreamPath, FORK_OWNED) &&
  (entry.path === PROJECT_FILE_TWIN ||
    matchesAny(upstreamPath, [GZIP_TEMPLATES]) ||
    !matchesAny(upstreamPath, PASSTHROUGH));

const textOf = (bytes: Buffer, path: string) =>
  matchesAny(path, [GZIP_TEMPLATES])
    ? decodeText(NodeZlib.gunzipSync(bytes), path)
    : decodeText(bytes, path);

const residue = (output: ReadonlyArray<TreeEntry>, origin: ReadonlyMap<string, string>) => {
  const counts: Record<string, { hits: number; allowed: number }> = {};
  for (const check of [...RESIDUE, ...UNMASKED_RESIDUE]) counts[check.id] = { hits: 0, allowed: 0 };
  const unexplained: Array<Hit> = [];
  const unmapped = output.filter(({ path }) => !origin.has(path)).map(({ path }) => path);
  const targets = output.filter((entry) => scanned(entry, origin.get(entry.path) ?? entry.path));
  const blobs = readBlobs(targets.map(({ sha }) => sha));

  for (const entry of targets) {
    const bytes = blobs.get(entry.sha) ?? Buffer.alloc(0);
    if (!matchesAny(entry.path, [GZIP_TEMPLATES]) && isBinary(bytes)) continue;
    const upstreamPath = origin.get(entry.path) ?? entry.path;
    let text: string;
    try {
      text = textOf(bytes, upstreamPath);
    } catch (error) {
      unexplained.push({ check: "decode", path: entry.path, context: String(error) });
      continue;
    }
    const masked = applyRules(text, upstreamPath, PROTECT).text;
    const spans = RESIDUE_ALLOWLIST.filter(({ scope }) => matchesAny(upstreamPath, scope)).flatMap(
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
    const record = (check: string, source: string, match: RegExpExecArray, allowable: boolean) => {
      const counter = counts[check] ?? { hits: 0, allowed: 0 };
      counter.hits++;
      const end = match.index + match[0].length;
      if (allowable && spans.some(([start, stop]) => start <= match.index && end <= stop)) {
        counter.allowed++;
      } else {
        unexplained.push({ check, path: entry.path, context: around(source, match.index, end) });
      }
    };
    for (const check of RESIDUE) {
      for (const match of masked.matchAll(check.pattern)) record(check.id, masked, match, true);
    }
    for (const check of UNMASKED_RESIDUE) {
      for (const match of text.matchAll(check.pattern)) record(check.id, text, match, false);
    }
  }
  return { counts, unexplained, unmapped };
};

const probes = (upstream: ReadonlyArray<TreeEntry>) => {
  const glued = new Map<string, number>();
  const neighbours = new Map<string, number>();
  const identifiers = new Map<string, number>();
  const firstSeen = new Map<string, Hit>();
  const unexplained: Array<Hit> = [];
  let path = "";
  const o1 = new Set(O1_RULES);
  const o2 = new Set(O2_RULES);
  const o3 = new Set(O3_RULES);
  const reviewed = new Set([...O1_REVIEWED, ...O2_REVIEWED]);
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
      if (gluedBefore || gluedAfter) {
        const token = tokenAround(text, index, end, /[A-Za-z0-9_]/);
        tally(glued, token);
        if (!firstSeen.has(token))
          firstSeen.set(token, { check: `O1 ${rule.id}`, path, context: token });
      }
    }
    if (o2.has(rule.id)) {
      const token = tokenAround(text, index, end, /[A-Za-z0-9_$]/);
      tally(identifiers, token);
      if (!firstSeen.has(token))
        firstSeen.set(token, { check: `O2 ${rule.id}`, path, context: token });
    }
    if (o3.has(rule.id)) {
      const letter = match[0].charAt(0);
      const sibling = new RegExp(`${escapeRegExp(before)}${letter}[124]${escapeRegExp(after)}`);
      if (before !== "" && after !== "" && sibling.test(lineWindow(text, index, 3))) {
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
      !matchesAny(entry.path, [".repos/**"]) &&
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
    applyRules(textOf(bytes, entry.path), entry.path, CONTENT_RULES, hook);
  }
  for (const [token, hit] of firstSeen) if (!reviewed.has(token)) unexplained.push(hit);
  return {
    glued: Object.fromEntries([...glued].sort()),
    neighbours: Object.fromEntries([...neighbours].sort()),
    identifiers: Object.fromEntries([...identifiers].sort()),
    unexplained,
  };
};

const negatives = () => {
  const failures: Array<Hit> = [];
  for (const input of LOOKALIKES) {
    const { text } = applyRules(input, "lookalike.txt");
    if (text !== input)
      failures.push({ check: "look-alike renamed", path: "-", context: `${input} -> ${text}` });
    for (const check of RESIDUE.slice(0, 5)) {
      if (input.match(check.pattern))
        failures.push({ check: `look-alike ${check.id}`, path: "-", context: input });
    }
  }
  for (const [input, expected] of REGRESSIONS) {
    const { text } = applyRules(input, "regression.txt");
    if (text !== expected) {
      failures.push({
        check: "regression",
        path: "-",
        context: `${input} -> ${text}, want ${expected}`,
      });
    }
  }
  let opaqueFlagged = false;
  applyRules(OPAQUE_SAMPLE, "opaque.txt", CONTENT_RULES, (rule, text, match) => {
    opaqueFlagged ||= opaqueRename(rule, text, match);
  });
  if (!opaqueFlagged) failures.push({ check: "O4 self-test", path: "-", context: OPAQUE_SAMPLE });
  return failures;
};

export const verify = (treeish: string, upstreamish: string) => {
  const upstream = readTree(resolve(`${upstreamish}^{commit}`));
  const output = readTree(resolve(`${treeish}^{tree}`));
  const origin = new Map<string, string>();
  for (const { path } of upstream) origin.set(renamePath(path), path);
  origin.set(PROJECT_FILE_TWIN, HOST_PROJECT_FILE);

  const scan = residue(output, origin);
  const probe = probes(upstream);
  const failures = negatives();
  const unexplained = [...scan.unexplained, ...probe.unexplained, ...failures];
  const byCheck = new Map<string, number>();
  for (const hit of unexplained) tally(byCheck, hit.check.split(" ")[0] ?? hit.check);

  const summary = [
    `residue: ${Object.entries(scan.counts)
      .map(
        ([id, { hits, allowed }]) => `${id} ${hits}${allowed ? ` (${allowed} allowlisted)` : ""}`,
      )
      .join(", ")}`,
    `O1: ${Object.keys(probe.glued).length} distinct glued tokens, O2: ${Object.keys(probe.identifiers).length} distinct identifiers`,
    `look-alikes: ${LOOKALIKES.length}, regressions: ${REGRESSIONS.length}, failures: ${failures.length}`,
    `unmapped output paths: ${scan.unmapped.length}`,
    `unexplained: ${unexplained.length}${
      byCheck.size
        ? ` (${[...byCheck].map(([check, count]) => `${check} ${count}`).join(", ")})`
        : ""
    }`,
  ];
  return {
    summary,
    residue: scan.counts,
    unmapped: scan.unmapped,
    probes: { glued: probe.glued, neighbours: probe.neighbours, identifiers: probe.identifiers },
    unexplained,
  };
};
