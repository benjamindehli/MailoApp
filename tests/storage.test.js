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
    getCaughtVariants,
    getCaughtDates,
    isCollected,
    isMastered,
    getCollectionProgress,
    resetCategoryProgress,
    getStoredXp,
    addStoredXp,
    getCollectionProgressText,
    getPlayerStats,
    getCaughtCount
} from "../src/scripts/storage.js";
import { images, filterByType } from "../src/scripts/dataHelpers.js";

const DEFAULT_DATA = {
    version: 1,
    settings: { sound: true, confetti: null },
    scores: {},
    collection: {},
    xp: 0,
    achievements: {}
};

describe("loadStoredData", () => {
    test("gives the defaults when nothing is saved", () => {
        const storage = createFakeStorage();
        assert.deepEqual(loadStoredData(storage), DEFAULT_DATA);
        assert.deepEqual(storage.items, {}, "nothing is written until something is saved");
    });

    test("gives back the data that was saved", () => {
        const data = {
            version: 1,
            settings: { sound: false, confetti: true },
            scores: {
                fylke: {
                    "guess-name": { highScore: 7, longestStreak: 4 },
                    "guess-logo": { highScore: 3, longestStreak: 2 }
                }
            },
            collection: {
                fylke_agder: { "guess-name": "2026-12-01T10:00:00.000Z" },
                fylke_oslo: { "guess-name": "2026-12-01T10:00:00.000Z", "guess-logo": "2026-12-02T10:00:00.000Z" }
            },
            xp: 120,
            achievements: { "first-catch": "2026-12-01T10:00:00.000Z" }
        };
        assert.deepEqual(loadStoredData(createFakeStorage({ mailoapp: JSON.stringify(data) })), data);
    });

    test("gives the defaults when the saved data is not valid JSON", () => {
        assert.deepEqual(loadStoredData(createFakeStorage({ mailoapp: "{not json" })), DEFAULT_DATA);
    });
});

describe("normalizeStoredData", () => {
    test("replaces invalid values with defaults and drops invalid entries", () => {
        const data = normalizeStoredData({
            settings: { mode: "game", sound: "yes", confetti: false },
            scores: { a: 5, b: { "guess-name": { highScore: "3" } } },
            collection: {
                fylke_oslo: { "guess-logo": "2026-12-02T10:00:00.000Z", unknown: "2026-12-01T10:00:00.000Z" },
                fylke_agder: { "guess-name": "not a date", "guess-logo": 5 },
                fylke_viken: {},
                x: ["guess-name"]
            },
            xp: "-5",
            achievements: { "first-catch": "2026-12-01T10:00:00.000Z", "streak-10": "soon", x: 5 }
        });
        assert.deepEqual(data, {
            version: 1,
            settings: { sound: true, confetti: false },
            scores: { b: { "guess-name": { highScore: 3, longestStreak: 0 } } },
            collection: { fylke_oslo: { "guess-logo": "2026-12-02T10:00:00.000Z" } },
            xp: 0,
            achievements: { "first-catch": "2026-12-01T10:00:00.000Z" }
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
        saveStoredSettings({ sound: false });
        assert.equal(getStoredSettings().sound, false);

        saveStoredScores("fylke", "guess-logo", { highScore: 5, longestStreak: 3 });
        assert.deepEqual(getStoredScores("fylke", "guess-logo"), { highScore: 5, longestStreak: 3 });
        assert.deepEqual(getStoredScores("fylke", "guess-name"), { highScore: 0, longestStreak: 0 });

        addToCollection({ type: "fylke", key: "agder" }, "guess-name", new Date("2026-12-20T10:15:00.000Z"));
        addStoredXp(35);

        assert.deepEqual(saved().settings, { ...DEFAULT_DATA.settings, sound: false });
        assert.deepEqual(saved().scores.fylke["guess-logo"], { highScore: 5, longestStreak: 3 });
        assert.deepEqual(saved().collection.fylke_agder, { "guess-name": "2026-12-20T10:15:00.000Z" });
        assert.equal(saved().xp, 35);
    });

    test("a logo is new the first time it is caught, and mastered when caught in both games", () => {
        const image = { type: "fylke", key: "innlandet" };
        assert.equal(isCollected(image), false);

        assert.deepEqual(addToCollection(image, "guess-logo"), { isNew: true, isMastered: false });
        assert.equal(isCollected(image), true);
        assert.equal(isMastered(image), false);

        assert.deepEqual(addToCollection(image, "guess-logo"), { isNew: false, isMastered: false }, "same game again");

        assert.deepEqual(addToCollection(image, "guess-name"), { isNew: false, isMastered: true });
        assert.equal(isMastered(image), true);
        assert.deepEqual(getCaughtVariants(image), ["guess-name", "guess-logo"]);

        assert.deepEqual(addToCollection(image, "guess-name"), { isNew: false, isMastered: false }, "already mastered");
    });

    test("XP adds up", () => {
        const before = getStoredXp();
        addStoredXp(10);
        addStoredXp(25);
        assert.equal(getStoredXp(), before + 35);
    });

    test("invalid settings are not saved", () => {
        saveStoredSettings({ confetti: "lots" });
        assert.equal(getStoredSettings().confetti, null);
    });

    test("resetting a category removes its records and collected logos, and nothing else", () => {
        saveStoredScores("fylke", "guess-name", { highScore: 5, longestStreak: 3 });
        saveStoredScores("kommune", "guess-name", { highScore: 9, longestStreak: 9 });
        addToCollection({ type: "fylke", key: "oslo" }, "guess-name");
        addToCollection({ type: "fylke", key: "oslo" }, "guess-logo");
        addToCollection({ type: "kommune", key: "bergen" }, "guess-name");
        assert.deepEqual(getCollectionProgress("fylke"), { collected: 3, mastered: 2, total: 15 });
        const xp = getStoredXp();

        resetCategoryProgress("fylke");

        assert.deepEqual(getStoredScores("fylke", "guess-name"), { highScore: 0, longestStreak: 0 });
        assert.deepEqual(getCollectionProgress("fylke"), { collected: 0, mastered: 0, total: 15 });
        assert.deepEqual(getStoredScores("kommune", "guess-name"), { highScore: 9, longestStreak: 9 });
        assert.equal(getCollectionProgress("kommune").collected, 1);
        assert.deepEqual(Object.keys(saved().collection), ["kommune_bergen"]);
        assert.equal(getStoredXp(), xp, "XP belongs to the player, not the category");
    });

    test("counts the logos caught in each game", () => {
        resetCategoryProgress("fylke");
        addToCollection({ type: "fylke", key: "oslo" }, "guess-name");
        addToCollection({ type: "fylke", key: "oslo" }, "guess-logo");
        addToCollection({ type: "fylke", key: "agder" }, "guess-name");
        assert.equal(getCaughtCount("fylke", "guess-name"), 2);
        assert.equal(getCaughtCount("fylke", "guess-logo"), 1);
        assert.equal(getCaughtCount("kommune", "guess-logo"), 0);
    });

    test("the player's stats add up all categories", () => {
        resetCategoryProgress("fylke");
        resetCategoryProgress("kommune");
        saveStoredScores("fylke", "guess-name", { highScore: 4, longestStreak: 7 });
        saveStoredScores("kommune", "guess-logo", { highScore: 9, longestStreak: 12 });
        addToCollection({ type: "fylke", key: "oslo" }, "guess-name");
        addToCollection({ type: "fylke", key: "oslo" }, "guess-logo");
        addToCollection({ type: "kommune", key: "bergen" }, "guess-logo");

        const stats = getPlayerStats();
        assert.equal(stats.collected, 2);
        assert.equal(stats.mastered, 1);
        assert.equal(stats.total, images.length);
        assert.equal(stats.longestStreak, 12);
    });

    test("the progress text counts collected and mastered logos", () => {
        resetCategoryProgress("fylke");
        const [first, second, ...rest] = filterByType(images, "fylke");
        assert.equal(getCollectionProgressText("fylke"), "★ 0 av 15 samlet");

        addToCollection(first, "guess-name");
        assert.equal(getCollectionProgressText("fylke"), "★ 1 av 15 samlet");

        addToCollection(first, "guess-logo");
        addToCollection(second, "guess-logo");
        assert.equal(getCollectionProgressText("fylke"), "★ 2 av 15 samlet · 1\u00a0mestret");

        rest.forEach((image) => addToCollection(image, "guess-name"));
        assert.equal(getCollectionProgressText("fylke"), "★ Alle 15 samlet · 1\u00a0mestret");

        [second, ...rest].forEach((image) => addToCollection(image, "guess-name"));
        rest.forEach((image) => addToCollection(image, "guess-logo"));
        assert.equal(getCollectionProgressText("fylke"), "★★ Alle 15 mestret!");
    });

    test("remembers when a logo was first caught in each game", () => {
        resetCategoryProgress("fylke");
        const image = { type: "fylke", key: "rogaland" };
        assert.deepEqual(getCaughtDates(image), {});

        addToCollection(image, "guess-logo", new Date("2026-12-01T10:00:00.000Z"));
        addToCollection(image, "guess-logo", new Date("2026-12-05T10:00:00.000Z"));
        addToCollection(image, "guess-name", new Date("2026-12-03T10:00:00.000Z"));

        assert.deepEqual(getCaughtDates(image), {
            "guess-name": new Date("2026-12-03T10:00:00.000Z"),
            "guess-logo": new Date("2026-12-01T10:00:00.000Z")
        });
        assert.deepEqual(getCaughtVariants(image), ["guess-name", "guess-logo"], "in the same order as the games");
    });
});
