import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildPrecacheManifest } from "../tools/generate-precache.mjs";
import { rootDir } from "./helpers.js";

test("precache-manifest.js is up to date (run: npm run precache)", () => {
    const current = readFileSync(new URL("precache-manifest.js", rootDir), "utf8");
    assert.ok(current === buildPrecacheManifest(), "precache-manifest.js is out of date. Run: npm run precache");
});

test("the offline list has the page, the scripts and the data", () => {
    const manifest = buildPrecacheManifest();
    for (const url of ["index.html", "src/scripts/init.js", "src/styles/main.css", "src/data/images.json"]) {
        assert.ok(manifest.includes(`"url":"${url}"`), url);
    }
});
