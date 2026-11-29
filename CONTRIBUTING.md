# Contributing

Desk is a fork, and most of its code comes from upstream; [FORK.md](FORK.md) explains how those changes arrive. Files that come from upstream are regenerated on every sync, so do not edit one by hand to rename or remove something in it. That kind of change belongs in the fork's transform rules. The [development runbook](docs/operations/00_development.md) covers building and checking a change.

## Prior approval

A pull request that is not a bug fix needs a maintainer's request first; link it. For a bug fix, link the issue that shows the bug, or say why a small fix for an obvious bug needs none.

## Opening a pull request

GitHub treats this repository as a fork of upstream and offers upstream as the base of a new pull request. Check that the base repository is `upware-ops/desk` before you create one, give `gh` `--repo upware-ops/desk`, and never use "Contribute". Name upstream items in plain text, such as "upstream PR 42672", never as `#N`, `owner/repo#N` or a URL, in commits, pull requests and comments. [FORK.md](FORK.md#branches-and-invariants) explains why.

## Vouched features

Desk has no vouched contributors. [.github/VOUCHED.td](.github/VOUCHED.td) lists only the repository owner, because the repository's automation needs at least one entry.

## One problem

A pull request solves one problem and includes every change that fix needs, across contracts, server, clients, tests, and docs. Put independent fixes and cleanup in their own pull requests.

## Verification

Describe the checks you ran and what you saw for the changed behavior; "tests pass" alone is not enough. UI changes need before and after screenshots, uploaded to the pull request rather than committed.

## Models

If an agent did the work, end the pull request description with the model and harness that did it.

## Open PR limit

While the repository variable `PR_LIMITS_ENFORCE` is `true`, [pr-limits.yml](.github/workflows/pr-limits.yml) closes a new pull request from an author without write access who already has 3 open. Otherwise it only logs what it would do.

## Conflict window

Under the same switch, the workflow asks an author without write access to rebase a pull request that conflicts with its base, and closes it if it still conflicts after 7 days with no activity.

## Bans

An account is banned by a `-github:<login> <reason>` line in [.github/VOUCHED.td](.github/VOUCHED.td). [issue-vouch.yml](.github/workflows/issue-vouch.yml) closes a new issue from a banned account, and while `PR_LIMITS_ENFORCE` is `true`, [pr-limits.yml](.github/workflows/pr-limits.yml) closes a new pull request from one. Both leave a comment that links here.

## Closure and reconsideration

A pull request closed for breaking a rule gets a comment that names the rule. To have it reconsidered, fix the problem and comment on it, or open a new pull request that links it.
