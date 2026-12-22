---
name: sync-upstream
description: Bring upstream T3 Code changes into Desk by running the fork transform's sync onto the upstream-renamed mirror, merging the mirror into a branch off main, gating it with local checks, and landing it as a merge commit. Use when asked to sync, update or merge from upstream, or to bring one upstream change in early.
---

# Sync upstream

Read [FORK.md](../../../FORK.md) first. It explains the mirror, the invariants and the recovery cases this skill points to.

## Placeholders

Write these values into each command yourself. Do not keep them in shell variables: each command may run in a fresh shell, and zsh rewrites forms such as `$name:x`.

- `<mirror>`: the mirror branch, `upstream-renamed`.
- `<main>`: the commit the sync starts from, `origin/main`.
- `<node>` and `<pm>`: the toolchain pins, read in step 2.
- `<target>`: the upstream commit step 3 syncs to. Step 3 prints it first, as `upstream <target>`, and after a successful step 3 `git log -1 --format='%(trailers:key=Upstream-Commit,valueonly)' <mirror>` prints it too. `<target10>` is its first 10 characters.

## Trust

Phase B (step 3) and the gate (step 8) run code from the upstream commit being synced: dependency install scripts, the generators, the formatter and tests. That code runs as your user, with your home directory and your environment. The tool removes only `T3CODE_*`, `DESK_*`, `GIT_*`, `CI` and `GITHUB_ACTIONS` from the environment, so tokens, the SSH agent, and stored credentials such as `gh`'s and npm's stay reachable.

Run a sync only where you would run an unreviewed upstream commit: an account or container that holds this clone and no credentials. The fork is public, so steps 1 to 8 work over HTTPS without credentials, and only step 9's pushes need them. If you are about to run a sync anywhere else, such as a developer's everyday session, say so and wait for a human to agree.

## 1. Work directories

Run these from your clone:

```sh
git fetch origin
git fetch origin <mirror>:<mirror>
git worktree add --detach ../desk-sync <main>
```

The second fetch creates or fast-forwards the local mirror. If git rejects it as non-fast-forward, the local mirror holds commits that `origin` lacks: stop and ask. If it fails with `couldn't find remote ref`, `origin` has no `<mirror>`, and the local branch is the only copy. It must then exist (`git rev-parse --verify <mirror>`), or you stop and ask. Without a local mirror, sync stops with `does not exist here`. Only `--init` makes it start a new, unrelated mirror history, and only a human decides to use it.

Create the phase-B work directory once per clone, and reuse it on every later sync (skip this if `../desk-phaseb` exists):

```sh
git worktree add --detach ../desk-phaseb <main>
```

The tool checks out its own commits there. Before that it refuses the checkout the tool runs from, a directory with a branch checked out, and a directory with uncommitted changes unless its `HEAD` is one of the tool's own commits, as after an aborted run. After the checkout it refuses untracked files. If it reports some, clear them with `git -C ../desk-phaseb clean -fd`; that directory holds nothing of yours. Run every later command in `../desk-sync`.

## 2. Preflight

Read the pins:

```sh
node -p 'const p = require("./package.json"); p.engines.node + " " + p.packageManager'
```

The output is `<node> <pm>`, for example `26.13.1 pnpm@12.14.0`. These are `<main>`'s pins, and phase B accepts only the target's. For a sync with `--to`, fetch the target now with `git fetch --no-tags <url> <target>` (`<url>` as in step 3), and if `git show <target>:package.json` has other pins, use those from here on. Run every Node and pnpm command below through `vp env exec --node <node> --package-manager <pm>`, as written. Vite+ applies the pins by itself only when its shims run in managed mode, which depends on how it was installed. With both flags, the pinned `node` and `pnpm` come first on `PATH` for the command and for everything it starts, phase B included. Check the tools phase B needs:

```sh
vp env exec --node <node> --package-manager <pm> sh -c 'node --version && pnpm --version'
git --version && cargo --version && ktlint --version && detekt --version && swiftlint --version
for lock in $(git ls-files '*Cargo.lock' ':!:.repos/*'); do cargo fetch --locked --manifest-path "${lock%.lock}.toml" || echo "FAILED $lock"; done
```

- `node` and `pnpm` must print the pins, which `vp env exec` downloads if needed. Under the target's pins, `pnpm` still prints `<main>`'s version here, because it runs as the version that the `package.json` in its directory names. Phase B checks both itself.
- cargo must be 1.85 or later, because the crates use edition 2024. Phase B runs `cargo update --offline` on the lockfiles of the commit it syncs, but the loop reads `<main>`'s, those of the last sync. It must print no `FAILED` line. For a sync with `--to`, run the same loop over the target's lockfiles too, exported with `git archive`:

  ```sh
  mkdir ../cargo-target && git archive <target> native | tar -x -C ../cargo-target
  for lock in $(find ../cargo-target -name Cargo.lock); do cargo fetch --locked --manifest-path "${lock%.lock}.toml" || echo "FAILED $lock"; done
  rm -r ../cargo-target
  ```

  Without `--to`, expect the `cargo-locks` row of step 3 when upstream adds a crate.

- ktlint and detekt need a Java runtime. `brew bundle install --file apps/mobile/Brewfile` installs both, and SwiftLint. Phase B stops before its first regenerator if one of them is missing, and records the version of each tool it runs in `Toolchain` trailers of the mirror commit. This skill was tested with ktlint 2.0.0, detekt 1.23.8, SwiftLint 0.65.1, cargo 1.100.1 and Git 2.56.1.
- Phase B's formatter runs ktlint over the renamed Kotlin files, so ktlint's version shapes the mirror and has to be the one upstream formats with. Before step 3, check a version that `<mirror>`'s trailers do not name: export `apps/mobile` of the target with `git archive` as above, and run `ktlint` there on every `.kt` and `.kts` file outside `nitrogen/`. It must find nothing.
- Phase B needs the npm registry: its install fetches package metadata even when the pnpm store already holds every package, and the licence notices fetch SPDX texts they lack. Cargo, by contrast, runs offline, so the `cargo fetch` loop above must have cached every crate first.

## 3. Sync

```sh
vp env exec --node <node> --package-manager <pm> node scripts/fork-transform/cli.ts sync --work ../desk-phaseb --branch <mirror> --json ../sync-report.json
```

It reads upstream's `main`, fetches it by URL without adding a remote, runs T and verify, and commits one mirror commit onto `<mirror>`. It never pushes. To sync to a given upstream commit instead of upstream's tip, add `--to <full commit id>`. That commit must be the one the mirror holds or descend from it. Given the one it holds, sync runs T again and commits `Re-mirror upstream <target10> with changed rules` only when the result differs from the mirror's tree; that is how a rule fix reaches a published mirror. Expect 3 to 8 minutes. On success it prints `committed <commit> on refs/heads/<mirror>` and the commit message.

Rehearse first. With `--dry-run` the same command writes its report but moves no ref, and leaves the result checked out in `../desk-phaseb`. Add `<main>`'s files for the `FORK_OWNED` paths there, because the code imports some of them, and run `vp run check`, `vp run knip:check` and step 8's suites on that tree. They find rule mistakes that verify cannot see, such as a type error, an export nothing uses any more or a pinned hash over a renamed label. Until the mirror commit exists, fixing a rule costs another run, not a second mirror commit.

To sync to an upstream release, pass `--to` the first field of `git ls-remote <url> refs/tags/<tag>`, with `UPSTREAM_URL` from `scripts/fork-transform/transform.ts` as `<url>`: it is the release's commit id, which sync needs because it fetches without tags. The pull request names both the version and the commit.

| Output                                                       | Meaning and action                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `already mirrors <commit>`                                   | Upstream has not moved, and T gives the tree the mirror already holds. Stop.                                                                                                                                                                                                                                                                                                                                |
| `refs/heads/<mirror> does not exist here`                    | The local mirror is missing. Run step 1's second fetch, then step 3 again. If `origin` has no `<mirror>` either, stop and ask.                                                                                                                                                                                                                                                                              |
| `scripts/fork-transform has uncommitted changes`             | Each mirror commit records the tool's committed tree in a `Transform-Tool` trailer. Commit the change in `../desk-sync`, then run step 3 again.                                                                                                                                                                                                                                                             |
| `phase B is already running in <dir> as PID <pid>`           | Another run uses `../desk-phaseb`. Wait until it ends, then run step 3 again. Never stop a process you did not start. If that PID now belongs to another live process, the lock is stale: delete the lock file the message names once no sync runs.                                                                                                                                                         |
| `phase B needs Node <version> ...`                           | Upstream changed its Node pin. Read the new pins, `engines.node` and `packageManager`, with `git show <target>:package.json`, and run step 3 again with `--to <target>` under `vp env exec --node <node> --package-manager <pm>` with them.                                                                                                                                                                 |
| `phase B needs pnpm <version> ...`                           | Upstream changed its pnpm pin. Read the new pins and run step 3 again as the row above says.                                                                                                                                                                                                                                                                                                                |
| `anchored rules matched nothing:`                            | Upstream changed the text those rules rewrite, and nothing was committed. Two lines follow for each failing rule: its purpose, then a `git diff` command over its scope, from the reviewed snapshot to the upstream commit. Stop and ask, and quote those lines. A human changes the rule (FORK.md, Recovery) and runs step 3 again with `--to <target>`, or chooses an earlier upstream commit for `--to`. |
| `phase B <regenerator> failed: ...`                          | For `cargo-locks` with an offline resolution error, upstream added crates: run step 2's `cargo fetch` loop in `../desk-phaseb`, then step 3 again. For `checkout` with untracked files, clear them as in step 1. For anything else, stop and ask, and quote the error.                                                                                                                                      |
| `unexplained: <count>` and exit 1                            | Verify failed, and nothing was committed. See FORK.md, Recovery, then run step 3 again with `--to <target>`.                                                                                                                                                                                                                                                                                                |
| `does not end in a mirror commit` or `does not descend from` | The mirror branch is not what sync expects. Stop and ask.                                                                                                                                                                                                                                                                                                                                                   |
| Anything else                                                | Stop and ask, and quote the message.                                                                                                                                                                                                                                                                                                                                                                        |

A thrown failure writes no `../sync-report.json`.

## 4. Read the report

The output lists what changed since the reviewed snapshot (`REVIEWED_UPSTREAM` in `scripts/fork-transform/rules.ts`), and `../sync-report.json` holds the same data. If it says `Drift unknown`, `Rule drift unknown` or `New identifiers unknown`, this clone lacks that snapshot: run the `git fetch` command it prints, then step 3 again. Sync keeps the last upstream commit it mirrored under `refs/fork-transform/upstream`, so later runs in this clone keep the objects. Handle each part as FORK.md, Recovery describes:

- **`Changed since the reviewed snapshot`** (`phaseA.drift.changes`): a `forkOwned` line needs a port to the fork's own file, committed on the sync branch after step 5. `passthrough`, `artwork` (an SVG or Android drawable upstream added or changed) and `binary` lines need a look.
- **`Rule matches/files changed`** (`phaseA.ruleDrift`): counts move as upstream grows. Rules that lost matches come first, tagged `lost matches`; each deserves a look at the upstream change, an anchored one most of all.
- **`New identifiers`** (`verify.newTokens`): these are upstream spellings. Find each with `git grep -n <token> <target>`, then read the same lines in the mirror with `git show <mirror>:<path>`, using the path as T renamed it. Check that the rename is right.
- **`hosts with a desk or upware label`** (`verify.hosts`): for information only. Verify already failed every such host that is neither in upstream's text nor in `REVIEWED_HOSTS`.

Verify recognises only the upstream hosts, keys and accounts that `IDENTITIES` in `rules.ts` lists, so also scan the lines that `git diff <REVIEWED_UPSTREAM> <target>` adds for URLs, hostnames, API keys and tokens, account, project or team ids, DSNs, bucket names, OAuth client ids, update feeds and telemetry endpoints. An upstream-run one needs a binding rule. A third-party public API that the user's own account uses, such as a model provider, npm or GitHub's API in general, is fine. Record each find and its decision in the pull request body (step 9).

If an item needs a rule change, stop and ask. The mirror commit is not published yet, so it can be made again under the new rules: commit the rule change in `../desk-sync`, drop the mirror commit with `git branch -f <mirror> <mirror>~1`, and run step 3 again with `--to <target>`. Step 5's branch then carries the rule change. Drop a commit only when step 3 printed `committed`: a failed run committed nothing, and the drop would then discard a published commit.

## 5. Merge

```sh
git switch -c sync/upstream-<target10>
git merge --no-ff -m "chore(sync): merge upstream <target10>" <mirror>
```

Both sides are already renamed, so a conflict is real divergence: the fork changed lines that upstream changed too. For each file that `git diff --name-only --diff-filter=U` lists:

- Keep the fork's intent, and port upstream's change where it still applies.
- To find the upstream commits behind a hunk, first get the previously merged upstream commit with `git log -1 --format='%(trailers:key=Upstream-Commit,valueonly)' "$(git merge-base HEAD <mirror>)"`. Then run `git log -p <previous>..<target> -- <upstream path>`.
- A path T renamed has its upstream name in the report: `grep -B1 '"to": "<path>"' ../sync-report.json`.
- `pnpm-lock.yaml` conflicts because the fork adds packages of its own. Once every `package.json` is resolved, take the mirror's file with `git checkout --theirs pnpm-lock.yaml` and run `VP_GIT_HOOKS=0 vp env exec --node <node> --package-manager <pm> pnpm install --lockfile-only`. `git diff <mirror> -- pnpm-lock.yaml` must then show nothing but the fork's packages.
- A conflict in any other generated file, such as a translation catalog, `agentContextBudget.json` or generated code, means a fork commit changed that file too. Stop and ask.

Finish with `git add <files>` and `git commit --no-edit`. If the intent behind a conflict is unclear, stop and ask.

From here on, never drop the mirror commit: this branch has merged it. If a later step needs a rule change, commit it, run step 3 again with `--to <target>`, which adds a `Re-mirror upstream <target10> with changed rules` commit, and run step 5's `git merge` again.

## 6. Mark reviewed

Once you have handled every item from step 4, set `REVIEWED_UPSTREAM` in `scripts/fork-transform/rules.ts` to the full `<target>`, and commit it as `chore(fork): mark upstream <target10> as reviewed`. The marker changes only what the next report compares against, not T's output, so the mirror needs no new sync.

## 7. Verify

```sh
vp env exec --node <node> --package-manager <pm> node scripts/fork-transform/cli.ts verify HEAD --upstream <target> --mainline
```

It must exit 0 with `unexplained: 0`. `--mainline` takes the mirror commit `HEAD` last merged, which must be on `<mirror>`, and lists every upstream-derived path that `HEAD` changed (`edited`) or dropped (`dropped`) since it as the fork's divergence from upstream, without failing on them. It runs the identity, upstream-repository, npm-name, package-channel and host checks over the fork-owned and fork-only files too, leaving out only the tool, and checks their relative links and anchors, and the anchors that upstream pages, and blob URLs and repository paths in other text files, link to in them (`link`). A fork-owned upstream path that `HEAD` has no file for is a `fork-owned-missing` hit, unless `FORK_OWNED_NOT_PROVIDED` in `rules.ts` leaves it out on purpose. If it reports hits, stop and ask.

## 8. Gate

The fork has no working CI (FORK.md), so these local checks gate the merge. They are the deliberate exception to the AGENTS.md rule that CI owns the full suite. The merge brought upstream's `package.json`, so first read the pins again as in step 2. Then:

```sh
VP_GIT_HOOKS=0 vp env exec --node <node> --package-manager <pm> vp i --frozen-lockfile -- --yes
vp env exec --node <node> --package-manager <pm> vp run check:changed <main> --timeout 3600
```

`VP_GIT_HOOKS=0` stops the install's `prepare` script, `vp config`, from writing `core.hooksPath` into the shared git configuration. Set it on every install, and change git configuration in no other way. Phase B's own installs set it already. On macOS, start every test command of this step with `TMPDIR="$(realpath "$TMPDIR")"`: four server tests compare `/var` with `/private/var`.

`check:changed` compares against the merge base with `<main>`, so it covers what the merge brought. It checks the format of the changed files, lints and type-checks the affected packages in one pass, and runs knip and the checks of the dependency patches, the GraphQL operations, the HTML preview assets, the translation catalogs and the marketing site. It also runs the tests beside the changed files, the agent context budget test and React Compiler coverage. A sync merge touches far more files than a feature branch: expect about 15 minutes, nearly all of it the test step, which can run past the default 900-second step limit that `--timeout 3600` raises. A step reported as `TIMEOUT` was killed, not failed. The summary ends with `CI also runs:`, which names the jobs CI would have added. Run each one it names, with every Node and pnpm command again behind `vp env exec --node <node> --package-manager <pm>`:

| Named in `CI also runs:` | Commands                                                                                                                                                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `full test suites`       | The loop below                                                                                                                                                                                                                                                          |
| `build`                  | `vp run build:desktop`, then `node apps/desktop/scripts/verify-preload-bundle.mjs`, `node apps/web/scripts/verify-eager-chunks.ts`, `node apps/web/scripts/verify-built-boot.ts`, `node apps/server/scripts/cli.ts build-exe` and `apps/server/dist-exe/desk --version` |
| `rust`                   | For each `native/*/Cargo.toml`: `cargo fmt --manifest-path <toml> -- --check`, then `cargo test --locked --manifest-path <toml>`                                                                                                                                        |
| `mobile native lint`     | `vp run lint:mobile`                                                                                                                                                                                                                                                    |
| `release smoke`          | `vp run release:smoke`                                                                                                                                                                                                                                                  |

The test suites, the tests in `check:changed` and the `build` commands need Electron and Playwright's Chromium, which CI installs with `vp run --filter @desk/desktop ensure:electron` and `node apps/web/node_modules/playwright/cli.js install --only-shell chromium`. CI's `build` job also opens the built desktop app with `scripts/smoke-desktop-app.ts`. Do not run that on a Mac where someone uses Desk: there it runs on their real Electron profile and keychain.

The root `test` script stops at the first package that fails, so one failure that was already there would hide every package after it. Run the packages one by one instead:

```sh
vp env exec --node <node> --package-manager <pm> sh -c 'for dir in apps/* evals infra/* oxlint-plugin-desk packages/* scripts; do { grep -qs "\"test\":" "$dir/package.json" || [ "$dir" = apps/mobile-nitro ]; } && { vp run --filter "./$dir" test >> ../full-tests.log 2>&1 || echo "FAILED $dir"; }; done'
```

It prints one `FAILED` line per failing package, and `../full-tests.log` holds the output. Its exit status means nothing. The directories are the `packages` globs of `pnpm-workspace.yaml`, without `apps/mobile-nitro/Modules/*`, which has no tests. `apps/mobile-nitro` is named in the loop because its `test` task is defined in `vite.config.ts`, not in `package.json`. The full test suites take about an hour of machine time, most of it the server suite. To finish sooner, leave `apps/server` out of the loop and run its suite at the same time in shards, `vp run --filter ./apps/server test --shard <i>/8`. Each shard keeps about 1.5 cores busy.

Some checks fail on a given machine whatever the merge does, for example a test that needs Linux. To tell a failure the merge caused from one that was already there:

1. Run the failing check again on its own: `vp test run <file> -t "<test name>"` for a test, `vp run check <files>` for lint and type errors (plain `vp lint` fails on the Effect rules), `vp fmt --check <files>`, `vp run knip:check`, `vp run i18n:check`, `vp run html-render:generate --check`, or the command from the table. If it passes, it was load or timing: note it and go on.
2. If it fails again, run the same command at `<main>`: create a worktree with `git worktree add --detach ../desk-compare <main>`, read its pins as in step 2, and run the step-8 install command and then the failing command in it. If the test file does not exist at `<main>`, use `<target>` instead of `<main>`, with the file's upstream path.
3. If the same test or error appears there too, it was already there: list it in the pull request.
4. If it passes there, the merge caused it. Fix it on the sync branch with a port or a fork commit. If the transform caused it, stop and ask for a rule change.

Remove the worktree afterwards with `git worktree remove --force ../desk-compare`.

## 9. Land

Push and open a pull request only when the person who asked for the sync wants that (AGENTS.md, Pull requests). Land the sync branch as a merge commit. A squash or a rebase destroys the ancestry the merge records (FORK.md, Branches and invariants), and the repository allows both. `gh` in a clone of a fork has no default repository and proposes upstream as the base, so name the fork in every `gh` command. Push the mirror together with the sync branch, before the merge:

```sh
git push --atomic origin <mirror>:<mirror> sync/upstream-<target10>
gh pr create --repo upware-ops/desk --base main --head sync/upstream-<target10> --title "chore(sync): bring in upstream <target10>" --body-file <file>
gh pr merge <number> --repo upware-ops/desk --merge --match-head-commit <sync branch head>
```

If git rejects the push, `origin` moved since step 1, for example because someone else pushed a mirror commit: stop and ask. The body file holds the report summary, the drift you handled, the service bindings step 4 found and what you decided, any failures the gate found already there, and the model and harness that did the work. `--head` keeps `gh` from pushing or forking. Actions are disabled for the repository, so no workflow runs on the pull request, and the ruleset on `main` and `<mirror>` blocks only deletion and non-fast-forward updates, so nothing blocks the merge.

Without a pull request, if you may push to `main`:

```sh
git push --atomic origin HEAD:main <mirror>:<mirror>
```

If that push is rejected, run `git fetch origin`. If `origin/<mirror>` moved, stop and ask. Otherwise run `git merge --no-ff origin/main`, gate the new changes, and push again. Never force-push either branch.

## 10. Clean up

From your clone, once `origin/main` contains the merge:

```sh
git fetch origin
git worktree remove --force ../desk-sync
git merge-base --is-ancestor sync/upstream-<target10> origin/main && git branch -D sync/upstream-<target10>
rm -f ../sync-report.json ../full-tests.log
```

`git branch -d` would refuse the branch, because your local `HEAD` does not contain a merge made on GitHub. Keep `../desk-phaseb` for the next sync, or remove it the same way as `../desk-sync`.

## One upstream commit early

Not supported: the tool has no backport command (FORK.md, Backports). Sync to that commit instead, with `--to <full commit id>` in step 3. That brings in every upstream commit before it as well.
