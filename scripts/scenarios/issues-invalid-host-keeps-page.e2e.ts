import { expect } from "e2e";

import { test, WEB } from "./desk.ts";

test("An invalid host filter keeps the Issues page open", WEB, async ({ desk, app, browser }) => {
  await desk.project("demo");
  await desk.open("/issues?host=true");

  await app.screenshot("issues-invalid-host");
  await expect(browser.locator("h1")).toHaveText("Issues");
});
