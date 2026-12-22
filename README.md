# Desk

Desk is a desktop, web, and mobile app for the coding agents you already use, such as Claude Code, Codex, OpenCode, and Grok Build. A Desk server runs the agents on your machine, and every client connected to it shows the same threads.

Desk is an unofficial fork based on the T3 Code source code. It is not affiliated with, endorsed by, or maintained by T3 Tools, Inc.

## Status

Desk has no packaged releases and no hosted services. To use it, build it from source. Install Vite+ as described in the [development runbook](docs/operations/00_development.md#first-checkout), then run:

```sh
git clone https://github.com/upware-ops/desk.git
cd desk
vp i
vp run dev
```

Open the pairing URL that `vp run dev` prints. To build an unsigned desktop app into `release/`, run `vp run dist:desktop:dmg`, `vp run dist:desktop:linux`, or `vp run dist:desktop:win`. [Install Desk](docs/user/install.md) has the details.

[FORK.md](FORK.md) explains how upstream changes arrive.

## License

The source code is licensed under the [MIT License](LICENSE). See [TRADEMARK.md](TRADEMARK.md) for names and marks.
