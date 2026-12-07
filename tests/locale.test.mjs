import assert from "node:assert/strict";
import test from "node:test";
import { resolveLocale } from "../app/ball/locale.ts";

test("prefers the first supported browser language", () => {
  assert.equal(resolveLocale(null, ["fr-FR", "uk-UA", "en-US"]), "uk");
  assert.equal(resolveLocale(null, ["en-GB", "uk"]), "en");
  assert.equal(resolveLocale(null, [], "uk-UA"), "uk");
  assert.equal(resolveLocale(null, ["de-DE"], "uk-UA"), "en");
  assert.equal(resolveLocale("en", ["uk-UA"]), "en");
});
