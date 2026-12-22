import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

import { defineConfig } from "blume";

const DOCS_ROOT = NodePath.resolve(import.meta.dirname, "../../docs/user");

// The sidebar follows the "Documentation index" section of README.md.
function sidebarFromReadme() {
  const readme = NodeFS.readFileSync(NodePath.join(DOCS_ROOT, "README.md"), "utf8");
  const groups: { label: string; items: string[] }[] = [];
  let inIndex = false;
  for (const rawLine of readme.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (/^##\s+Documentation index$/i.test(line)) {
      inIndex = true;
      continue;
    }
    if (!inIndex) continue;
    if (/^##\s/.test(line)) break;
    const heading = /^###\s+(.+)$/.exec(line);
    if (heading?.[1]) {
      groups.push({ label: heading[1], items: [] });
      continue;
    }
    const slug = /^-\s+\[[^\]]+\]\(\.\/([^)#]+)\.md/.exec(line)?.[1];
    if (slug) groups.at(-1)?.items.push(`/${slug}`);
  }
  return ["/", ...groups];
}

export default defineConfig({
  title: "Desk Docs",
  description:
    "How to install, use, and run Desk, the open-source control plane for coding agents.",
  logo: { image: "/logo.svg", text: "Desk", href: "https://desk.invalid" },
  github: { owner: "upware-ops", repo: "desk", dir: "apps/docs" },
  theme: { mode: "dark", toggle: false },
  content: { root: DOCS_ROOT },
  navigation: {
    sidebar: sidebarFromReadme(),
    actions: [{ href: "https://desk.invalid/download", label: "Download" }],
    // The footer lists GitHub as a text link, like desk.invalid.
    repo: false,
  },
  // Mirrors the desk.invalid footer in apps/marketing/src/layouts/Layout.astro.
  footer: {
    copyright: `© ${new Date().getFullYear()} UpWare and T3 Tools Inc. · MIT licensed`,
    links: [
      { label: "GitHub", href: "https://github.com/upware-ops/desk" },
      { label: "Discord", href: "https://discord.desk.invalid" },
      { label: "Download", href: "https://desk.invalid/download" },
      {
        label: "iOS app",
        href: "https://desk.invalid/mobile/ios",
      },
      {
        label: "Android app",
        href: "https://desk.invalid/mobile/android",
      },
      { label: "Terms", href: "https://desk.invalid/terms-of-service" },
      { label: "Privacy", href: "https://desk.invalid/privacy-policy" },
      { label: "Security", href: "https://desk.invalid/security-policy" },
    ],
  },
  ai: { openInChat: false },
  feedback: false,
  // apps/marketing serves the site-wide robots.txt.
  seo: { robots: false },
  // Served from apps/marketing's output at desk.invalid/docs.
  deployment: { site: "https://desk.invalid", base: "/docs" },
});
