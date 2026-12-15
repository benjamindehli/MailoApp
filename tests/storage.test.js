import { test, describe, before } from "node:test";
import assert from "node:assert/strict";
import { createFakeStorage, loadTestData } from "./helpers.js";
import {
    loadStoredData,
    normalizeStoredData,
    getStoredSettings,
    saveStoredSettings,
    getStoredScores,
    saveStoredScores,
    addToCollection,
    getCollectionProgress,
    resetCategoryProgress
} from "../src/scripts/storage.js";

const DEFAULT_DATA = {
    version: 1,
    settings: { mode: "training", gameVariant: "guess-name", sound: true, confetti: null },
    scores: {},
    collection: []
};

describe("loadStoredData", () => {
    test("gives the defaults when nothing is saved", () => {
        const storage = createFakeStorage();
        assert.deepEqual(loadStoredData(storage), DEFAULT_DATA);
        assert.deepEqual(storage.items, {}, "nothing is written until something is saved");
    });

    test("moves data from the keys used before version 1 into one object", () => {
        const storage = createFakeStorage({
            "mailoapp-scores": JSON.stringify({
                fylke: { highScore: 7, longestStreak: 4 },
                "fylke/guess-logo": { highScore: 3, longestStreak: 2 }
            }),
            "mailoapp-mode": "game",
            "mailoapp-game-variant": "guess-logo",
            "mailoapp-sound": "off",
            "mailoapp-confetti": "on",
            "mailoapp-collection": JSON.stringify(["fylke_agder"]),
            "another-app": "keep"
        });
        const expected = {
            version: 1,
            settings: { mode: "game", gameVariant: "guess-logo", sound: false, confetti: true },
            scores: {
                fylke: {
                    "guess-name": { highScore: 7, longestStreak: 4 },
                    "guess-logo": { highScore: 3, longestStreak: 2 }
                }
            },
            collection: ["fylke_agder"]
        };
        assert.deepEqual(loadStoredData(storage), expected);
        assert.deepEqual(Object.keys(storage.items).sort(), ["another-app", "mailoapp"]);
        assert.deepEqual(JSON.parse(storage.items.mailoapp), expected);
        assert.deepEqual(loadStoredData(storage), expected, "loading again gives the same data");
    });

    test("keeps the old keys if the new object can not be saved", () => {
        const storage = createFakeStorage({ "mailoapp-mode": "game" });
        storage.setItem = () => {
            throw new Error("QuotaExceededError");
        };
        assert.throws(() => loadStoredData(storage));
        assert.equal(storage.items["mailoapp-mode"], "game");
    });

    test("gives the defaults when the saved data is not valid JSON", () => {
        assert.deepEqual(loadStoredData(createFakeStorage({ mailoapp: "{not json" })), DEFAULT_DATA);
    });
});

describe("normalizeStoredData", () => {
    test("replaces invalid values with defaults and drops invalid entries", () => {
        const data = normalizeStoredData({
            settings: { mode: "unknown", gameVariant: "guess-logo", sound: "yes", confetti: false },
            scores: { a: 5, b: { "guess-name": { highScore: "3" } } },
            collection: [1, "fylke_oslo", null]
        });
        assert.deepEqual(data, {
            version: 1,
            settings: { mode: "training", gameVariant: "guess-logo", sound: true, confetti: false },
            scores: { b: { "guess-name": { highScore: 3, longestStreak: 0 } } },
            collection: ["fylke_oslo"]
        });
    });
});

// storage.js reads localStorage once and keeps the data in memory, so these tests share their data
describe("saving with localStorage", () => {
    before(async () => {
        await loadTestData();
        globalThis.localStorage = createFakeStorage();
    });

    const saved = () => JSON.parse(globalThis.localStorage.getItem("mailoapp"));

    test("settings, records and the collection are saved in the one object", () => {
        saveStoredSettings({ mode: "game", sound: false });
        assert.equal(getStoredSettings().mode, "game");
        assert.equal(getStoredSettings().sound, false);

        saveStoredScores("fylke", "guess-logo", { highScore: 5, longestStreak: 3 });
        assert.deepEqual(getStoredScores("fylke", "guess-logo"), { highScore: 5, longestStreak: 3 });
        assert.deepEqual(getStoredScores("fylke", "guess-name"), { highScore: 0, longestStreak: 0 });

        assert.equal(addToCollection({ type: "fylke", key: "agder" }), true);
        assert.equal(addToCollection({ type: "fylke", key: "agder" }), false, "already collected");

        assert.deepEqual(saved().settings, { ...DEFAULT_DATA.settings, mode: "game", sound: false });
        assert.deepEqual(saved().scores.fylke["guess-logo"], { highScore: 5, longestStreak: 3 });
        assert.ok(saved().collection.includes("fylke_agder"));
    });

    test("invalid settings are not saved", () => {
        saveStoredSettings({ mode: "unknown" });
        assert.notEqual(getStoredSettings().mode, "unknown");
    });

    test("resetting a category removes its records and collected logos, and nothing else", () => {
        saveStoredScores("fylke", "guess-name", { highScore: 5, longestStreak: 3 });
        saveStoredScores("kommune", "guess-name", { highScore: 9, longestStreak: 9 });
        addToCollection({ type: "fylke", key: "oslo" });
        addToCollection({ type: "kommune", key: "bergen" });

        resetCategoryProgress("fylke");

        assert.deepEqual(getStoredScores("fylke", "guess-name"), { highScore: 0, longestStreak: 0 });
        assert.equal(getCollectionProgress("fylke").collected, 0);
        assert.deepEqual(getStoredScores("kommune", "guess-name"), { highScore: 9, longestStreak: 9 });
        assert.equal(getCollectionProgress("kommune").collected, 1);
        assert.deepEqual(saved().collection, ["kommune_bergen"]);
    });
});
