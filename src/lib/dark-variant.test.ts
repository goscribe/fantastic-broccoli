import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { compile } from "tailwindcss";

/**
 * The new UI is light only, but <html> carries .dark on a device set to dark.
 * `dark:` classes used to fire there: the coding practice box was black with
 * near-black text. The rule in globals.css has to leave the new UI out.
 */
test("dark: classes never apply inside the new, light-only UI", async () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const rule = css.match(/^@custom-variant dark .*;$/m)?.[0];
  assert.ok(rule, "globals.css defines the dark variant");
  const { build } = await compile(`${rule}\n@theme { --color-black: #000; }\n@tailwind utilities;`);
  const out = build(["dark:bg-black"]);
  assert.match(out, /:where\(\.dark:not\(\.new-ui\), \.dark:not\(\.new-ui\) \*\)/);
  assert.doesNotMatch(out, /\.dark(?!:not\(\.new-ui\))[ ,)]/);
});
