import { expect } from "e2e";

import { test, WEB } from "./desk.ts";

test(
  "A seeded thread opens by its link and shows its history",
  WEB,
  async ({ desk, app, screen }) => {
    const project = await desk.project("demo");
    const thread = await desk.thread({
      project,
      title: "Earlier work",
      messages: ["first", "second"],
    });
    await desk.open(thread);

    await expect(screen.getByText("second fixture turn complete", { exact: false })).toBeVisible();
    await app.screenshot("thread");
  },
);
