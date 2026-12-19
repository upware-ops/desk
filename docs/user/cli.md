# CLI reference (`desk`)

> **Fork notice.** Desk is a fork with no releases, hosted relay, hosted web app or store apps, so steps that depend on them describe upstream's product. To run Desk, see the [install guide](https://github.com/upware-ops/desk/blob/main/docs/user/install.md).

The `desk` command runs and manages Desk servers, background services, remote access, threads, workflows, and diagnostics. Run `desk --help` or `desk <command> --help` for full flags.

See [Install Desk](./install.md#command-line) for installation (`curl -fsSL https://desk.invalid/install.sh | sh`, `irm https://desk.invalid/install.ps1 | iex`, or `npx @upware/desk@latest`).

## Running and connecting

| Command                      | Description                                                                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `desk [path]` / `desk start` | Start a foreground server and open the web app (optionally in a project directory).                                                |
| `desk serve`                 | Start the server without opening a browser (`--lan`, `--tailscale-serve`, `--host`, `--port`, `--base-dir`).                       |
| `desk app [path]`            | Open a directory as a project/thread in the running desktop app.                                                                   |
| `desk up`                    | Interactive setup for remote access (Desk Connect and/or LAN) plus background service (`--connect`, `--lan`, `--no-lan`, `--yes`). |
| `desk connect`               | Manage Desk Connect (`desk connect`, `--for <email>`, `request`, `status`, `login`, `logout`, `link`, `unlink`).                   |
| `desk status`                | Show how other devices can reach this host (`--json`).                                                                             |
| `desk pair`                  | Generate a one-time pairing URL / QR code (`--tailscale`, `--scope <scope>`).                                                      |

## Background service and updates

| Command                 | Description                                                                                                                                         |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `desk service`          | Manage the background service (`install`, `status`, `restart`, `uninstall`, `protect [--undo]`). See [Background service](./background-service.md). |
| `desk update [version]` | Update `desk` and the service (`--channel nightly`, `--allow-downgrade`, `--yes`).                                                                  |
| `desk install`          | Install this version as the `desk` command. To install the background service, run `desk service install`.                                          |
| `desk uninstall`        | Remove the launcher, background service, and downloaded versions (keeps `~/.desk/userdata` and `service.env`).                                      |

## Threads, projects, and workflows

| Command         | Description                                                                                                                                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `desk thread`   | Script threads on the host (`start`, `send`, `show`, `configure`, `list`; supports `--wait`, `--json`, `--worktree`, `--provider`, `--model`, `--option`). See [Host scripts](./outside-agents.md#host-scripts-desk-thread). |
| `desk project`  | Manage projects on the host (e.g. `desk project add <path> --track <folder>`).                                                                                                                                               |
| `desk workflow` | Start and steer durable workflows (`start`, `list`, `show`, `resume`, `cancel`, `questions`, `signal`, `withdraw`, `hooks`, `store`). See [Workflows](./workflows.md).                                                       |

## Environments, auth, themes, and policy

| Command            | Description                                                                                                                                                                             |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `desk environment` | Name this environment on every device (`desk environment name "Big Box"`, `--reset`), or link peer environments (`link <addr> --pairing-code <code> --access <mode>`, `--from <file>`). |
| `desk auth`        | Manage pairing codes, sessions, and Desk Connect device approvals (`pairing create`, `session list/revoke/issue`, `connect-device list/approve/revoke`).                                |
| `desk theme`       | Manage server-published themes (`set <id>`, `clear`, `show`). See [Appearance](./appearance.md#environment-themes).                                                                     |
| `desk policy`      | Validate, inspect, and generate MDM/GPO templates for [managed policies](./managed-policy.md) (`check`, `show`, `settings`, `templates`).                                               |

## Diagnostics and maintenance

| Command              | Description                                                                                                |
| -------------------- | ---------------------------------------------------------------------------------------------------------- |
| `desk doctor`        | Inspect database size and reclaim disk space (`--dry-run`, `--fix`); names a settings file it cannot read. |
| `desk browser setup` | One-time Linux host setup (AppArmor sandbox profile, libraries, fonts) for the headless preview browser.   |
| `desk browser open`  | Open a URL in the thread's built-in browser or the default browser; Linux terminals use it as `BROWSER`.   |
| `desk trace summary` | Summarize local server trace latency and errors (`--since 30m`, `--limit 50`).                             |
| `desk triage`        | Launch Claude Code, Codex, or Antigravity in your terminal with the Desk triage playbook.                  |
| `desk feedback`      | Send or inspect agent feedback reports (`list [--json]`, `--kind`, `--subject`, `--expected`, `--actual`). |
