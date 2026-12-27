import test from "node:test";
import assert from "node:assert/strict";
import { languages, translationKeys, translationMaps } from "../client/src/i18n.js";

test("provides all thirteen requested languages", () => {
  assert.equal(languages.length,13);
  assert.deepEqual(languages.map(([code])=>code),["en","hi","ur","bn","mr","gu","pa","ta","te","kn","ml","or","as"]);
});

test("every core interface label is present in every language", () => {
  for (const [code] of languages) {
    assert.ok(translationMaps[code], "Missing language dictionary: " + code);
    for (const key of translationKeys) {
      assert.ok(typeof translationMaps[code][key] === "string" && translationMaps[code][key].length > 0,
        "Missing translation for " + code + ":" + key);
    }
  }
});
