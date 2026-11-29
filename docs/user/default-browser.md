# Use Desk as your default browser

> **Fork notice.** Desk is a fork with no releases, hosted relay, hosted web app or store apps, so steps that depend on them describe upstream's product. To run Desk, see the [install guide](https://github.com/upware-ops/desk/blob/main/docs/user/install.md).

On macOS, you can set the Desk desktop app as your default web browser so links from other apps and local HTML files open directly in Desk.

## Enable

Choose **Desk** in **System Settings → Desktop & Dock → Default web browser** (switch back there anytime).

## How links open

- If the active thread has its browser panel open, the link opens as a new tab there; otherwise Desk opens a new no-project thread with the browser panel maximized so you can ask an agent about the page right away.
- Pull request links for connected projects open in the PR view (when **Open pull requests in Desk** is enabled).
- [Prompt links](./prompt-links.md) to `app.desk.invalid` open as a draft.
