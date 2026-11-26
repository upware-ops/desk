# Triage an issue

> **Fork notice.** Desk is a fork with no releases, hosted relay, hosted web app or store apps, so steps that depend on them describe upstream's product. To run Desk, see the [install guide](https://github.com/upware-ops/desk/blob/main/docs/user/install.md).

Let your own coding agent investigate a Desk problem—reading local logs/state, inspecting the source for your installed version, checking known issues, and helping draft a GitHub issue. The agent always asks before applying fixes or posting anything.

## In the app

Open the command palette (`Cmd/Ctrl+K`) and run **Triage an issue**. A no-project thread opens on the active machine with the triage playbook attached—pick any provider, describe the problem, and send.

## In a terminal

If the app won't start or in-app triage fails, run:

```sh
npx @upware/desk triage
# Or choose a specific CLI agent and model:
npx @upware/desk triage --agent codex --model <model-id>
npx @upware/desk triage --agent antigravity
```

Supports Claude Code, Codex, and standalone Antigravity (`agy` on `PATH` with its own sign-in; Desk's managed ACP runtime does not include the standalone terminal CLI).
