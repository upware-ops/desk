// The ordered rules that turn an upstream T3 Code snapshot into Desk. Upstream-derived files are
// never edited by hand: a needed change becomes a rule here and the tree is regenerated.
// Masks replace a kept T3/t3 with U+F8F0/U+F8F1 until the restore rules run.

type RuleKind =
  | "protect"
  | "host"
  | "binding"
  | "collision"
  | "handEdit"
  | "fork"
  | "rename"
  | "restore";

export interface ContentRule {
  readonly order: number;
  readonly id: string;
  readonly kind: RuleKind;
  readonly pattern: RegExp;
  readonly replacement: string;
  // Globs over the upstream path, before any rename.
  readonly scope: "*" | ReadonlyArray<string>;
  // Fails the transform when the scope, or any literal path in it, has no match.
  readonly anchored: boolean;
  readonly appliesToPaths: boolean;
  readonly purpose: string;
}

const TEST_FIXTURES = ["**/*.test.*", "evals/**"];

// SVG path data of the T3 glyph inlined upstream, and the Desk mark (assets/prod/logo.svg) that
// fills the same box of the 128-unit canvas.
const T3_GLYPH_PATH =
  "M33.4509 93V47.56H15.5309V37H64.3309V47.56H46.4109V93H33.4509ZM86.7253 93.96C82.832 93.96 78.9653 93.4533 75.1253 92.44C71.2853 91.3733 68.032 89.88 65.3653 87.96L70.4053 78.04C72.5386 79.5867 75.0186 80.8133 77.8453 81.72C80.672 82.6267 83.5253 83.08 86.4053 83.08C89.6586 83.08 92.2186 82.44 94.0853 81.16C95.952 79.88 96.8853 78.12 96.8853 75.88C96.8853 73.7467 96.0586 72.0667 94.4053 70.84C92.752 69.6133 90.0853 69 86.4053 69H80.4853V60.44L96.0853 42.76L97.5253 47.4H68.1653V37H107.365V45.4L91.8453 63.08L85.2853 59.32H89.0453C95.9253 59.32 101.125 60.8667 104.645 63.96C108.165 67.0533 109.925 71.0267 109.925 75.88C109.925 79.0267 109.099 81.9867 107.445 84.76C105.792 87.48 103.259 89.6933 99.8453 91.4C96.432 93.1067 92.0586 93.96 86.7253 93.96Z";
const DESK_GLYPH_PATH =
  "M22.5309 37H102.925A7 7 0 0 1 109.925 44V54A7 7 0 0 1 102.925 61H100.925A3 3 0 0 0 97.925 64V89.96A4 4 0 0 1 93.925 93.96H83.925A4 4 0 0 1 79.925 89.96V64A3 3 0 0 0 76.925 61H48.5309A3 3 0 0 0 45.5309 64V89.96A4 4 0 0 1 41.5309 93.96H31.5309A4 4 0 0 1 27.5309 89.96V64A3 3 0 0 0 24.5309 61H22.5309A7 7 0 0 1 15.5309 54V44A7 7 0 0 1 22.5309 37Z";

export const CONTENT_RULES: ReadonlyArray<ContentRule> = [
  {
    order: 10,
    id: "mask-data-uri-T3",
    kind: "protect",
    pattern: /(?<=;base64,[A-Za-z0-9+/=]*)T3/g,
    replacement: "\uF8F0",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "KEEP opaque bytes: digraph inside a base64 data URI (apps/desktop/resources/dmg/dmg-background-nightly.svg, apps/web/src/components/Icons.tsx)",
  },
  {
    order: 11,
    id: "mask-data-uri-t3",
    kind: "protect",
    pattern: /(?<=;base64,[A-Za-z0-9+/=]*)t3/g,
    replacement: "\uF8F1",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "as above, lowercase",
  },
  {
    order: 14,
    id: "mask-opaque-string-T3",
    kind: "protect",
    pattern:
      /(?<=\\?"(?=[A-Za-z0-9+/=_-]{40,}\\?")(?=[A-Za-z0-9+/=_-]*[a-z])(?=[A-Za-z0-9+/=_-]*[A-Z])(?=(?:[A-Za-z+/=_-]*[0-9]){4})[A-Za-z0-9+/=_-]*)T3/g,
    replacement: "\uF8F0",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "KEEP opaque bytes: digraph inside a quoted string that is one 40+ character base64url run with both cases and 4+ digits (recorded signatures, encrypted content, random ids in replay fixtures)",
  },
  {
    order: 15,
    id: "mask-opaque-string-t3",
    kind: "protect",
    pattern:
      /(?<=\\?"(?=[A-Za-z0-9+/=_-]{40,}\\?")(?=[A-Za-z0-9+/=_-]*[a-z])(?=[A-Za-z0-9+/=_-]*[A-Z])(?=(?:[A-Za-z+/=_-]*[0-9]){4})[A-Za-z0-9+/=_-]*)t3(?!-[a-z])/g,
    replacement: "\uF8F1",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "as above, lowercase; not when followed by -<lowercase>, so recorded workspace names such as t3-orchestrator-v2-* are renamed the same way in every encoding",
  },
  {
    order: 16,
    id: "neutral-host-classification-fixture",
    kind: "binding",
    pattern: /(?<=")t3\.chat(?=",)/g,
    replacement: "example.org",
    scope: ["packages/shared/src/hostClassification.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "BINDING: the public-host fixture needs a public host; t3chat.desk.invalid ends in the private .invalid TLD (hostClassification.ts) and would flip the expectation",
  },
  {
    order: 17,
    id: "host-t3.gg",
    kind: "binding",
    pattern: /(?<![A-Za-z0-9])t3(\\?)\.gg(?![A-Za-z0-9])/gi,
    replacement: "desk$1.invalid",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "BINDING: the upstream founder's site t3.gg would otherwise become the real domain desk.gg",
  },
  {
    order: 18,
    id: "host-t3.tools",
    kind: "binding",
    pattern: /(?<![A-Za-z0-9])t3(\\?)\.tools(?![A-Za-z0-9])/gi,
    replacement: "upware$1.desk$1.invalid",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "BINDING: the upstream company domain t3.tools (legal and privacy contacts) would otherwise become desk.tools",
  },
  {
    order: 19,
    id: "host-t3.chat",
    kind: "binding",
    pattern: /(?<![A-Za-z0-9])t3(\\?)\.chat(?![A-Za-z0-9])/gi,
    replacement: "\uF8F1chat$1.desk$1.invalid",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "BINDING: T3 Chat's host t3.chat becomes t3chat.desk.invalid; the product name and its identifiers stay (masks 20 and 21)",
  },
  {
    order: 20,
    id: "mask-t3chat-T3",
    kind: "protect",
    pattern:
      /T3(?=[-_. ]?[Cc][Hh][Aa][Tt](?![a-z])|[ \t]*\r?\n[ \t]*(?:(?:\/\/+|\*|#+|>)[ \t]*)?Chat(?![a-z]))/g,
    replacement: "\uF8F0",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose:
      "KEEP third-party product T3 Chat in every spelling: T3 Chat, T3-Chat-Konto, T3Chat*, T3CHAT_*, T3_CHAT_*; not t3_chats (a drawable)",
  },
  {
    order: 21,
    id: "mask-t3chat-t3",
    kind: "protect",
    pattern:
      /t3(?=[-_. ]?[Cc][Hh][Aa][Tt](?![a-z])|[ \t]*\r?\n[ \t]*(?:(?:\/\/+|\*|#+|>)[ \t]*)?Chat(?![a-z]))/g,
    replacement: "\uF8F1",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose:
      "KEEP t3chat, t3-chat, t3-chat-dark, t3.chat, t3 chat, t3Chat*, infra/relay/src/t3chat/",
  },
  {
    order: 22,
    id: "mask-t3chat-api",
    kind: "protect",
    pattern: /(?<=\/link\/|\/api\/)t3(?=code(?:\/(?:un)?link)?(?![A-Za-z0-9-]))/g,
    replacement: "\uF8F1",
    scope: ["infra/relay/**"],
    anchored: false,
    appliesToPaths: false,
    purpose: "KEEP T3 Chat's own HTTP API paths /link/t3code, /api/t3code/link, /api/t3code/unlink",
  },
  {
    order: 23,
    id: "mask-t3chat-env",
    kind: "protect",
    pattern: /T3(?=CODE_LINK_SECRET)/g,
    replacement: "\uF8F0",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "KEEP T3CODE_LINK_SECRET, an environment variable of T3 Chat's deployment",
  },
  {
    order: 24,
    id: "mask-fork-version-tag",
    kind: "protect",
    pattern: /(?<=-)t3(?=\.(?:[0-9]+|N)(?![A-Za-z0-9]))/g,
    replacement: "\uF8F1",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "KEEP vendored fork version tags -t3.N and the tarball names that carry them",
  },
  {
    order: 25,
    id: "mask-handles",
    kind: "protect",
    pattern: /(?<![A-Za-z0-9])t3(?=dotgg|dotcodes)/g,
    replacement: "\uF8F1",
    scope: TEST_FIXTURES,
    anchored: false,
    appliesToPaths: false,
    purpose:
      "KEEP the GitHub logins t3dotgg and t3dotcodes in test and eval fixtures; shipped files get no upstream handle",
  },
  {
    order: 26,
    id: "mask-wikipedia-t3",
    kind: "protect",
    pattern: /T3(?=_\(protocol\))/g,
    replacement: "\uF8F0",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "KEEP external URL wiki/T3_(protocol)",
  },
  {
    order: 27,
    id: "mask-t3lo",
    kind: "protect",
    pattern: /t3(?=lo\.test)/g,
    replacement: "\uF8F1",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      'KEEP t3lo.test: must stay as long as "localhost" (byte-for-byte host swap in the iOS preview tunnel)',
  },
  {
    order: 28,
    id: "mask-wasm-import",
    kind: "protect",
    pattern: /t3(?=_write_pty)/g,
    replacement: "\uF8F1",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "KEEP t3_write_pty: import name compiled into the committed ghostty-write-pty.wasm",
  },
  {
    order: 29,
    id: "mask-t3vt",
    kind: "protect",
    pattern: /T3(?=VT(?![A-Za-z0-9]))/g,
    replacement: "\uF8F0",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: 'KEEP "T3VT": comment naming the numeric snapshot magic 0x54563354',
  },
  {
    order: 30,
    id: "mask-ghostty-branch",
    kind: "protect",
    pattern: /t3(?=code[/-]custom-io-ordered-feed)/g,
    replacement: "\uF8F1",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "KEEP third-party branch Yash-Singh1/ghostty tree/t3code/custom-io-ordered-feed and the version string built from it",
  },
  {
    order: 31,
    id: "mask-legacy-theme-ids",
    kind: "protect",
    pattern: /(?<![A-Za-z0-9])t3(?=-(?:grove|ocean|ember|iris)(?![A-Za-z0-9-]))/g,
    replacement: "\uF8F1",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "KEEP legacy theme ids t3-grove/ocean/ember/iris: they exist only to recognise old stored values",
  },
  {
    order: 32,
    id: "mask-ci-guards",
    kind: "protect",
    pattern: /(?<=github\.repository == 'pingdotgg\/)t3(?=code')/g,
    replacement: "\uF8F1",
    scope: [".github/**"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "KEEP the 12 workflow guards github.repository == 'pingdotgg/t3code': renaming them switches upstream-only release, deploy and store automation on in the fork",
  },
  {
    order: 33,
    id: "mask-ci-gate-script",
    kind: "protect",
    pattern: /(?<=GITHUB_REPOSITORY(?: !==|:) "pingdotgg\/)t3(?=code")/g,
    replacement: "\uF8F1",
    scope: ["infra/task-cache/scripts/install-ci.ts", "infra/task-cache/src/runHook.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: "KEEP the task-cache CI install gate and the test that feeds it",
  },
  {
    order: 34,
    id: "mask-provenance-links",
    kind: "protect",
    pattern:
      /(?<=pingdotgg\\?\/)t3(?=code(?:\\?\/(?:pull|issues|discussions)\\?\/|#)(?:[0-9]|\\d))/g,
    replacement: "\uF8F1",
    scope: ["scripts/lib/linux-arm64-sea.ts", "evals/**"],
    anchored: false,
    appliesToPaths: false,
    purpose:
      "KEEP links to upstream history (workaround PR, tracking issue, eval case sources), plain or regex-escaped as in the eval test that checks them: the content exists only upstream",
  },
  {
    order: 35,
    id: "mask-monogram-web",
    kind: "protect",
    pattern: /(?<=\[")T3(?=", true\])/g,
    replacement: "\uF8F0",
    scope: ["apps/web/src/projectIconOptions.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: 'KEEP two-character monogram fixture: "Desk" would flip the expected result',
  },
  {
    order: 36,
    id: "mask-monogram-mobile-title",
    kind: "protect",
    pattern: /(?<=\[")t3(?=code", "T3", "teal"\])/g,
    replacement: "\uF8F1",
    scope: ["apps/mobile/src/lib/projectIcon.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: 'KEEP derived expectation ["t3code", "T3", "teal"]',
  },
  {
    order: 37,
    id: "mask-monogram-mobile-mark",
    kind: "protect",
    pattern: /(?<=code", ")T3(?=", "teal"\])/g,
    replacement: "\uF8F0",
    scope: ["apps/mobile/src/lib/projectIcon.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: "second half of the same fixture",
  },
  {
    order: 38,
    id: "mask-width-fixture",
    kind: "protect",
    pattern: /(?<=I know )t3(?= code exposes a websocket)/g,
    replacement: "\uF8F1",
    scope: ["apps/mobile/modules/t3-composer-editor/**"],
    anchored: true,
    appliesToPaths: false,
    purpose: "KEEP: the test needs this exact sentence to measure a fractional width",
  },
  {
    order: 39,
    id: "mask-speech-fixture-T3",
    kind: "protect",
    pattern: /T3(?=\s+Code)/g,
    replacement: "\uF8F0",
    scope: ["packages/shared/src/speech.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: "KEEP spelling/whitespace normalisation inputs and their expectation as a unit",
  },
  {
    order: 40,
    id: "mask-speech-fixture-t3",
    kind: "protect",
    pattern: /t3(?= code")/g,
    replacement: "\uF8F1",
    scope: ["packages/shared/src/speech.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: "as above",
  },
  {
    order: 41,
    id: "mask-browse-fixture-T3",
    kind: "protect",
    pattern: /T3/g,
    replacement: "\uF8F0",
    scope: ["packages/client-runtime/src/state/filesystem.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      'KEEP the browse and tab-completion fixtures as upstream wrote them: queries such as "t3c" and "tcd" are subsequences of the fixture word t3code, and no Desk spelling keeps both sides of each pair',
  },
  {
    order: 42,
    id: "mask-relay-default-label",
    kind: "protect",
    pattern: /T3(?= Environment)/g,
    replacement: "\uF8F0",
    scope: ["infra/relay/src/persistence/schema.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "KEEP the Postgres column default 'T3 Environment': it must equal the hashed baseline migration (infra/relay/migrations is passthrough)",
  },
  {
    order: 43,
    id: "mask-search-prefix-fixtures",
    kind: "protect",
    pattern: /(?<=")t3(?=co(?:ed)?"|code perf audit")/g,
    replacement: "\uF8F1",
    scope: ["packages/shared/src/paletteSearch.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      'KEEP both sides of each fuzzy-search pair: "t3co" and "t3coed" are a prefix and a typo of the fixture word t3code, so the titles they rank keep it too',
  },
  {
    order: 44,
    id: "neutral-truncated-url-fixture",
    kind: "binding",
    pattern: /(?<=https:\/\/)t3\.code(?![a-z])/g,
    replacement: "desk.invali",
    scope: ["apps/web/src/terminal/ghostty/surface.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "BINDING: the deliberately cut-off fixture URL stays a one-character-short prefix of the full URL, which host-t3.codes turns into https://desk.invalid",
  },
  {
    order: 45,
    id: "mask-upstream-attribution",
    kind: "protect",
    pattern: /T3(?= Code has substantially modified)/g,
    replacement: "\uF8F0",
    scope: ["apps/mobile/modules/t3-source-text/UPSTREAM.md"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      'KEEP the provenance sentence "T3 Code has substantially modified and renamed the implementation": it records who changed the MIT-licensed upstream code',
  },
  {
    order: 46,
    id: "mask-series-thread-id",
    kind: "protect",
    pattern: /(?<=threads\/env-2\/|threadId === "|"env-2", ")t3(?=[)"])/g,
    replacement: "\uF8F1",
    scope: ["packages/shared/src/composerContextReferences.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      'KEEP a positional fixture id: thread ids "t1", "t2", "t3" in one test are a series, not the brand',
  },
  {
    order: 47,
    id: "mask-series-review-thread",
    kind: "protect",
    pattern: /(?<=thread\(")T3(?=", "c3"\))/g,
    replacement: "\uF8F0",
    scope: ["packages/source-control-github/src/server/GitHubPullRequestApi.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      'KEEP a positional fixture id: review threads "T2", "T3" paired with comments "c2", "c3"',
  },
  {
    order: 48,
    id: "mask-series-thread-link",
    kind: "protect",
    pattern: /(?<=v2\/code\/)t3(?=>)/g,
    replacement: "\uF8F1",
    scope: ["packages/shared/src/threadLinks.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      'KEEP a positional fixture id: thread links name threads "t1", "t2", "t3"; the third is a series member, not the brand',
  },
  {
    order: 49,
    id: "mask-browse-fixture-t3",
    kind: "protect",
    pattern: /(?<!@)t3(?!tools\/)/g,
    replacement: "\uF8F1",
    scope: ["packages/client-runtime/src/state/filesystem.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: "as above, lowercase; the @t3tools/ import is still renamed",
  },
  {
    order: 50,
    id: "host-live-db-agents",
    kind: "host",
    pattern:
      /(`~\/\.)t3(\/userdata` is the developer's real )T3 Code( database, in use while you work\.)/g,
    replacement:
      "$1desk$2Desk$3 The \uF8F0 Code instance this repository is developed from keeps its own live database in `~/.\uF8F1/userdata`; the same rules apply to it.",
    scope: ["AGENTS.md"],
    anchored: true,
    appliesToPaths: false,
    purpose: "HOST: keep the warning for the host database while adding the Desk one",
  },
  {
    order: 51,
    id: "host-live-db-skills",
    kind: "host",
    pattern: /`~\/\.t3\/userdata`/g,
    replacement: "`~/.desk/userdata` or the host's `~/.\uF8F1/userdata`",
    scope: [
      ".agents/skills/test-t3-app/SKILL.md",
      ".agents/skills/test-t3-mobile/SKILL.md",
      "SECURITY.md",
    ],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "HOST: skills and the root threat model must keep warning agents off the host T3 Code database",
  },
  {
    order: 52,
    id: "host-feature-names",
    kind: "host",
    pattern:
      /T3(?='s built-in Browser panel|'s interaction tools| boots the device| device tools|'s Browser panel|'s Device panel)/g,
    replacement: "\uF8F0",
    scope: [
      ".agents/skills/test-t3-app/SKILL.md",
      ".agents/skills/test-t3-mobile/SKILL.md",
      ".agents/skills/test-t3-app/agents/openai.yaml",
      ".agents/skills/test-t3-mobile/agents/openai.yaml",
    ],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "HOST: the Browser panel, Device panel and device tools belong to the host app (T3 Code) until Desk hosts its own development",
  },
  {
    order: 52.1,
    id: "host-skill-descriptions",
    kind: "host",
    pattern: /(?<=through )its(?= built-in Browser panel| Device panel)/g,
    replacement: "\uF8F0's",
    scope: [".agents/skills/test-t3-app/SKILL.md", ".agents/skills/test-t3-mobile/SKILL.md"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "HOST: renamed, the skill descriptions called the host's panels Desk's own; they name the host as the bodies do",
  },
  {
    order: 53,
    id: "host-project-root-env",
    kind: "host",
    pattern: /process\.env\.T3CODE_PROJECT_ROOT/g,
    replacement: "process.env.DESK_PROJECT_ROOT ?? process.env.\uF8F0CODE_PROJECT_ROOT",
    scope: ["scripts/setup-worktree.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "HOST: the T3 Code host sets T3CODE_PROJECT_ROOT when it runs the Setup Worktree action; read the Desk name first and fall back to the host name",
  },
  {
    order: 54,
    id: "host-gitignore",
    kind: "host",
    pattern: /^\.t3$/gm,
    replacement: ".desk\n.\uF8F1",
    scope: [".gitignore"],
    anchored: true,
    appliesToPaths: false,
    purpose: "HOST: ignore both the Desk dev home and a leftover T3-era one",
  },
  {
    order: 55,
    id: "host-test-exclude",
    kind: "host",
    pattern: /"\*\*\/\.t3\/\*\*"/g,
    replacement: '"**/.desk/**",\n  "**/.\uF8F1/**"',
    scope: ["vite.config.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: "HOST: keep excluding a leftover .t3 directory from test discovery",
  },
  {
    order: 55.1,
    id: "host-home-import",
    kind: "host",
    pattern: /normalized\.includes\("\/\.t3\/worktrees\/"\)/g,
    replacement:
      'normalized.includes("/.desk/worktrees/") ||\n    normalized.includes("/.\uF8F1/")',
    scope: ["apps/server/src/project/AgentSessionScanner.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "HOST: the history import leaves everything under the host T3 Code's home alone (its worktrees, scratch folders and projects), as upstream keeps its own home out",
  },
  {
    order: 55.2,
    id: "host-provider-update-lock",
    kind: "host",
    pattern: /(?<=NodeOS\.tmpdir\(\), ")t3(?=code-provider-updates"\))/g,
    replacement: "\uF8F1",
    scope: ["apps/server/src/provider/providerMaintenanceCommandCoordinator.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "HOST: Desk and the host T3 Code update the same provider installs, so both take the machine lock in the directory upstream names",
  },
  {
    order: 55.3,
    id: "host-terminal-env",
    kind: "host",
    pattern: /normalizedKey\.startsWith\("T3CODE_"\)/g,
    replacement:
      'normalizedKey.startsWith("DESK_") || normalizedKey.startsWith("\uF8F0CODE_")',
    scope: ["apps/server/src/terminal/Manager.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "HOST: terminals Desk opens drop the host T3 Code's T3CODE_* variables as well as Desk's DESK_*, as upstream drops its own",
  },
  {
    order: 56,
    id: "telemetry-off-by-default",
    kind: "binding",
    pattern: /(?<=const enabledByDefault = )!isCiEnvironment\(hostEnvironment\)(?=;)/g,
    replacement: "false",
    scope: ["apps/server/src/telemetry/AnalyticsService.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "BINDING: product analytics and agent feedback are off unless DESK_TELEMETRY_ENABLED turns them on",
  },
  {
    order: 57,
    id: "telemetry-off-by-default-import",
    kind: "binding",
    pattern: /import \{ isCiEnvironment, isDoNotTrackSet \} from/g,
    replacement: "import { isDoNotTrackSet } from",
    scope: ["apps/server/src/telemetry/AnalyticsService.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: "BINDING: drop the import telemetry-off-by-default leaves unused",
  },
  {
    order: 58,
    id: "mask-search-title-fixture",
    kind: "protect",
    pattern: /T3(?= Code vs Gemini")/g,
    replacement: "\uF8F0",
    scope: ["packages/shared/src/paletteSearch.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: 'KEEP the title "T3 Code vs Gemini" that the query "t3co" must rank',
  },
  {
    order: 59,
    id: "mask-search-comment-words",
    kind: "protect",
    pattern: /(?<=")t3(?=c(?:o(?:de)?)?")/g,
    replacement: "\uF8F1",
    scope: ["packages/shared/src/paletteSearch.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      'KEEP the words the matcher comments use as examples ("t3c" is a prefix of "t3code", a word with a digit)',
  },
  {
    order: 70,
    id: "mask-series-review-comment",
    kind: "protect",
    pattern: /(?<=nodes: \[\{ id: ")t3(?=", createdAt: )/g,
    replacement: "\uF8F1",
    scope: ["packages/source-control-github/src/server/gitHubPullRequestJson.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      'KEEP a positional fixture id: review comments "t1", "t2", "t3" in one test are a series, not the brand',
  },
  {
    order: 71,
    id: "mask-scrub-fixtures",
    kind: "protect",
    pattern: /t3/g,
    replacement: "\uF8F1",
    scope: ["apps/server/src/feedback/scrubFeedback.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "KEEP the feedback scrubber fixtures as upstream wrote them: t3 is the two-letter username the scrubber leaves alone (it skips values under three characters), and desk would be redacted",
  },
  {
    order: 72,
    id: "host-legacy-worktree-branches",
    kind: "host",
    pattern:
      /\nconst TEMP_WORKTREE_UUID_V4_TOKEN =\n[^\n]*\n(const TEMP_WORKTREE_BRANCH_PATTERN = new RegExp\(\n[^\n]*?)\|t3code\(\?:\[-\/\]\$\{TEMP_WORKTREE_HEX_TOKEN\}\|\\\\\/\$\{TEMP_WORKTREE_UUID_V4_TOKEN\}\)(?=\)\$`,\n\);)/g,
    replacement: "\n$1",
    scope: ["packages/shared/src/git.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "HOST: t3code/<id> and t3code-<hex> are temporary branches of older host T3 Code versions; Desk has none of its own, so it does not treat them as temporary and never renames them",
  },
  {
    order: 73,
    id: "host-legacy-worktree-branch-tests",
    kind: "host",
    pattern:
      /\n {2}it\("matches legacy t3code temporary worktree refs", \(\) => \{\n[\s\S]*?\n {2}\}\);\n\n {2}it\("rejects UUID-shaped refs that are not RFC 4122 v4", \(\) => \{\n[\s\S]*?\n {2}\}\);\n/g,
    replacement: "",
    scope: ["packages/shared/src/git.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "HOST: removes the two tests of the legacy t3code branches that host-legacy-worktree-branches no longer treats as temporary",
  },
  {
    order: 80,
    id: "fork-notice-agents",
    kind: "fork",
    pattern: /^# T3 Code\n/g,
    replacement:
      "# T3 Code\n\n> **Fork notice.** Desk is a fork of \uF8F0 Code. This file is upstream's agent guide with names rewritten by the fork transform, so statements about users, maintainers, official channels and the release process describe upstream. Read [FORK.md](FORK.md) first. Naming, neutralized endpoints and other fork-wide rewrites belong in scripts/fork-transform/rules.ts, not in hand edits.\n",
    scope: ["AGENTS.md"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: the agent guide says right under its title that it is upstream's, rewritten by this transform",
  },
  {
    order: 80.1,
    id: "fork-agents-trademark",
    kind: "fork",
    pattern:
      /\(our MIT license covers source code only, not T3 Code's trademarks or branding; see \[TRADEMARK\.md\]\(TRADEMARK\.md\)\)/g,
    replacement:
      "(the MIT license covers source code only, not the upstream project's trademarks or branding; see [TRADEMARK.md](TRADEMARK.md))",
    scope: ["AGENTS.md"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: renamed, the sentence claimed Desk trademarks and the MIT license as the fork's own; the fork's TRADEMARK.md claims no marks",
  },
  {
    order: 80.2,
    id: "fork-notice-docs",
    kind: "fork",
    pattern: /^(---\n[\s\S]*?\n---\n\n)?(# [^\n]*\n)|(?<=\nexport const TRIAGE_PLAYBOOK = `# [^\n]*\n)/g,
    replacement:
      "$1$2\n> **Fork notice.** Desk is a fork with no releases, hosted relay, hosted web app or store apps, so steps that depend on them describe upstream's product. To run Desk, see the [install guide](https://github.com/upware-ops/desk/blob/main/docs/user/install.md).\n",
    scope: [
      "docs/README.md",
      "docs/user/remote-access.md",
      "docs/user/t3-connect-troubleshooting.md",
      "docs/user/background-service.md",
      "docs/user/updating.md",
      "docs/user/welcome-page.md",
      "docs/user/prompt-links.md",
      "docs/user/mobile-notifications.md",
      "docs/user/guest-links.md",
      "docs/user/managed-policy.md",
      "docs/user/triage.md",
      "docs/user/outside-agents.md",
      "docs/user/project-settings.md",
      "docs/operations/02_connect-setup.md",
      "docs/operations/03_release.md",
      "docs/operations/05_relay-observability.md",
      ".agents/skills/contribution-triage/SKILL.md",
      ".github/triage/PLAYBOOK.md",
      "apps/server/src/triage/triagePrompt.ts",
    ],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: docs on releases, hosted services and store apps the fork lacks say so under their title, as fork-notice-agents does for AGENTS.md; the triage playbook's notice is repeated in the prompt that must stay byte-identical to it",
  },
  {
    order: 81,
    id: "fork-analytics-default-doc",
    kind: "fork",
    pattern:
      /- Dev-runner servers and servers on CI runners disable telemetry \(and relay tracing\) by default so\n  they do not inflate install counts\. /g,
    replacement:
      "- Product analytics is off by default on every server. Dev-runner servers and servers on CI\n  runners also disable relay tracing by default; elsewhere it exports nothing without a relay\n  URL, a dataset and a token, and none is built in. ",
    scope: ["docs/internals/08_product-analytics.md"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: the analytics doc must describe the fork's default (telemetry-off-by-default) instead of upstream's opt-out",
  },
  {
    order: 82,
    id: "fork-knip-tool-entry",
    kind: "fork",
    pattern: /^(\s+)"setup-worktree\.ts",$/gm,
    replacement: '$1"fork-transform/cli.ts",\n$1"setup-worktree.ts",',
    scope: ["knip.jsonc"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: knip must see scripts/fork-transform/cli.ts, which nothing in the repository imports or runs by path",
  },
  {
    order: 83,
    id: "fork-glyph-mark",
    kind: "fork",
    pattern: new RegExp(T3_GLYPH_PATH.replaceAll(".", "\\."), "g"),
    replacement: DESK_GLYPH_PATH,
    scope: ["apps/marketing/src/layouts/Layout.astro", "scripts/mobile-showcase-environment.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: the inline T3 glyph of the marketing nav mark and the showcase project's favicon becomes the Desk mark; the viewBox stays",
  },
  {
    order: 84,
    id: "fork-lockup-sidebar",
    kind: "fork",
    pattern:
      /\{\/\* oxlint-disable-next-line t3code\/no-untranslated-copy -- product wordmark \*\/\}\n[ \t]*\{"Code"\}/g,
    replacement: '{"Desk"}',
    scope: ["apps/web/src/components/sidebar/SidebarChrome.tsx"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: the word after the sidebar mark is Desk, not Code; Desk is a proper noun of no-untranslated-copy, so the suppression goes too",
  },
  {
    order: 85,
    id: "fork-lockup-standalone",
    kind: "fork",
    pattern:
      /\{\/\* oxlint-disable-next-line t3code\/no-untranslated-copy -- product wordmark \*\/\}\n[ \t]*(<span className="text-lg font-medium tracking-tight">)Code(?=<\/span>)/g,
    replacement: "$1Desk",
    scope: ["apps/web/src/components/ui/standalone-page.tsx"],
    anchored: true,
    appliesToPaths: false,
    purpose: "FORK: the word after the standalone-page mark, as fork-lockup-sidebar",
  },
  {
    order: 86,
    id: "fork-lockup-mobile",
    kind: "fork",
    pattern: /(?<=const WORDMARK_SUFFIX = ")Code(?=";)/g,
    replacement: "Desk",
    scope: ["apps/mobile/src/components/CompactBrandTitle.tsx"],
    anchored: true,
    appliesToPaths: false,
    purpose: "FORK: the word after the mark in the mobile header title",
  },
  {
    order: 87,
    id: "fork-lockup-marketing",
    kind: "fork",
    pattern: /(?<=<span class="nav-brand-name">)Code(?=<\/span>)/g,
    replacement: "Desk",
    scope: ["apps/marketing/src/layouts/Layout.astro"],
    anchored: true,
    appliesToPaths: false,
    purpose: "FORK: the word after the marketing nav mark",
  },
  {
    order: 88,
    id: "fork-banner-sh-top",
    kind: "fork",
    pattern: /'██████████ ████████ '( >&2\n {2}printf ' {2}%s\\n' ')    ███       ▄██▀       /g,
    replacement: "'▄██████████████████▄'$1████████████████████     ",
    scope: ["scripts/install.sh"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: installer banner rows 1-2, the T3 letters become the desk mark's top; the label after them is left to the brand rules",
  },
  {
    order: 89,
    id: "fork-banner-sh-legs",
    kind: "fork",
    pattern:
      /'    ███       ████▄ '( "\$reset" "\$muted" "\$reset\$bold" >&2\n {2}printf ' {2}%s\\n' )'    ███    ▄     ███'( >&2\n {2}printf ' {2}%s\\n' )'    ███    ███████▀ '/g,
    replacement: "'  ███          ███  '$1'  ███          ███  '$2'  ███          ███  '",
    scope: ["scripts/install.sh"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: installer banner rows 3-5, the desk mark's legs, 20 columns like the rows above",
  },
  {
    order: 90,
    id: "fork-banner-ps1",
    kind: "fork",
    pattern:
      /"########## ######## ",\n {4}" {4}### {7}_##\^ {2}",\n {4}" {4}### {7}####_ ",\n {4}" {4}### {4}_ {5}###",\n {4}" {4}### {4}#######\^ "/g,
    replacement:
      '"_##################_",\n    "####################",\n    "  ###          ###  ",\n    "  ###          ###  ",\n    "  ###          ###  "',
    scope: ["scripts/install.ps1"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: the same banner in the PowerShell installer (# full block, ^ upper half, _ lower half)",
  },
  {
    order: 91,
    id: "fork-security-contact",
    kind: "fork",
    pattern:
      /Report vulnerabilities to \[security@t3\.codes\]\(mailto:security@t3\.codes\)\. The\n\[security policy\]\(\.github\/SECURITY\.md\) covers disclosure and safe harbor\./g,
    replacement:
      "Report vulnerabilities as described in the\n[security policy](.github/SECURITY.md).",
    scope: ["SECURITY.md"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: the fork has no security mailbox and offers no safe harbor; its .github/SECURITY.md says how to report. Runs before host-t3.codes",
  },
  {
    order: 92,
    id: "fork-security-txt-contact",
    kind: "fork",
    pattern: /"Contact: mailto:security@t3\.codes",/g,
    replacement: '"Contact: https://github.com/upware-ops/desk/security",',
    scope: ["apps/marketing/src/pages/.well-known/security.txt.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: RFC 9116 needs a Contact that reaches someone; desk.invalid does not. Runs before host-t3.codes",
  },
  {
    order: 93,
    id: "fork-mobile-readme-store",
    kind: "fork",
    pattern:
      /To install the released app from the App Store or Google Play, see \[Mobile app\]\(\.\.\/\.\.\/docs\/user\/install\.md#mobile-app\)\. (?=This guide covers building it from source\.)/g,
    replacement: "Desk has no released mobile app. ",
    scope: ["apps/mobile/README.md"],
    anchored: true,
    appliesToPaths: false,
    purpose: "FORK: the fork has no store listings (docs/user/install.md#mobile-app says the same)",
  },
  {
    order: 94,
    id: "fork-release-runbook-repo",
    kind: "fork",
    pattern: /`gh release delete-asset update-feed nightly\.json`/g,
    replacement: "`gh release delete-asset update-feed nightly.json -R upware-ops/desk`",
    scope: ["docs/operations/03_release.md"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: in a clone of the fork gh may resolve to upstream, so the runbook's gh commands name the repository, as its other gh commands do",
  },
  {
    order: 95,
    id: "fork-no-forge-mirror",
    kind: "fork",
    pattern: /(?<=^## Forge mirror \(optional\)\n\n)[\s\S]*?(?=\n\n## )/gm,
    replacement: "Desk has no forge mirror.",
    scope: ["docs/operations/00_development.md"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: the forge mirror is upstream's own; the heading stays because AGENTS.md links its anchor",
  },
  {
    order: 96,
    id: "fork-aur-maintainer",
    kind: "fork",
    pattern: /^# Maintainer: [^\n]*\n\n/g,
    replacement: "",
    scope: ["packaging/aur/t3code-bin/PKGBUILD", "packaging/aur/t3code-nightly-bin/PKGBUILD"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: upstream's AUR maintainer does not maintain Desk's packages, and the fork publishes none",
  },
  {
    order: 97,
    id: "fork-env-example-header",
    kind: "fork",
    pattern:
      /^# `cp \.env\.example \.env` enables T3 Connect against the production deployment\.\n# These are the same public identifiers baked into official release builds, not\n# secrets\. Remove or comment them out to build with cloud features disabled\.\n/gm,
    replacement:
      "# The Clerk keys and relay URL below are empty, so cloud features stay off until\n# you supply your own. They are public identifiers, not secrets.\n",
    scope: [".env.example"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: the neutral-env rules empty the values, so copying the file enables nothing until the builder fills them in",
  },
  {
    order: 98,
    id: "fork-project-readme-link",
    kind: "fork",
    pattern: /(?<="Created in \[T3 Code\]\()https:\/\/t3\.codes(?=\)\.",)/g,
    replacement: "https://github.com/upware-ops/desk",
    scope: ["apps/server/src/project/ManagedProjectFolders.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: the README Desk writes into each new named project lands in the user's repository, so it links to the fork's repository instead of a reserved name. Runs before host-t3.codes",
  },
  {
    order: 98.1,
    id: "fork-upstream-licence-notice",
    kind: "fork",
    pattern: /^( {2}"customNotices": \[\n)/gm,
    replacement:
      '$1    {\n      "bundles": ["desktop", "mobile", "web"],\n      "license": "MIT",\n      "name": "\uF8F0 Code",\n      "noticeFile": "LICENSE"\n    },\n',
    scope: ["third-party-licenses.config.json"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: every client's open-source licences page carries upstream's MIT notice (LICENSE, Copyright T3 Tools Inc.), which the packaged apps otherwise do not ship",
  },
  {
    order: 98.2,
    id: "fork-desktop-copyright",
    kind: "fork",
    pattern: /^( {4}productName: resolveDesktopProductName\(version\),\n)/gm,
    replacement: '$1    copyright: "Copyright © 2026 UpWare and \uF8F0 Tools Inc.",\n',
    scope: ["scripts/build-desktop-artifact.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: electron-builder derives the apps' copyright line from the author, which publisher-display makes UpWare; upstream's MIT copyright holder is named too",
  },
  {
    order: 98.3,
    id: "fork-marketing-copyright",
    kind: "fork",
    pattern: /(?<=\{new Date\(\)\.getFullYear\(\)\} )T3 Tools Inc\.?(?= · \{t\.mitLicensed\}|<\/p>)/g,
    replacement: "UpWare and \uF8F0 Tools Inc.",
    scope: ["apps/marketing/src/layouts/Layout.astro", "apps/marketing/src/pages/95.astro"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "FORK: the site's copyright lines name upstream's MIT copyright holder beside UpWare. Runs before publisher-display-inc",
  },
  {
    order: 99,
    id: "neutral-eas-project-fixtures",
    kind: "binding",
    pattern: /d763fcb8-d37c-41ea-a773-b54a0ab4a454/g,
    replacement: "00000000-0000-4000-8000-000000000000",
    scope: ["**/*.test.*", "evals/**", ".github/scripts/**"],
    anchored: false,
    appliesToPaths: false,
    purpose:
      "BINDING: tests and CI scripts use the upstream Expo project id as a well-formed fixture; they get a nil-like UUID, shipped config gets an empty id (neutral-eas-project)",
  },
  {
    order: 100,
    id: "neutral-env-clerk-key",
    kind: "binding",
    pattern: /^(T3CODE_CLERK_PUBLISHABLE_KEY=).*$/gm,
    replacement: "$1",
    scope: [".env.example"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "BINDING: blank upstream Clerk publishable key (base64 of clerk.t3.codes) so source builds have cloud features off",
  },
  {
    order: 101,
    id: "neutral-env-clerk-cli",
    kind: "binding",
    pattern: /^(T3CODE_CLERK_CLI_OAUTH_CLIENT_ID=).*$/gm,
    replacement: "$1",
    scope: [".env.example"],
    anchored: true,
    appliesToPaths: false,
    purpose: "BINDING: blank upstream Clerk CLI OAuth client id",
  },
  {
    order: 102,
    id: "neutral-env-relay-url",
    kind: "binding",
    pattern: /^(T3CODE_RELAY_URL=).*$/gm,
    replacement: "$1",
    scope: [".env.example"],
    anchored: true,
    appliesToPaths: false,
    purpose: "BINDING: blank upstream relay URL",
  },
  {
    order: 103,
    id: "neutral-posthog-key",
    kind: "binding",
    pattern: /phc_XOWci4oZP4VvLiEyrFqkFjP4CZn55mjYYBMREK5Wd6m/g,
    replacement: "",
    scope: ["apps/server/src/telemetry/AnalyticsService.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: "BINDING: remove the upstream PostHog project key default",
  },
  {
    order: 104,
    id: "neutral-eas-project",
    kind: "binding",
    pattern: /d763fcb8-d37c-41ea-a773-b54a0ab4a454/g,
    replacement: "",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "BINDING: detach from the upstream Expo project (OTA update URL, EAS build target, preview comment); the id becomes empty",
  },
  {
    order: 104.1,
    id: "neutral-eas-updates-off",
    kind: "binding",
    pattern:
      /(?<=^ {2}updates: \{\n {4}enabled: )repoEnv\.T3CODE_MOBILE_UPDATES_ENABLED !== "0"(?=,\n {4}url: "https:\/\/u\.expo\.dev\/",)/gm,
    replacement: "false",
    scope: ["apps/mobile/app.config.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "BINDING: with no Expo project id the update URL names no project, so over-the-air updates are off; matches only the URL neutral-eas-project emptied, so remove it when the fork configures its own project",
  },
  {
    order: 105,
    id: "neutral-apple-team",
    kind: "binding",
    pattern: /ARK85ZXQ4Z/g,
    replacement: "",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "BINDING: remove the upstream Apple team id from app config, AASA file and tests; the id becomes empty",
  },
  {
    order: 105.1,
    id: "neutral-app-store-link",
    kind: "binding",
    pattern: /https:\/\/apps\.apple\.com\/[a-z]{2}\/app\/[a-z0-9-]+\/id6787819824/g,
    replacement: "https://desk.invalid/mobile/ios",
    scope: "*",
    anchored: true,
    appliesToPaths: false,
    purpose:
      "BINDING: the App Store listing is upstream's and the fork has no mobile app; store links and QR codes go to a reserved name",
  },
  {
    order: 105.2,
    id: "neutral-play-store-link",
    kind: "binding",
    pattern:
      /https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.t3tools\.t3code(?![\w-]|\.\w)/g,
    replacement: "https://desk.invalid/mobile/android",
    scope: "*",
    anchored: true,
    appliesToPaths: false,
    purpose:
      "BINDING: renamed, the Google Play link would name com.upware.desk, a listing the fork has not published; store links and QR codes go to a reserved name",
  },
  {
    order: 106,
    id: "neutral-app-store-id",
    kind: "binding",
    pattern: /6787819824/g,
    replacement: "",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "BINDING: remove the upstream App Store Connect app id (store URLs, eas.json); the id becomes empty",
  },
  {
    order: 107,
    id: "neutral-assetlinks-certs",
    kind: "binding",
    pattern: /(?:[0-9A-F]{2}:){31}[0-9A-F]{2}/g,
    replacement: "",
    scope: ["apps/web/public/.well-known/assetlinks.json"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "BINDING: remove upstream Android signing-certificate fingerprints; each becomes empty",
  },
  {
    order: 108,
    id: "neutral-eas-owner",
    kind: "binding",
    pattern: /(?<=^  owner: ")pingdotgg(?=",$)/gm,
    replacement: "",
    scope: ["apps/mobile/app.config.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: "BINDING: the upstream Expo account that owns the EAS project; the id becomes empty",
  },
  {
    order: 109,
    id: "neutral-eas-account-links",
    kind: "binding",
    pattern: /(?<=expo\.dev\/accounts\/)pingdotgg(?=\/)/g,
    replacement: "",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "BINDING: EAS build links name the upstream Expo account; the account becomes empty, as in apps/mobile/app.config.ts",
  },
  {
    order: 110,
    id: "host-T3.CODES",
    kind: "binding",
    pattern: /T3\.CODES/g,
    replacement: "DESK.INVALID",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "BINDING: upstream domain, upper case (case-insensitivity fixtures)",
  },
  {
    order: 111,
    id: "host-t3.codes",
    kind: "binding",
    pattern: /t3(\\?)\.codes(?![A-Za-z0-9])/gi,
    replacement: "desk$1.invalid",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "BINDING: t3.codes and every subdomain, plain or regex-escaped, in any case, become the reserved name desk.invalid until the owner supplies real hosts",
  },
  {
    order: 112,
    id: "neutral-discord-invite",
    kind: "binding",
    pattern: /discord\.gg\/jn4EGJjrvv/g,
    replacement: "discord.desk.invalid",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "BINDING: upstream's Discord invite (marketing footer, JSON-LD profiles) becomes a reserved name",
  },
  {
    order: 113,
    id: "host-t3tools.com",
    kind: "binding",
    pattern: /t3tools(\\?)\.com(?![A-Za-z0-9.])/g,
    replacement: "upware$1.desk$1.invalid",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "BINDING: upstream company domain (podspec homepage and author email) -> upware.desk.invalid",
  },
  {
    order: 114,
    id: "host-t3.sh",
    kind: "binding",
    pattern: /(?<=\.|:\/\/|@)t3\.sh(?![A-Za-z0-9])/gi,
    replacement: "desk.invalid",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "BINDING: showcase hostnames *.t3.sh and the apex t3.sh in a URL or address, in any case",
  },
  {
    order: 115,
    id: "host-t3coderelay",
    kind: "binding",
    pattern: /t3coderelay(\\?)\.com/g,
    replacement: "deskrelay$1.desk$1.invalid",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "BINDING: upstream tunnel zone used in fixtures -> deskrelay.desk.invalid",
  },
  {
    order: 116,
    id: "neutral-twitter-handle",
    kind: "binding",
    pattern: /(?<=name="twitter:(?:site|creator)" content=")@t3dotgg(?=")/g,
    replacement: "",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "BINDING: the marketing pages' X account is upstream's; the handle becomes empty",
  },
  {
    order: 117,
    id: "neutral-github-app",
    kind: "binding",
    pattern: /https:\/\/github\.com\/apps\/t3-code-for-github(?![A-Za-z0-9-])/g,
    replacement: "https://desk.invalid/github-app",
    scope: "*",
    anchored: true,
    appliesToPaths: false,
    purpose:
      "BINDING: a renamed app slug would name a GitHub App the fork does not own; the install link goes nowhere until the fork registers one",
  },
  {
    order: 118,
    id: "neutral-noreply-identity",
    kind: "binding",
    pattern: /(?<=t3code(?:-ci)?@)users\.noreply\.github\.com/g,
    replacement: "desk.invalid",
    scope: "*",
    anchored: true,
    appliesToPaths: false,
    purpose:
      "BINDING: desk@users.noreply.github.com would belong to the GitHub user desk; checkpoint and AUR commits use desk@desk.invalid",
  },
  {
    order: 119,
    id: "host-t3code.dev",
    kind: "binding",
    pattern: /(?<![A-Za-z0-9.-])t3code(\\?)\.dev(?![A-Za-z0-9-])/gi,
    replacement: "desk$1.invalid",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "BINDING: a bare t3code.dev host would become the real domain desk.dev; reverse-DNS ids such as com.t3tools.t3code.dev are not hosts and keep their rule",
  },
  {
    order: 120,
    id: "repo-owner-PingDotGG",
    kind: "rename",
    pattern: /PingDotGG(\/|%2F)(?=[Tt]3[Cc]ode)/g,
    replacement: "UpWare-Ops$1",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "REPO: case-variant fixtures; lower(new) must equal the lower-case replacement",
  },
  {
    order: 121,
    id: "repo-owner-Pingdotgg",
    kind: "rename",
    pattern: /Pingdotgg(\/|%2F)(?=[Tt]3[Cc]ode)/g,
    replacement: "UpWare-ops$1",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "REPO: case-variant fixtures",
  },
  {
    order: 122,
    id: "repo-owner-pingdotgg",
    kind: "rename",
    pattern: /pingdotgg(?!(?:\\?\/|%2F)\uF8F1)/g,
    replacement: "upware-ops",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose:
      "REPO: every upstream owner token becomes upware-ops (slugs, split owner/repo fixtures, the GitHub organisation link) unless it sits right before a masked repository name (CI guards, the CI gate, provenance links)",
  },
  {
    order: 124,
    id: "aur-package-links",
    kind: "binding",
    pattern: /(?<=https:\/\/)aur\.archlinux\.org(?=\/packages\/t3code)/g,
    replacement: "aur.desk.invalid",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "BINDING: links to the renamed AUR packages would name packages the fork does not own",
  },
  {
    order: 130,
    id: "project-config-dir",
    kind: "collision",
    pattern: /(?<=^|["'`/\s])\.t3code(?=["'`/\s]|$)/gm,
    replacement: ".desk-project",
    scope: "*",
    anchored: true,
    appliesToPaths: true,
    purpose:
      "COLLISION: the .t3code/ directory (committed project config) must not collapse onto .t3/ (ignored state home); only the directory name, never ?.t3code property access or the t3code label in a host or bundle id",
  },
  {
    order: 131,
    id: "pre-refresh-ref",
    kind: "collision",
    pattern: /refs\/t3code\//g,
    replacement: "refs/desk-keep/",
    scope: "*",
    anchored: true,
    appliesToPaths: false,
    purpose:
      "COLLISION: refs/t3code/pre-refresh must stay outside the refs/t3/* checkpoint exclusion",
  },
  {
    order: 132,
    id: "launcher-release-base-url",
    kind: "collision",
    pattern: /(?<![A-Za-z0-9])T3_RELEASE_BASE_URL/g,
    replacement: "DESK_LAUNCH_RELEASE_BASE_URL",
    scope: "*",
    anchored: true,
    appliesToPaths: false,
    purpose:
      "COLLISION: shell-local in the SSH launcher must not shadow the user-facing T3CODE_RELEASE_BASE_URL after both prefixes map to DESK_",
  },
  {
    order: 133,
    id: "linux-executable-build",
    kind: "collision",
    pattern: /(executableName: ")t3code(")/g,
    replacement: "$1desk-app$2",
    scope: ["scripts/build-desktop-artifact.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      'COLLISION: Linux GUI executable must differ from the CLI binary (both would be "desk" on PATH)',
  },
  {
    order: 134,
    id: "linux-executable-metainfo",
    kind: "collision",
    pattern: /(desktop-id">|type="stock">|<binary>)t3code/g,
    replacement: "$1desk-app",
    scope: ["apps/desktop/resources/linux/**"],
    anchored: true,
    appliesToPaths: false,
    purpose: "COLLISION: AppStream launchable, icon and binary follow the GUI executable name",
  },
  {
    order: 135,
    id: "linux-executable-ci",
    kind: "collision",
    pattern: /squashfs-root\/t3code/g,
    replacement: "squashfs-root/desk-app",
    scope: [".github/workflows/release-desktop.yml"],
    anchored: true,
    appliesToPaths: false,
    purpose: "COLLISION: AppImage root executable follows the GUI executable name",
  },
  {
    order: 136,
    id: "linux-executable-aur",
    kind: "collision",
    pattern: /(?<=\/usr\/bin\/|ln -s |\/apps\/|applications\/|Exec=|TryExec=|Icon=)t3code/g,
    replacement: "desk-app",
    scope: ["packaging/aur/**"],
    anchored: true,
    appliesToPaths: false,
    purpose: "COLLISION: AUR launcher, icon and desktop-entry names follow the GUI executable name",
  },
  {
    order: 137,
    id: "mcp-tool-name-before-prefix",
    kind: "collision",
    pattern: /^( {2}const prefixed = )/gm,
    replacement: "  if (Object.hasOwn(T3_MCP_TOOLS, label)) return label;\n$1",
    scope: ["packages/shared/src/t3McpToolPresentation.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "COLLISION: the server prefix t3[-_ ]?code becomes desk and then also matches the tool names t3_* -> desk_*, so a bare desk_queue would lose its first word; a known tool name is taken as it is",
  },
  {
    order: 138,
    id: "mcp-acp-title-known-tool",
    kind: "collision",
    pattern:
      /const match =\n(\s+)T3_MCP_TITLE_CALL\.exec\(name\) \?\?\n\s+T3_MCP_TITLE_SUFFIX_CALL\.exec\(name\) \?\?\n\s+T3_MCP_BARE_TITLE_CALL\.exec\(name\);\n\s+const candidateTool = match\?\.groups\?\.tool;/g,
    replacement:
      "const candidateTool = [T3_MCP_TITLE_CALL, T3_MCP_TITLE_SUFFIX_CALL, T3_MCP_BARE_TITLE_CALL]\n$1.map((pattern) => pattern.exec(name)?.groups?.tool)\n$1.find((tool) => tool !== undefined && T3_MCP_TOOL_NAMES.has(tool));",
    scope: ["packages/provider-acp/src/server/runtimeModel.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "COLLISION: as mcp-tool-name-before-prefix for ACP titles: the renamed server-prefix pattern also matches bare desk_* titles (glm, Kimi, Antigravity) and hid the bare-name pattern, so the first pattern naming a known tool wins",
  },
  {
    order: 139,
    id: "opencode-thread-server-prefix",
    kind: "collision",
    pattern: /t3-code-(?=thread_|web_|\*"|\$\{|[0-9a-f]{16}"|<thread>|\[A-Za-z0-9_-\]|\/i)/g,
    replacement: "desk-mcp-",
    scope: [
      "packages/provider-opencode/src/server/v2/adapter.ts",
      "packages/shared/src/t3McpToolPresentation.ts",
      "apps/server/src/feedback/FeedbackReport.ts",
      "apps/server/src/orchestration-v2/Adapters/OpenCode2AdapterV2.test.ts",
      "apps/server/src/orchestration-v2/OpenCode2OrchestratorV2.integration.test.ts",
      "apps/server/src/orchestration-v2/ProjectionStore.test.ts",
      "apps/server/src/orchestration-v2/testkit/fixtures/opencode2_fork/opencode_transcript.ndjson",
      "apps/server/src/feedback/FeedbackService.test.ts",
      "packages/shared/src/htmlRender.test.ts",
      "packages/shared/src/t3McpToolPresentation.test.ts",
    ],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "COLLISION: renamed, OpenCode's per-thread MCP servers would be desk-<thread>, and each session's deny rule and both name parsers would take any desk-* tool of the user's for Desk's; desk-mcp- is not a bare word. The tests and replay fixture follow",
  },
  {
    order: 140,
    id: "mcp-regex-fragment-a",
    kind: "rename",
    pattern: /t3\[-_ \]\?code/g,
    replacement: "desk",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "REGEX SOURCE: character-class spelling of the MCP server name inside regex literals",
  },
  {
    order: 141,
    id: "mcp-regex-fragment-b",
    kind: "rename",
    pattern: /t3\[-_\]\??code/g,
    replacement: "desk",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "REGEX SOURCE: t3[-_]?code and t3[-_]code (as in t3[-_]code[-_]direct)",
  },
  {
    order: 142,
    id: "mcp-regex-fragment-c",
    kind: "rename",
    pattern: /t3_\?code/g,
    replacement: "desk",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "REGEX SOURCE: editor_t3_?code_",
  },
  {
    order: 143,
    id: "pi-alias-prefix",
    kind: "collision",
    pattern: /const ALIAS_PREFIX = "mcp__t3_code__";/g,
    replacement: 'const ALIAS_PREFIX = "mcp__desk__alias__";',
    scope: ["packages/provider-pi/src/server/mcpExtensionSource.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "COLLISION: Pi alias prefix mcp__t3_code__ would equal the public prefix mcp__t3-code__ after the rename and turn every tool into an alias of itself",
  },
  {
    order: 144,
    id: "pi-alias-registration",
    kind: "collision",
    pattern:
      /const prefixes = supportsExposure \? \["mcp__t3-code__", ALIAS_PREFIX\] : \["mcp__t3-code__"\];/g,
    replacement: 'const prefixes = ["mcp__desk__"];',
    scope: ["packages/provider-pi/src/server/mcpExtensionSource.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "COLLISION: register the public prefix only; Pi derives the same name for a server called desk, so no alias is needed",
  },
  {
    order: 145,
    id: "pi-alias-test-modern",
    kind: "collision",
    pattern:
      /\n {4}const aliases = \[\n(?: {6}"mcp__t3_code__[a-z_]+",\n){4} {4}\];|(?<=\.\.\.publicDirect,\n) {6}"mcp__t3_code__preview_snapshot",\n|\n {4}assert\.deepEqual\(\n {6}bridge\.tools\n {8}\.filter\(\(tool\) => tool\.name\.startsWith\("mcp__t3_code__"\)\)\n {8}\.map\(\(tool\) => \[tool\.name, tool\.exposure\]\),\n {6}aliases\.map\(\(name\) => \[name, "model-only"\]\),\n {4}\);/g,
    replacement: "",
    scope: ["packages/provider-pi/src/server/mcpExtensionSource.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "COLLISION: the modern-Pi exposure test keeps its direct and deferred split, active set, declarations and native-server checks and loses its expectations on the alias tools pi-alias-registration no longer registers",
  },
  {
    order: 145.1,
    id: "pi-alias-test-modern-count",
    kind: "collision",
    pattern: /(?<=assert\.equal\(bridge\.tools\.length, )8(?=\);)/g,
    replacement: "4",
    scope: ["packages/provider-pi/src/server/mcpExtensionSource.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "COLLISION: without the four alias tools the modern-Pi bridge registers its four public tools only",
  },
  {
    order: 146,
    id: "pi-alias-test-canonical",
    kind: "collision",
    pattern:
      /\n  it\("keeps Pi's canonical MCP tool names callable by the model without declaring them twice", async \(\) => \{\n[\s\S]*?\n  \}\);\n/g,
    replacement: "",
    scope: ["packages/provider-pi/src/server/mcpExtensionSource.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "COLLISION: removes a test of the alias names; for a server called desk the public names are Pi's canonical names",
  },
  {
    order: 147,
    id: "pi-alias-test-schema",
    kind: "collision",
    pattern:
      /\n  it\("records each T3 schema once on Pi, which keeps hidden alias declarations in the transcript", async \(\) => \{\n[\s\S]*?\n  \}\);\n/g,
    replacement: "",
    scope: ["packages/provider-pi/src/server/mcpExtensionSource.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: "COLLISION: removes a test of the hidden alias declarations, which no longer exist",
  },
  {
    order: 148,
    id: "pi-alias-test-exposure",
    kind: "collision",
    pattern:
      /\n      assert\.deepEqual\(\n        bridge\.tools\n          \.filter\(\(tool\) => tool\.name\.startsWith\("mcp__t3_code__"\)\)\n          \.map\(\(tool\) => tool\.exposure\),\n        mode === "legacy Pi" \? \[\] : \["model-only", "model-only", "model-only", "model-only"\],\n      \);/g,
    replacement: "",
    scope: ["packages/provider-pi/src/server/mcpExtensionSource.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "COLLISION: drops the assertion that the alias tools are model-only; the public-tool assertions above it stay",
  },
  {
    order: 150,
    id: "settings-description-length",
    kind: "handEdit",
    pattern:
      /a guest who watches it live in a browser(?= and sends messages you(?:\r?\n[ \t]*| )approve\. Needs )/g,
    replacement: "a guest who watches live in a browser",
    scope: [
      "apps/web/src/components/settings/LabsSettingsPanel.tsx",
      "apps/web/src/i18n/translations/en.json",
    ],
    anchored: true,
    appliesToPaths: false,
    purpose:
      'LENGTH: the guest-links SettingsRow description is reported to sit exactly at the 200-character lint limit; "Desk Connect" adds 2 characters and would trip max-settings-description-length. The same edit is applied to the JSX source and to the English catalog entry so the catalog still equals what gt extracts. The sibling string "... Sign in to T3 Connect to use guest links." is not touched.',
  },
  {
    order: 151,
    id: "opencode-name-length-bound",
    kind: "handEdit",
    pattern: /(?<=\^desk-mcp-\[A-Za-z0-9_-\]\{1,)56(?=\})/g,
    replacement: "55",
    scope: ["apps/server/src/orchestration-v2/Adapters/OpenCode2AdapterV2.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "LENGTH: the per-thread MCP server name keeps a 64-character limit; opencode-thread-server-prefix grows the prefix from 8 to 9 characters, so the suffix bound in the test shrinks from 56 to 55",
  },
  {
    order: 152,
    id: "install-dir-fixture-space",
    kind: "handEdit",
    pattern: /(?<=\/opt\/)T3 Code(?=\/)/g,
    replacement: "Desk App",
    scope: ["apps/desktop/src/**/*.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "SHAPE: the desktop tests install the app under a directory with a space, which the launcher must quote; Desk alone has no space",
  },
  {
    order: 153,
    id: "sv-genitive",
    kind: "handEdit",
    pattern: /T3:s(?= systemavtryck")/g,
    replacement: "Desks",
    scope: ["apps/web/src/i18n/translations/sv.json"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "GRAMMAR: Swedish puts a colon before the genitive s after abbreviations only; after Desk it is Desks, as in the catalogs' other entries",
  },
  {
    order: 154,
    id: "ko-subject-particle",
    kind: "handEdit",
    pattern: /(?<=`t3`)이(?= 없거나)/g,
    replacement: "가",
    scope: ["apps/desktop/src/i18n/translations/ko.json"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "GRAMMAR: 데스크 ends in a vowel, so the subject particle after `desk` is 가, not the 이 upstream wrote after `t3`",
  },
  {
    order: 160,
    id: "npm-exec",
    kind: "binding",
    pattern:
      /(?<=(?:^|[^A-Za-z0-9_-])(?:npx(?: -y| --yes)?|pnpm dlx|bunx|yarn dlx|npm view(?: --\S+)*|npm dist-tag (?:add|rm)) )t3(?![A-Za-z0-9_-])/gm,
    replacement: "@upware/desk",
    scope: "*",
    anchored: true,
    appliesToPaths: false,
    purpose:
      "NPM: the package npx runs, npm view reads and npm dist-tag moves is @upware/desk (the npm name desk belongs to someone else); the command it installs stays desk",
  },
  {
    order: 161,
    id: "npm-install",
    kind: "binding",
    pattern:
      /(?<=npm (?:install|i|add|uninstall|un|remove|rm|update|up) (?:-g|--global)(?: --prefix [^\n"`]*?)? )t3(?![A-Za-z0-9_-])/g,
    replacement: "@upware/desk",
    scope: "*",
    anchored: true,
    appliesToPaths: false,
    purpose: "NPM: global installs, removals and updates name @upware/desk",
  },
  {
    order: 162,
    id: "npm-registry-url",
    kind: "binding",
    pattern: /(?<=registry\.npmjs\.org\/)t3(?![A-Za-z0-9_.-])/g,
    replacement: "@upware%2fdesk",
    scope: "*",
    anchored: true,
    appliesToPaths: false,
    purpose: "NPM: registry lookups use the escaped scoped name",
  },
  {
    order: 163,
    id: "npm-package-page",
    kind: "binding",
    pattern: /(?<=npmjs\.com\/package\/)t3(?![A-Za-z0-9_.-])/g,
    replacement: "@upware/desk",
    scope: "*",
    anchored: true,
    appliesToPaths: false,
    purpose: "NPM: package page links",
  },
  {
    order: 164,
    id: "npm-install-path",
    kind: "binding",
    pattern: /(?<=node_modules(\\?)\/)t3(?=\\?\/|["'`]|$)/gm,
    replacement: "@upware$1/desk",
    scope: "*",
    anchored: true,
    appliesToPaths: false,
    purpose:
      "NPM: npm installs the launcher at node_modules/@upware/desk (global prefix and npx cache), one directory deeper than node_modules/t3",
  },
  {
    order: 165,
    id: "npm-manifest-name",
    kind: "binding",
    pattern: /(?<=(?:name: |"name":|name === |name !== )")t3(?=")/g,
    replacement: "@upware/desk",
    scope: [
      "apps/server/src/cli/invocation.ts",
      "apps/server/src/cli/invocation.test.ts",
      "apps/server/src/cli/install.test.ts",
      "apps/server/src/environment/ServerEnvironment.test.ts",
    ],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "NPM: the installed launcher's package.json name, which the CLI checks to recognise an npm install",
  },
  {
    order: 166,
    id: "npm-view-spec",
    kind: "binding",
    pattern: /(?<=`)t3(?=@\$\{(?:fixture\.)?spec\}`)/g,
    replacement: "@upware/desk",
    scope: ["apps/server/src/cloud/npmRelease.ts", "apps/server/src/cloud/npmRelease.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: "NPM: npm view looks the release up by package name",
  },
  {
    order: 167,
    id: "npm-suggested-spec",
    kind: "binding",
    pattern: /(?<=channel === undefined \? )"t3" : `t3@/g,
    replacement: '"@upware/desk" : `@upware/desk@',
    scope: ["apps/server/src/cli/invocation.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: "NPM: the package spec the CLI prints for npx, pnpm dlx and bunx",
  },
  {
    order: 168,
    id: "npm-runner-spec",
    kind: "binding",
    pattern: /(?<=\$\{runner\} )t3(?=@)/g,
    replacement: "@upware/desk",
    scope: ["apps/web/src/versionSkew.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: "NPM: the manual update command the web app shows for npx, pnpm dlx and bunx",
  },
  {
    order: 169,
    id: "npm-launcher-manifest",
    kind: "binding",
    pattern:
      /(?<=name: )NPM_LAUNCHER_PACKAGE_NAME(?=,\n)|(?<=assert\.equal\(manifest\.name, )"t3"(?=\))/g,
    replacement: '"@upware/desk"',
    scope: ["scripts/build-npm-launcher.ts", "scripts/build-npm-launcher.test.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "NPM: the published launcher is @upware/desk; its directory and tarball keep the binary's name",
  },
  {
    order: 170,
    id: "npm-package-mentions",
    kind: "binding",
    pattern:
      /(?<=holds |expected |Make sure package )t3(?=@\$| has a trusted publisher)|(?<=Configure `)t3(?=` on npm)|(?<=publishes only the `)t3(?=` launcher tarball)|(?<=whatever \\?`)t3(?=\\?` npm resolves)|(?<=The `|\(`)t3(?=` npm (?:package|launcher))|(?<=trusted publisher for `)t3(?=`)|(?<=the \\?`)t3(?=\\?` package on npm)|(?<=Build the )t3(?= npm launcher package)/g,
    replacement: "@upware/desk",
    scope: [
      ".github/workflows/release.yml",
      "docs/operations/03_release.md",
      ".github/triage/PLAYBOOK.md",
      "apps/server/src/triage/triagePrompt.ts",
      "knip.jsonc",
      "vite.config.ts",
      "scripts/build-npm-launcher.ts",
      "apps/marketing/src/pages/llms.txt.ts",
    ],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "NPM: release messages, the publishing runbook, the knip and Vite notes on the launcher, its build command, llms.txt and the triage playbook (with its byte-identical copy) name the npm package",
  },
  {
    order: 171,
    id: "npm-server-manifest-private",
    kind: "binding",
    pattern: /^( {2}"version": "[^"\n]*",\n)(?! {2}"private": )/gm,
    replacement: '$1  "private": true,\n',
    scope: ["apps/server/package.json"],
    anchored: true,
    appliesToPaths: false,
    purpose:
      "NPM: the server workspace is named desk, the npm name someone else owns, and is never published (the launcher tarball is @upware/desk), so it is private like every other workspace",
  },
  {
    order: 200,
    id: "scope",
    kind: "rename",
    pattern: /@t3tools\//g,
    replacement: "@desk/",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "@t3tools/<pkg> -> @desk/<pkg> (imports, package names, Effect service keys, vp filters)",
  },
  {
    order: 201,
    id: "reverse-dns-publisher",
    kind: "rename",
    pattern: /(?<=com\\?[./])t3tools/g,
    replacement: "upware",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose:
      "com.t3tools.* / com/t3tools/ / com\\.t3tools -> com.upware; the t3code and T3Code halves follow from their own rules, which keeps the two cases distinct",
  },
  {
    order: 202,
    id: "publisher-pascal",
    kind: "rename",
    pattern: /(?<![A-Za-z0-9])T3Tools/g,
    replacement: "UpWare",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose:
      "T3Tools publisher id: winget T3Tools.T3Code, registry SOFTWARE\\Policies\\T3Tools\\T3Code, ADMX namespace, mixed-case fixtures",
  },
  {
    order: 203,
    id: "publisher-lower",
    kind: "rename",
    pattern: /(?<![A-Za-z0-9])t3tools/g,
    replacement: "upware",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose:
      "remaining lower-case t3tools: fixture org slugs t3tools/t3code, dev.azure.com/t3tools",
  },
  {
    order: 209,
    id: "brand-markup",
    kind: "rename",
    pattern: /<(strong|b)>T3<\/\1> Code(?![a-z])/g,
    replacement: "<$1>Desk</$1>",
    scope: [
      "apps/server/src/provider/CodexAuthCallbackPage.ts",
      ".agents/skills/launch-video/template/story.html",
    ],
    anchored: true,
    appliesToPaths: false,
    purpose: "brand split by markup: the bold T3 becomes the bold Desk and Code goes away",
  },
  {
    order: 210,
    id: "brand-url-encoded",
    kind: "rename",
    pattern: /T3(?:%20|\+)Code/g,
    replacement: "Desk",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "URL- and form-encoded brand (connector links, client_label form bodies)",
  },
  {
    order: 211,
    id: "brand-wrapped",
    kind: "rename",
    pattern: /[ \t]?T3([ \t]*\r?\n[ \t]*(?:(?:\/\/+|\*|#+|>)[ \t]*)?)Code(?![a-z])/g,
    replacement: "$1Desk",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "brand split across a hard line break: drop T3 from the first line and put Desk where Code was",
  },
  {
    order: 212,
    id: "brand-upper",
    kind: "rename",
    pattern: /T3[ _-]?CODE(?![A-Za-z0-9])/g,
    replacement: "DESK",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose:
      "T3CODE_*, __T3CODE_*__, VITE_T3CODE_*, T3_CODE_*, T3 CODE, T3CODE:// (no left boundary on purpose: catches \\nT3CODE_ and underscore-glued forms). The right guard keeps T3_CODEX_* for the T3_ prefix rule.",
  },
  {
    order: 213,
    id: "brand-title",
    kind: "rename",
    pattern: /T3Code|T3[ _-]Code(?![a-rt-z])/g,
    replacement: "Desk",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose:
      "T3Code and everything built on it (T3CodeRelay, T3CodePublicConfig); T3 Code, T3-Code (artifact names, German compounds), T3 Codes -> Desks. A separated form may not continue with a lower-case letter other than s.",
  },
  {
    order: 214,
    id: "brand-title-lower-c",
    kind: "rename",
    pattern: /T3[ _-]?code(?![a-z])/g,
    replacement: "Desk",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "case variants T3code, T3-code, T3 code used by case-insensitivity tests",
  },
  {
    order: 215,
    id: "brand-lower",
    kind: "rename",
    pattern: /t3code|t3[_-]code(?![a-z])/g,
    replacement: "desk",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose:
      "t3code and everything built on it (t3coderelay, t3codeCommitHash; no left boundary: catches ANSI- and percent-glued forms); t3-code and t3_code unless a lower-case letter follows (t3-codex-home-, t3_codepage belong to the t3- and t3_ rules)",
  },
  {
    order: 216,
    id: "brand-lower-spaced",
    kind: "rename",
    pattern: /t3 code(?![a-z])/g,
    replacement: "desk",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: 'lower-case prose spelling "t3 code"',
  },
  {
    order: 217,
    id: "brand-camel",
    kind: "rename",
    pattern: /(?<![A-Za-z0-9])t3Code(?=[A-Z])/g,
    replacement: "desk",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose:
      "t3Code at the start of a camelCase name (t3CodeRange, t3CodeVersion) is the product name, as T3Code is for brand-title",
  },
  {
    order: 219,
    id: "publisher-display-inc",
    kind: "rename",
    pattern: /T3 Tools Inc(?:\.(?=[<"]))?/g,
    replacement: "UpWare",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "publisher identity with a company suffix (AppStream developer name, JSON-LD organization, marketing footer, llms.txt)",
  },
  {
    order: 220,
    id: "publisher-display",
    kind: "rename",
    pattern: /T3 Tools/g,
    replacement: "UpWare",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "publisher/author display name outside legal notices (deb maintainer, podspec authors, AppStream developer, JSON-LD)",
  },
  {
    order: 230,
    id: "upper-prefix",
    kind: "rename",
    pattern: /(?<![A-Za-z0-9])T3_(?=[A-Z0-9])/g,
    replacement: "DESK_",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose:
      "T3_* constants and env names, including underscore-embedded ones (EXPO_PUBLIC_T3_*, VP_T3_*, DEFAULT_T3_HOME, CLAUDE_T3_MCP_*)",
  },
  {
    order: 231,
    id: "upper-suffix",
    kind: "rename",
    pattern: /(?<=[A-Z0-9]_)T3(?![A-Za-z0-9_])/g,
    replacement: "DESK",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "SCREAMING_CASE names ending in T3 (FAKE_T3)",
  },
  {
    order: 232,
    id: "upper-glued",
    kind: "rename",
    pattern: /(?<![A-Za-z0-9])T3(?=[A-Z]{2})/g,
    replacement: "DESK",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "T3 glued to an upper-case word (BUILDING_T3HIGHLIGHTS_*, T3SECRET)",
  },
  {
    order: 233,
    id: "insight-marker",
    kind: "rename",
    pattern: /T3-INSIGHT-/g,
    replacement: "DESK-INSIGHT-",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "upper-case hyphen marker in the markdown renderer",
  },
  {
    order: 240,
    id: "pascal",
    kind: "rename",
    pattern: /(?<![A-Za-z0-9])T3(?=[A-Z][a-z])/g,
    replacement: "Desk",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "T3Foo -> DeskFoo (classes, components, file names, GraphQL operations)",
  },
  {
    order: 241,
    id: "pascal-rct",
    kind: "rename",
    pattern: /(?<=RCT)T3(?=[A-Z][a-z])/g,
    replacement: "Desk",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "React Native codegen protocols RCTT3SourceText*ViewProtocol",
  },
  {
    order: 242,
    id: "camel-infix",
    kind: "rename",
    pattern: /(?<=[a-z])T3(?=[A-Z][a-z])/g,
    replacement: "Desk",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "xT3Yy -> xDeskYy (hasT3Mcp, parseT3ProjectFile, HybridT3Highlights)",
  },
  {
    order: 243,
    id: "camel-suffix",
    kind: "rename",
    pattern: /(?<=[a-z])T3(?![A-Za-z0-9])/g,
    replacement: "Desk",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "identifiers ending in T3 (allT3, withT3, MobileT3) and escape-glued \\nT3",
  },
  {
    order: 250,
    id: "lower-camel",
    kind: "rename",
    pattern: /(?<![A-Za-z0-9])t3(?=[A-Z])/g,
    replacement: "desk",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "t3Foo -> deskFoo",
  },
  {
    order: 251,
    id: "lower-flat",
    kind: "rename",
    pattern:
      /(?<![A-Za-z0-9])t3(?=terminal|highlights|agentnotifications|composereditor|nativecontrols|previewtunnel|reviewdiff|voicetranscription|widgetexpiry|env_|dev(?![a-z])|connect\.example)/g,
    replacement: "desk",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose:
      "flat lower-case names with no separator: Kotlin packages, JNI symbols, CMake targets, t3env_ tokens, window.t3dev",
  },
  {
    order: 252,
    id: "lower-escaped",
    kind: "rename",
    pattern: /(?<=(?<!\\)\\[nrb]|%s|\[2K|%3A|%2F|%20)t3(?![a-z0-9])/g,
    replacement: "desk",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "bare t3 glued to an escape sequence (\\nt3, %st3%s, ANSI erase, percent-encoding)",
  },
  {
    order: 253,
    id: "lower-bare",
    kind: "rename",
    pattern: /(?<![A-Za-z0-9])(?<!(?<!\\)\\)t3(?![A-Za-z0-9])/g,
    replacement: "desk",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose:
      'bare t3: CLI and npm name, .t3, t3.json, t3/, t3-, t3_, t3:, t3@, quoted "t3"; never after a single backslash (\\t3m is TAB then 3m)',
  },
  {
    order: 254,
    id: "lower-shell-vars",
    kind: "rename",
    pattern: /(?<=__)t3(?=[fc](?![A-Za-z0-9_]))/g,
    replacement: "desk",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "generated shell variables __t3f and __t3c in the project setup script runner",
  },
  {
    order: 255,
    id: "lower-regex-word-boundary",
    kind: "rename",
    pattern: /(?<=\\\\b)t3(?![a-z0-9])/g,
    replacement: "desk",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose: "t3 after a JSON-escaped regex word boundary (\\\\bt3\\\\s+feedback in an eval case)",
  },
  {
    order: 256,
    id: "lower-windows-exe",
    kind: "rename",
    pattern: /(?<=\\)t3(?=\.(?:exe|cmd)(?![A-Za-z0-9]))/g,
    replacement: "desk",
    scope: "*",
    anchored: false,
    appliesToPaths: false,
    purpose:
      "t3.exe / t3.cmd after a literal backslash in comments and PowerShell, where the bare rule refuses a single backslash",
  },
  {
    order: 257,
    id: "lower-unicode-marker",
    kind: "rename",
    pattern: /(?<=\\ue000)t3(?=math")/g,
    replacement: "desk",
    scope: ["apps/mobile/src/lib/assistantCitationSelection.ts"],
    anchored: true,
    appliesToPaths: false,
    purpose: "the private math marker glued to a unicode escape, which no boundary rule sees",
  },
  {
    order: 261,
    id: "mount-prefix",
    kind: "rename",
    pattern: /(?<=mount_)T3(?=[a-z])/g,
    replacement: "Desk",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "AppImage mount-dir fixtures .mount_T3abc",
  },
  {
    order: 262,
    id: "upper-bare",
    kind: "rename",
    pattern: /(?<![A-Za-z0-9])T3(?![A-Za-z0-9])/g,
    replacement: "Desk",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose:
      "bare T3 in prose, compounds and headers: T3 Connect, T3 home, T3-Thread, T3-Mode-Limit, X-T3-Digest, T3.workflow, T3 followed by CJK",
  },
  {
    order: 900,
    id: "restore-T3",
    kind: "restore",
    pattern: /\uF8F0/g,
    replacement: "T3",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "restore masked T3",
  },
  {
    order: 901,
    id: "restore-t3",
    kind: "restore",
    pattern: /\uF8F1/g,
    replacement: "t3",
    scope: "*",
    anchored: false,
    appliesToPaths: true,
    purpose: "restore masked t3",
  },
];

export const PASSTHROUGH: ReadonlyArray<string> = [
  ".repos/**",
  "LICENSE",
  "pnpm-lock.yaml",
  "patches/**",
  "t3.json",
  "apps/mobile/deps/**",
  "apps/web/deps/**",
  "apps/mobile/modules/t3-highlights/Vendor/**",
  "apps/mobile/modules/t3-terminal/Vendor/**",
  "native/libghostty-vt/**",
  "native/hyprland-snap-shot/protocols/**",
  "infra/task-cache/vendor/**",
  "infra/relay/migrations/**",
  "third-party-licenses/**",
  "apps/server/src/peer/fixtures/*.pem",
  "packages/issue-tracker-linear/schema/**",
  "packages/source-control-github/schema/**",
  "apps/server/schema/**",
  "packages/effect-acp/src/_generated/**",
  "packages/effect-codex-app-server/src/_generated/**",
  "evals/mcp-tool-use/templates/*.json.gz",
];

export const FORK_OWNED: ReadonlyArray<string> = [
  "README.md",
  "TRADEMARK.md",
  "CONTRIBUTING.md",
  ".github/SECURITY.md",
  ".github/VOUCHED.td",
  ".github/TRIAGE_EXEMPTIONS.td",
  ".task-cache.json",
  "apps/marketing/src/lib/tweets.ts",
  "apps/marketing/public/pfps/**",
  "apps/marketing/src/pages/privacy-policy.astro",
  "apps/marketing/src/pages/terms-of-service.astro",
  "apps/marketing/src/pages/security-policy.astro",
  "apps/marketing/src/pages/legal.astro",
  "apps/marketing/src/components/LegalPage.astro",
  "assets/**",
  "apps/web/public/*.{png,ico}",
  "apps/marketing/public/*.{png,ico}",
  "apps/marketing/src/assets/*.webp",
  "apps/marketing/public/95/t3-code-concepts/**",
  "apps/mobile/assets/android-*.png",
  "apps/mobile/assets/widget/T3Mark.svg",
  "apps/mobile/modules/t3-agent-notifications/android/src/main/res/drawable/agent_activity_mark.xml",
  "apps/web/src/components/T3Wordmark.tsx",
  "apps/mobile/src/components/T3Wordmark.tsx",
  "apps/desktop/resources/dmg/*.svg",
  ".github/readme/hero.webp",
  "docs/user/faq.md",
  "docs/user/install.md",
  "docs/user/telemetry.md",
  ".github/CODEOWNERS",
  "CODEOWNERS",
  "docs/CODEOWNERS",
  ".github/FUNDING.yml",
  ".github/dependabot.yml",
  "renovate.json",
];

// Kept at their upstream path: vendored references and the host's project file.
export const UNRENAMED: ReadonlyArray<string> = [".repos/**", "t3.json"];

// The host T3 Code reads t3.json, which only loses its $schema line; a Desk host reads the twin.
export const HOST_PROJECT_FILE = "t3.json";
export const PROJECT_FILE_TWIN = "desk.json";

export const GZIP_TEMPLATES = "evals/mcp-tool-use/templates/*.json.gz";

// The snapshot whose rule counts, identifiers and protected files were last reviewed. Differences
// from it are reported as drift and never fail the transform.
export const REVIEWED_UPSTREAM = "16acd71825142d1b8e5abd0aaa5b84f6982e6b13";

// The fork's own code on its main line, beside T(upstream).
export const TOOL_DIR = "scripts/fork-transform/**";

export interface ResidueCheck {
  readonly id: string;
  readonly pattern: RegExp;
  readonly finds: string;
  // Upstream paths the check applies to; every scanned file when absent.
  readonly scope?: ReadonlyArray<string>;
  // Runs only on files this matches.
  readonly when?: RegExp;
}

// Scanned in text, path names and symlink targets after the protect rules are applied again, so
// whatever they keep is invisible.
export const RESIDUE: ReadonlyArray<ResidueCheck> = [
  {
    id: "Z1",
    pattern: /(?<![A-Za-z0-9])[tT]3(?![0-9])/g,
    finds: "the digraph at a token start, not followed by a digit",
  },
  {
    id: "Z2",
    pattern: /(?<=[a-z])T3(?=[A-Z]|[^A-Za-z0-9]|$)/gm,
    finds: "camelCase-embedded and identifier-final T3",
  },
  {
    id: "Z3",
    pattern: /[tT]3[ _.-]?[cC][oO][dD][eE]|[tT]3[ _.-]?[tT]ools/g,
    finds: "any spelling of the product or company name, glued or not",
  },
  {
    id: "Z4",
    pattern: /(?<=[A-Z])T3(?=[A-Z][a-z])/g,
    finds: "T3 glued after an upper-case prefix (RCTT3SourceText)",
  },
  {
    id: "Z5",
    pattern: /\\(?:[nrb]|u[0-9a-fA-F]{4})t3/g,
    finds: "t3 glued to an escape letter or a unicode escape",
  },
  { id: "Z6", pattern: /pingdotgg(?:\/|%2F)t3code/gi, finds: "the upstream repository slug" },
];

// Scanned in text after masking, like RESIDUE.
export const TEXT_CHECKS: ReadonlyArray<ResidueCheck> = [
  {
    id: "G1",
    scope: [".github/workflows/**", ".github/actions/**"],
    pattern:
      /^(?=.*(?:github\.repository|github\.event\.repository|GITHUB_REPOSITORY))(?=.*upware-ops).*$/gm,
    finds: "a repository context and the fork on one line: a guard that holds in the fork",
  },
  {
    id: "P1",
    when: /upware-ops\/desk/,
    pattern: /pingdotgg(?!(?:\\?\/|%2F)\uF8F1)/gi,
    finds: "an upstream owner in a file that names the fork's repository (a split owner/repo pair)",
  },
  {
    id: "P2",
    pattern: /Desk(?:<\/?[A-Za-z][^>]*>|\+|&[A-Za-z]+;|&#\d+;|\s)+Code(?![a-z])/g,
    finds: "the brand split by markup, a separator or an entity, half renamed",
  },
  {
    id: "N1",
    pattern:
      /(?:^|[^A-Za-z0-9_-])(?:npx(?: -y| --yes)?|pnpm dlx|bunx|yarn dlx) desk(?![A-Za-z0-9_-])|npm (?:install|i|add|exec)(?: -g| --global)?(?: --prefix [^\n"`]*?)? desk(?![A-Za-z0-9_-])|bun (?:add|install|i) (?:-g|--global) desk(?![A-Za-z0-9_-])|yarn global add desk(?![A-Za-z0-9_-])|registry\.npmjs\.org\/desk(?![A-Za-z0-9_.-])|npmjs\.com\/package\/desk(?![A-Za-z0-9_.-])|npm view(?: --\S+)* desk@/gm,
    finds: "the npm name desk, which belongs to someone else, looked up, installed or run",
  },
  {
    id: "N4",
    pattern:
      /brew install(?: --cask)? desk(?![A-Za-z0-9_-])|winget install(?: --id)? UpWare\.Desk|scoop install desk(?![A-Za-z0-9_-])|aur\.archlinux\.org\/packages\/desk|(?:yay|paru) -S desk|nixpkgs[#.]desk(?![A-Za-z0-9_-])|pkgs\/by-name\/de\/desk/g,
    finds: "a package-manager channel named after the product, which the fork does not own",
  },
];

// Inputs each text or identity check must report: its self-test.
export const CHECK_SAMPLES: ReadonlyArray<readonly [id: string, sample: string]> = [
  ["G1", "if: github.repository == 'upware-ops/desk'"],
  ["P1", "owner: pingdotgg for upware-ops/desk"],
  ["P2", "<strong>Desk</strong> Code"],
  ["N1", "npm install --global --prefix '/opt/maria'\\''s node' desk@0.0.45"],
  ["N4", "brew install --cask desk"],
  ["Z10", '<path d="M33.4509 93V47.56H15.5309V37H64.3309V47.56" />'],
];

// Scanned without masks in every blob outside .repos: passthrough, binary and gzip content too.
export const IDENTITIES: ReadonlyArray<ResidueCheck> = [
  {
    id: "Z7",
    pattern:
      /(?<![A-Za-z0-9_-])t3\\?\.(?:codes|tools|chat|gg|sh)(?![A-Za-z0-9-])|t3tools\\?\.com|t3coderelay\\?\.com|(?<![A-Za-z0-9.-])t3code\\?\.dev(?![A-Za-z0-9-])/gi,
    finds: "an upstream host",
  },
  {
    id: "Z8",
    pattern:
      /ARK85ZXQ4Z|d763fcb8-d37c-41ea|phc_XOWci4oZ|6787819824|pk_live_Y2xlcmsudDMuY29kZXMk|hzxSgY2cH10sDU2r/g,
    finds: "an upstream key or account id",
  },
  {
    id: "Z9",
    pattern:
      /jn4EGJjrvv|accounts\/pingdotgg|github\.com\/pingdotgg(?![/\w-])|@t3dotgg|@t3dotcodes/gi,
    finds: "an upstream community or platform account",
  },
  {
    id: "H2",
    pattern: /Upware|upware\\?\.invalid|deskrelay\\?\.invalid/g,
    finds: "a provisional identity the owner replaced (UpWare, hosts under desk.invalid)",
  },
  {
    id: "Z10",
    pattern: /33\.4509[ ,]?93V47\.56|86\.7253[ ,]?93\.96C/g,
    finds: "the path data of upstream's T3 glyph, in any SVG, drawable or component",
  },
];

// A host in a URL or an address whose labels name the product or publisher must be reserved or
// reviewed: the fork owns no domain yet.
export const RESERVED_TLDS: ReadonlyArray<string> = ["invalid", "test", "example", "localhost"];
export const REVIEWED_HOSTS: ReadonlyArray<readonly [host: string, reason: string]> = [
  ["com.upware.desk.callback", "Clerk redirect URL with the app's reverse-DNS scheme"],
  ["com.upware.desk.dev.callback", "the same, development build"],
  ["com.upware.desk.preview.callback", "the same, preview build"],
  ["deskcontextchip.color", "Kotlin this@DeskContextChip.color, not a host"],
  ["desk-fixture-pinglabs.vercel.app", "deployment-output test fixture; nothing fetches it"],
  ["desk.invali", "the cut-off fixture URL of neutral-truncated-url-fixture"],
  ["upware.visualstudio.com", "Azure DevOps organisation URL in parser test fixtures"],
];
export const HOST_SAMPLE = "see https://desk.tools/install";

interface Allowance {
  readonly text: string | RegExp;
  readonly scope: ReadonlyArray<string>;
  readonly reason: string;
}

const HOST_SKILLS = [
  ".agents/skills/test-t3-app/SKILL.md",
  ".agents/skills/test-t3-mobile/SKILL.md",
];

// Residue the host rules write on purpose, and TAB escapes followed by data. Scopes are upstream paths.
export const RESIDUE_ALLOWLIST: ReadonlyArray<Allowance> = [
  { text: '"**/.t3/**"', scope: ["vite.config.ts"], reason: "output of host-test-exclude" },
  {
    text: 'normalized.includes("/.t3/")',
    scope: ["apps/server/src/project/AgentSessionScanner.ts"],
    reason: "output of host-home-import",
  },
  {
    text: '"t3code-provider-updates"',
    scope: ["apps/server/src/provider/providerMaintenanceCommandCoordinator.ts"],
    reason: "kept by host-provider-update-lock",
  },
  {
    text: 'normalizedKey.startsWith("T3CODE_")',
    scope: ["apps/server/src/terminal/Manager.ts"],
    reason: "output of host-terminal-env",
  },
  { text: /^\.t3$/gm, scope: [".gitignore"], reason: "output of host-gitignore" },
  {
    text: "process.env.T3CODE_PROJECT_ROOT",
    scope: ["scripts/setup-worktree.ts"],
    reason: "output of host-project-root-env: the name the host sets",
  },
  {
    text: /T3(?:'s built-in Browser panel|'s interaction tools| boots the device| device tools|'s Browser panel|'s Device panel)/g,
    scope: [...HOST_SKILLS, ".agents/skills/test-t3-*/agents/openai.yaml"],
    reason: "kept by host-feature-names and host-skill-descriptions: features of the host app",
  },
  {
    text: "or the host's `~/.t3/userdata`",
    scope: [...HOST_SKILLS, "SECURITY.md"],
    reason: "output of host-live-db-skills",
  },
  {
    text: "The T3 Code instance this repository is developed from keeps its own live database in `~/.t3/userdata`",
    scope: ["AGENTS.md"],
    reason: "output of host-live-db-agents",
  },
  {
    text: "Desk is a fork of T3 Code",
    scope: ["AGENTS.md"],
    reason: "output of fork-notice-agents",
  },
  {
    text: '"name": "T3 Code"',
    scope: ["third-party-licenses.config.json"],
    reason: "output of fork-upstream-licence-notice",
  },
  {
    text: "UpWare and T3 Tools Inc.",
    scope: [
      "scripts/build-desktop-artifact.ts",
      "apps/marketing/src/layouts/Layout.astro",
      "apps/marketing/src/pages/95.astro",
    ],
    reason: "output of fork-desktop-copyright and fork-marketing-copyright",
  },
  {
    text: /(?<!\\)\\t3(?=m|[0-9])/g,
    scope: [
      "evals/mcp-tool-use/cases/*.ndjson",
      "apps/server/src/provider/userInputAttachments.test.ts",
      "apps/web/src/components/files/AttachmentFilePreview.browser.test.tsx",
    ],
    reason: "a TAB escape followed by data (\\t3m10s), not a name",
  },
];

// O1: rename rules with no boundary on one side. Tokens with a letter or digit glued to a match
// are reported when the reviewed snapshot has none of them.
export const O1_RULES: ReadonlyArray<string> = [
  "brand-upper",
  "brand-title",
  "brand-title-lower-c",
  "brand-lower",
  "brand-lower-spaced",
  "scope",
  "reverse-dns-publisher",
  "publisher-pascal",
  "publisher-lower",
];

// O2: identifier rules. Identifiers they touch that the reviewed snapshot lacks are reported.
export const O2_RULES: ReadonlyArray<string> = [
  "brand-camel",
  "pascal",
  "pascal-rct",
  "camel-infix",
  "camel-suffix",
  "lower-camel",
  "lower-flat",
  "upper-glued",
  "upper-suffix",
  "mount-prefix",
];

// O3: bare rules, checked for positional series (a t0 to t9 sibling anywhere in the file) and
// instance or telecom names.
export const O3_RULES: ReadonlyArray<string> = ["lower-bare", "upper-bare"];

// O3: contexts a reviewer confirmed as the brand despite a sibling elsewhere in the file.
export const O3_REVIEWED: ReadonlyArray<RegExp> = [
  // The CLI program name; the file also has an unrelated thread id "t1".
  /cloudEnabled: true \}\), "t3"\)\]/,
];

// O4: contexts of renames beside base64-like data that a reviewer confirmed as the brand.
export const O4_REVIEWED: ReadonlyArray<RegExp> = [
  // A macOS temp-folder id, then the recorded workspace name the spec renames in every encoding.
  /0000gn-T-t3-orchestrator-v2-/,
];

// O4 must report the rename inside this base64 run.
export const OPAQUE_SAMPLE = "Zk9xQ2mR7vW1pLs/t3/Qm4nB8cX3zK5yT";

// Look-alikes every rule must leave alone and Z1 to Z5 must not report.
export const LOOKALIKES: ReadonlyArray<string> = [
  "t30",
  "t39",
  "T374J",
  "uint32_t",
  "Uint32Array",
  "Int32Array",
  "Float32Array",
  "Object3D",
  "fusermount3",
  "gst3d",
  "Kt3Q",
];

// Inputs an earlier rule draft renamed wrongly, with the output they must produce.
export const REGRESSIONS: ReadonlyArray<readonly [input: string, output: string]> = [
  ["T3_CODEX_BIN", "DESK_CODEX_BIN"],
  ["t3-codex-home-", "desk-codex-home-"],
  ["t3_codepage", "desk_codepage"],
  ["visibleT3Tools", "visibleDeskTools"],
  ["\\t3m10s", "\\t3m10s"],
  ["npx t3@latest", "npx @upware/desk@latest"],
  ["npm install -g t3@1.2.3", "npm install -g @upware/desk@1.2.3"],
  ["T3+Code+Mobile", "Desk+Mobile"],
  ["https://T3.Codes/x", "https://desk.invalid/x"],
  ["https://t3.sh/install", "https://desk.invalid/install"],
  ["legal@t3.tools", "legal@upware.desk.invalid"],
  ["https://t3code.dev", "https://desk.invalid"],
  ["com.t3tools.t3code.dev", "com.upware.desk.dev"],
  ["pingdotgg/uploadthing", "upware-ops/uploadthing"],
];
