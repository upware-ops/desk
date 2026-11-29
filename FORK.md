# The Desk fork

Desk is a fork of T3 Code. Its tree is upstream's, rewritten by a deterministic transform, `T`, in [scripts/fork-transform](scripts/fork-transform). Phase A rewrites git objects: the ordered rules in [rules.ts](scripts/fork-transform/rules.ts) rename names, paths and identifiers, neutralize upstream service bindings, and drop the fork-owned paths. Phase B runs upstream's own regenerators in a work directory: install and lockfiles, generated code, translation keys, the agent context budget, the formatter. Phase B needs the npm registry and every crate of the Rust lockfiles in cargo's cache, and refuses to start without node, pnpm, vp, cargo, ktlint, detekt and SwiftLint (sync-upstream skill, step 2). Every sync commits `T(upstream)` to the mirror branch `upstream-renamed`, and `main` takes upstream only by merging that branch. Upstream changes therefore arrive already renamed, and a merge conflict means real divergence between the fork and upstream.

To bring upstream in, follow the [sync-upstream skill](.agents/skills/sync-upstream/SKILL.md).

## Branches and invariants

`upstream-renamed` holds one commit per sync, made by `cli.ts sync`. Its message carries no upstream subjects, because GitHub links their issue numbers, URLs and mentions back to upstream. It ends in trailers: `Upstream-Commit` names the upstream commit, `Transform-Tool` the tree of `scripts/fork-transform` that made it, and one `Toolchain` line per program phase B ran, with its version. The first commit's parent is the upstream fork point. Every later commit's parent is the previous mirror commit. `main` is that mirror plus the fork's commits.

- **Upstream enters `main` only as a merge commit of `upstream-renamed`.** The merge base of `main` and the mirror is then always the last mirror commit merged, so a merge carries only upstream's new changes, already renamed.
- **Pristine upstream is never merged or cherry-picked.** The fork point is already an ancestor of `main`, so such a merge would use it as the base. Lines that both sides changed would conflict, and upstream's other changes would arrive unrenamed, with T3 names, hosts and keys.
- **A sync is never squashed or rebased.** Both drop the mirror commit from `main`'s history. The next sync then merges against an older mirror commit and conflicts on every line upstream changed in both ranges. This repository allows squash and rebase merges, so land a sync pull request only with `gh pr merge --merge --repo upware-ops/desk`.
- **GitHub's "Sync fork" and "Discard commits" buttons, and `gh repo sync`, are never used.** "Sync fork" merges pristine upstream into `main`. "Discard commits" and `gh repo sync --force` reset `main` to upstream, which deletes every fork commit from it.
- **Pull requests target `upware-ops/desk`.** GitHub treats this repository as a fork of upstream, so a new pull request defaults to upstream as its base. Clone with `git clone` or `gh repo clone upware-ops/desk --no-upstream`, never name a remote `upstream`, and give every `gh` call `--repo upware-ops/desk` (or set `GH_REPO=upware-ops/desk`); running `gh repo set-default upware-ops/desk` once per clone is recommended. In the browser, check "base repository" before creating a pull request, and never use "Contribute".
- **Upstream items are named in plain text,** as in "upstream PR 42672", never as `#N`, `owner/repo#N` or a URL, in commit messages and in pull request titles, bodies and comments. GitHub resolves a bare `#N` the fork lacks to upstream's item, and every such reference leaves a backlink on upstream.
- **Only the sync command adds commits to `upstream-renamed`, and a pushed mirror commit is never rewritten.** `main` records mirror commits as merge parents. A rewritten mirror gives the next mirror commit a history `main` does not contain, which puts the merge base back at an older commit, as a squash does. Sync checks only that the tip carries the trailer and that the new upstream commit is the one it names or descends from it. A mirror commit that was neither pushed nor merged may be dropped and made again. `verify --mainline` fails when the mirror commit a main line last merged is not on the local `upstream-renamed`.
- **The mirror is pushed no later than the merge that takes it.** If `main` merged a mirror commit that the published mirror lacks, a sync from another clone would build on the older tip and merge against the older base, as after a squash.

Upstream commits after the fork point are reachable from no fork branch, because each mirror commit's parent is the previous mirror commit. A fresh clone receives them only when sync fetches upstream, and sync keeps the last one it mirrored under `refs/fork-transform/upstream` so that gc keeps them. Until then, `transform` and `verify` fail on a git error when the upstream commit they are given is one of them. When `REVIEWED_UPSTREAM` is, they report the drift as unknown and print the `git fetch` command that brings it. A fresh clone also lacks the mirror branch until it is fetched; sync then refuses to run and names `git fetch origin upstream-renamed:upstream-renamed`, and only `--init` starts a new mirror.

## Where a change goes

- **A rename, a neutralized endpoint or any other fork-wide rewrite of upstream text is a rule** in `rules.ts`. Never edit an upstream-derived file by hand to rename or neutralize something. The transform cannot see such an edit, so the next upstream occurrence of the same name arrives unrenamed, and the edit conflicts whenever upstream touches those lines.
- **Product work is an ordinary commit on `main`.** It may edit and delete upstream-derived files, and it will conflict when upstream changes the same lines. `verify --mainline` lists those files as divergence from the mirror and does not fail on them. A rename or a neutralization is still a rule.
- **Fork-owned files are edited in place.** `FORK_OWNED` in `rules.ts` lists the paths T drops so the fork can commit its own file there. Fork-only files, such as this one and the tool, live at paths upstream never creates. If upstream ever creates one of those paths, the sync merge reports an add/add conflict. Add the path to `FORK_OWNED` to resolve it.

A rule change reaches `main` only with a sync. That sync regenerates the whole tree under the new rules, and its merge carries the corrected files. Sync reads the rules from the checkout it runs in, and a sync that commits refuses to start while `scripts/fork-transform` has uncommitted changes. Given the upstream commit the mirror already holds, it runs T again and commits `Re-mirror upstream <id> with changed rules` when the tree differs, so a fix to a published mirror need not wait for upstream to move. It prints `already mirrors` only when T gives the mirror's tree. A mirror commit that was neither pushed nor merged yet is dropped and made again under the new rules instead (sync-upstream skill, step 4).

## Backports

Bringing one upstream commit in ahead of a sync is not supported. The difference between T of the commit and T of its parent belongs to upstream's tree at that commit: phase B's whole-tree outputs, such as the lockfile, the translation keys and the agent context budget, can carry values computed for a tree `main` does not have, and `verify --mainline` has no upstream snapshot to check the result against. A safe backport needs a stand-in snapshot, the mirrored upstream commit plus that one change, transformed whole and applied with the mirror tip as its base. The tool has no command that builds such a snapshot, checks its base, or records it for the next backport. Sync to the commit with `--to` instead.

## Recovery

**A sync merge was squashed or rebased.** Record the ancestry with a merge that keeps `main`'s tree. `<squashed>` is the mirror commit that was squashed, and `<squashed10>` its first 10 characters. From your clone:

```sh
git worktree add -b sync/record-<squashed10> ../desk-record origin/main
git -C ../desk-record merge -s ours --no-ff -m "chore(sync): record the squashed merge of <squashed10>" <squashed>
git -C ../desk-record diff --quiet origin/main HEAD && git merge-base --is-ancestor <squashed> sync/record-<squashed10> && echo recorded
```

Before landing it, prove in a scratch clone that the next sync merges cleanly. Run the next sync (skill steps 1 to 3), which leaves its mirror commit on your local `upstream-renamed`. Then, from your clone:

```sh
git clone --quiet --shared --branch sync/record-<squashed10> . ../desk-proof
git -C ../desk-proof merge --no-edit origin/upstream-renamed
```

Without the recorded merge, the merge base falls back to the mirror commit before the squashed one, and the merge conflicts on every line upstream changed both before and after the squashed sync. With the record, it conflicts only on real divergence. Land the recovery branch as a merge commit, then delete `../desk-proof` and remove `../desk-record`.

**An anchored rule stops matching.** Phase A fails with `anchored rules matched nothing:` and two lines per failing rule: its id, the literal paths it missed if it still matches elsewhere and its `purpose`, then a `git diff <REVIEWED_UPSTREAM> <upstream commit> -- <scope>` command over its scope. Nothing is committed. The rule-drift report before it lists the rules that lost matches first, tagged `lost matches`. Upstream changed or removed the text that rule rewrites. Read the rule's `purpose` and find the upstream change with `git log -p <mirrored upstream>..<upstream commit> -- <path>`. Change or delete the rule, commit that in the sync worktree, and run step 3 of the sync skill again with `--to <upstream commit>`: sync prints that commit first, as `upstream <commit>`, and without `--to` it reads upstream's tip again. The failed run committed nothing, so there is no mirror commit to drop.

**Verify fails.** Sync prints `unexplained: <count>` with one line per hit, writes the JSON report with `"failed": true`, and commits nothing. Each hit names a check, and verify prints what a failing check finds once under its hits. `RESIDUE`, `TEXT_CHECKS` and `IDENTITIES` in `rules.ts` define most checks. `O3` and `O4` are probes of the upstream commit in `verify.ts`, which `O3_RULES`, `O3_REVIEWED` and `O4_REVIEWED` in `rules.ts` configure. `missing` means an upstream path has no output, and `unmapped` means an output path that no upstream path becomes. Under `--mainline`, `edited` and `dropped` are upstream-derived paths changed or removed since the merged mirror commit; they are listed as divergence and do not fail verify. `link` is a relative link or anchor in a fork file that does not resolve, or an anchor that a fork page lacks and that an upstream page links to. Text files other than Markdown count too, with their `/blob/main/<path>#<anchor>` URLs and `<path>.md#<anchor>` paths from the repository root. `fork-owned-missing` is a fork-owned upstream path that the main line has no file for: give it a fork file, or list it in `FORK_OWNED_NOT_PROVIDED` if the fork leaves it out on purpose. Fix a hit in upstream-derived text with a rule, or with an allowlist entry that states a reason (`RESIDUE_ALLOWLIST`, `REVIEWED_HOSTS`, `O3_REVIEWED`, `O4_REVIEWED`), and never in the output. Commit the fix in the sync worktree and run step 3 again with `--to <upstream commit>`; there is no mirror commit to drop. A hit in a fork-owned or fork-only file is fixed in that file, and a link hit from upstream text into a fork page is fixed in the fork page. Only `verify --mainline` reports these, so commit the fix on the sync branch and run step 7 of the skill again.

**A passthrough, fork-owned, artwork or binary file changed upstream.** Sync lists these under `Changed since the reviewed snapshot`, relative to `REVIEWED_UPSTREAM` in `rules.ts`.

- A **fork-owned** change does not reach the fork. Read `git diff <REVIEWED_UPSTREAM> <target> -- <path>`, and port to the fork's own file what describes behaviour Desk shares, in Desk's terms. Leave out what concerns only upstream's services, accounts or releases.
- A **passthrough** file is copied verbatim and never renamed. If its new content needs renaming or neutralizing, take it out of `PASSTHROUGH` or add a rule.
- An **artwork** file is an SVG or Android drawable upstream added or changed. No rule recognises artwork; `verify` fails only on upstream's glyph path data (`Z10`). Brand artwork gets a `FORK_OWNED` entry and a fork-made file.
- A **binary** file is copied unchanged. Only upstream hosts, keys, accounts and the glyph's path data are detected inside it, never other brand artwork. Artwork gets a `FORK_OWNED` entry and a fork-made file.

**New identifiers or hosts are reported.** `New identifiers since <commit>` lists tokens, in upstream's spelling, that the rename rules touched and the reviewed snapshot did not have. Find each in upstream (`git grep -n <token> <target>`) and compare the same lines in the mirror commit. A wrong rename, such as a third-party or protocol name, needs a protect rule.

A `host` hit fails verify. It is a host with a `desk` or `upware` label, outside the reserved TLDs and absent from upstream, so a rule turned an upstream host into a real-looking one. Bind the upstream host to a name under `desk.invalid`. A match that is not a host gets a `REVIEWED_HOSTS` entry with a reason. Once every item is resolved, raise `REVIEWED_UPSTREAM` to the synced upstream commit.

## What Desk does not have

Every upstream service binding is neutralized: hosts become names under `desk.invalid`, and keys and account ids are empty. The `binding` rules in `rules.ts` are the complete list. Each service below stays off until the fork configures its own:

- **Desk Connect** (cloud sign-in, the relay tunnel, and the connection traces and mobile crash reports that need the relay): `DESK_CLERK_PUBLISHABLE_KEY`, `DESK_CLERK_JWT_TEMPLATE`, `DESK_CLERK_CLI_OAUTH_CLIENT_ID` and `DESK_RELAY_URL` in the root `.env` (see [.env.example](.env.example)), a relay deployed from [infra/relay](infra/relay), and the hosted app origin `DESK_HOSTED_APP_URL`.
- **Product analytics and agent feedback:** these are off unless `DESK_TELEMETRY_ENABLED` is set, and they also need `DESK_TELEMETRY_KEY` and `DESK_TELEMETRY_HOST` ([AnalyticsService.ts](apps/server/src/telemetry/AnalyticsService.ts)).
- **Desktop updates:** a build reads its release feed from `DESK_DESKTOP_UPDATE_REPOSITORY`, or else `GITHUB_REPOSITORY`. The fork publishes no releases.
- **CLI distribution:** the npm launcher is `@upware/desk` ([build-npm-launcher.ts](scripts/build-npm-launcher.ts)), and it is not published.
- **Mobile builds, store listings and over-the-air updates:** the EAS project id, the EAS owner and the Apple team id in [app.config.ts](apps/mobile/app.config.ts), `ascAppId` in [eas.json](apps/mobile/eas.json), and the Android certificate fingerprints in [assetlinks.json](apps/web/public/.well-known/assetlinks.json) are all empty.
- **The GitHub App** for source control: its install link points at `desk.invalid` ([definition.ts](packages/source-control-github/src/shared/definition.ts)).
- **Domains:** the fork owns none. The docs site, the hosted app, the Discord invite and the other upstream hosts are names under `desk.invalid`.

On Pi with `tool_search`, Desk's deferred MCP tools are callable only after `tool_search` loads them: upstream's alias for them does not exist when the server is named `desk`.

## The host

This fork is developed from inside T3 Code, on the same machine and under the same user. `~/.t3`, `t3.json` and T3 Code's Electron profile, refs and worktrees belong to that host. Desk uses `~/.desk` and `desk.json`. The transform keeps `t3.json` at its upstream path, minus its `$schema` line, so the host can still read it, and writes the renamed twin `desk.json`. Nothing Desk runs may read or write the host's data, with one exception: both apps update the same provider installations, so Desk takes upstream's machine lock in `$TMPDIR/t3code-provider-updates` and the two never run one provider's updater at once. The `host` rules in `rules.ts` keep the rest apart: the history import skips everything under `~/.t3`, terminals drop `T3CODE_*` variables, and `t3code/<id>` branches are not Desk's temporary branches.

## Owner to-dos that block distribution

- **npm:** own the `@upware` scope before publishing `@upware/desk`.
- **Evals:** [evals](evals/README.md) have not run since the rename, although it changed model-facing text: tool names, instructions and the agent context budget.
- **Signing and store identities:** the fork has none. [The release runbook](docs/operations/03_release.md#one-time-credentials-setup) names the signing secrets, and the mobile ids are listed above.
- **CI:** `ci.yml` needs Blacksmith runners, which the fork lacks. The release, mobile and relay workflows check that the repository is upstream's, and verify's `G1` check fails a guard that names the fork, so enabling them is a deliberate rule change. Actions are disabled for the repository, so no workflow runs. Until CI exists, the gate in the sync skill is the only check.
- **Merge methods:** a ruleset blocks deletion and non-fast-forward updates of `main` and `upstream-renamed`, but squash and rebase merges are still allowed, so a sync lands only with `gh pr merge --merge`.
