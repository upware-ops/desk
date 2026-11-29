# Install Desk

Desk has no packaged releases, installers, or app store listings. Build it from
source on the machine where your agents will run. You need git and
[Vite+](../operations/00_development.md#first-checkout), which provides the
Node version Desk needs.

## Command line

```bash
git clone https://github.com/upware-ops/desk.git
cd desk && vp i && vp run build:desktop
node apps/server/dist/bin.mjs
```

This starts a Desk server and opens the web app. `node apps/server/dist/bin.mjs`
is the `desk` command, so it takes the same arguments: `serve` starts the server
without a browser, and `--help` prints the full reference. To update, run
`git pull` and build again.

### Intel Macs

Intel Macs build and run Desk the same way.

## Desktop app

To build an unsigned desktop app into `release/`, run the command for your
platform from the repository root:

```bash
vp run dist:desktop:dmg
vp run dist:desktop:linux
vp run dist:desktop:win
```

The [development runbook](../operations/00_development.md#desktop-artifacts)
lists what each platform needs installed first.

### The `desk` command

The desktop app includes the `desk` command-line tool. A new install sets it up
on first launch; after an update, or any time, choose **Install** next to
**desk command** in **Settings → About**. On macOS and Linux it adds a
`desk` link in `~/.local/bin` (or `~/bin`); on Windows it adds the app's command
folder to your `PATH`. Open a new terminal afterwards. If the folder is not on
your `PATH`, **Add to PATH** on the Welcome page or in **Settings → About** adds
one line to your shell's startup file.

## Mobile app

There is no released mobile app. To build one, follow the
[mobile guide](../../apps/mobile/README.md). The phone connects to a Desk server
on another machine; see [remote access](./remote-access.md).

## Providers

Desk needs at least one coding agent installed and signed in on the machine
that runs the server, even when you connect from a phone or another computer.
Then open **Settings → Providers**, select the environment, and enable the
provider.

| Provider                                  | Sign in on the server's machine                                     |
| ----------------------------------------- | ------------------------------------------------------------------- |
| [Codex](./providers-codex.md)             | Connect with ChatGPT in its provider settings, or run `codex login` |
| [Claude](./providers-claude.md)           | Install Claude Code, then run `claude auth login`                   |
| [Cursor](./cursor.md)                     | Sign in from its provider settings                                  |
| [Grok Build](./providers-grok.md)         | Install the Grok Build CLI, then run `grok login`                   |
| [Kiro](./providers-kiro.md)               | Install the Kiro CLI, then run `kiro-cli login`                     |
| [OpenCode](./providers-opencode.md)       | Install OpenCode, then run `opencode auth login`                    |
| [Antigravity](./providers-antigravity.md) | Install its runtime and sign in from its provider settings          |
| [Pi](./providers-pi.md)                   | Install Pi, then run `pi` and `/login`                              |
| [Muse Code](./providers-muse.md)          | Install Muse Code, then run `muse login`                            |
| [fx](./providers-fx.md)                   | Install fx, then run `fx login`                                     |
| [ACP Registry agents](./providers-acp.md) | **Settings → Providers → Add provider → Show more**                 |

Provider CLIs must be on the server's `PATH`. If Desk cannot find one, set its
**Binary path** in the provider settings. Add another provider instance for a
separate account or configuration; each instance can have its own environment
variables, such as API keys or a custom base URL.

### Provider check timeouts

If a provider works in its CLI but Desk reports a timeout while checking it,
allow more time in the server's environment, then restart the server. For
example, give Codex and Claude readiness checks 60 seconds:

```bash
DESK_CODEX_PROBE_TIMEOUT_MS=60000 DESK_CLAUDE_PROBE_TIMEOUT_MS=60000 desk serve
```

Each provider has its own variable, `DESK_<PROVIDER>_PROBE_TIMEOUT_MS`, where
`<PROVIDER>` is `CODEX`, `CLAUDE`, `CURSOR`, `ANTIGRAVITY`, `GROK`, `KIRO`,
`FX`, `PI`, `MUSE`, `OPENCODE`, or `ACP_REGISTRY`. Values are whole milliseconds
up to 2147483647; a value no longer than the default is ignored. Provider
instances can also set their own overrides in **Settings → Providers**.
