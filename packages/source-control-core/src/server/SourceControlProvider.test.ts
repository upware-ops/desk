import { assert, it } from "@effect/vitest";

import {
  repositoryPathFromRemoteUrl,
  transportSafeSourceControlErrorValue,
} from "./SourceControlProvider.ts";

it("removes URL credentials, query parameters, and fragments from error transport values", () => {
  assert.strictEqual(
    transportSafeSourceControlErrorValue(
      "https://user:secret@example.test/org/repo/pull/42?token=secret#discussion",
    ),
    "https://example.test/org/repo/pull/42",
  );
});

it.each([
  ["git@github.com:UpWare/desk.git", "UpWare/desk"],
  ["github.com:UpWare/desk.git", "UpWare/desk"],
  ["gitlab.com:UpWare/platform/desk", "UpWare/platform/desk"],
  ["https://github.com/UpWare/desk.git", "UpWare/desk"],
  ["https://github.com/UpWare/desk.git?view=compact", "UpWare/desk"],
  ["https://github.com/UpWare/desk.git#section", "UpWare/desk"],
  ["C:/repos/desk", null],
])("reads the repository path of %s", (remoteUrl, expected) => {
  assert.strictEqual(repositoryPathFromRemoteUrl(remoteUrl), expected);
});
