import { test, describe, before } from "node:test";
import assert from "node:assert/strict";
import { createFakeStorage, loadTestData } from "./helpers.js";
import {
    loadStoredData,
    normalizeStoredData,
    flushStoredData,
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
    matchesCollectionFilter,
    getPlayerStats,
    addPlayedGame,
    saveFlawlessScoreIfImproved,
    requestPersistentStorage,
    createBackup,
    readBackup,
    restoreBackup,
    getRestoreCount
} from "../src/scripts/storage.js";
import { images, filterByType } from "../src/scripts/dataHelpers.js";

const DEFAULT_DATA = {
    version: 1,
    settings: { sound: true, confetti: null, vibration: true },
    scores: {},
    collection: {},
    xp: 0,
    achievements: {},
    stats: { gamesPlayed: 0, bestFlawlessScore: 0 }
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
            settings: { sound: false, confetti: true, vibration: false },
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
            achievements: { "first-catch": "2026-12-01T10:00:00.000Z" },
            stats: { gamesPlayed: 12, bestFlawlessScore: 9 }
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
            settings: { mode: "game", sound: "yes", confetti: false, vibration: 1 },
            scores: { a: 5, b: { "guess-name": { highScore: "3" } } },
            collection: {
                fylke_oslo: { "guess-logo": "2026-12-02T10:00:00.000Z", unknown: "2026-12-01T10:00:00.000Z" },
                fylke_agder: { "guess-name": "not a date", "guess-logo": 5 },
                fylke_viken: {},
                x: ["guess-name"]
            },
            xp: "-5",
            achievements: { "first-catch": "2026-12-01T10:00:00.000Z", "streak-10": "soon", x: 5 },
            stats: { gamesPlayed: "4.5", bestFlawlessScore: -2 }
        });
        assert.deepEqual(data, {
            version: 1,
            settings: { sound: true, confetti: false, vibration: true },
            scores: { b: { "guess-name": { highScore: 3, longestStreak: 0 } } },
            collection: { fylke_oslo: { "guess-logo": "2026-12-02T10:00:00.000Z" } },
            xp: 0,
            achievements: { "first-catch": "2026-12-01T10:00:00.000Z" },
            stats: { gamesPlayed: 4, bestFlawlessScore: 0 }
        });
    });
});

// storage.js reads localStorage once and keeps the data in memory, so these tests share their data
describe("saving with localStorage", () => {
    before(async () => {
        await loadTestData();
        globalThis.localStorage = createFakeStorage();
    });

    const saved = () => {
        flushStoredData();
        return JSON.parse(globalThis.localStorage.getItem("mailoapp"));
    };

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
        assert.deepEqual(getCollectionProgress("fylke"), {
            collected: 3,
            mastered: 2,
            total: 15,
            caught: { "guess-name": 3, "guess-logo": 2 }
        });
        const xp = getStoredXp();

        resetCategoryProgress("fylke");

        assert.deepEqual(getStoredScores("fylke", "guess-name"), { highScore: 0, longestStreak: 0 });
        assert.deepEqual(getCollectionProgress("fylke"), {
            collected: 0,
            mastered: 0,
            total: 15,
            caught: { "guess-name": 0, "guess-logo": 0 }
        });
        assert.deepEqual(getStoredScores("kommune", "guess-name"), { highScore: 9, longestStreak: 9 });
        assert.equal(getCollectionProgress("kommune").collected, 1);
        assert.deepEqual(Object.keys(saved().collection), ["kommune_bergen"]);
        assert.equal(getStoredXp(), xp, "XP belongs to the player, not the category");
    });

    test("the filters in Samling pick the missing and mastered logos", () => {
        resetCategoryProgress("fylke");
        const [both, nameOnly, none] = filterByType(images, "fylke");
        addToCollection(both, "guess-name");
        addToCollection(both, "guess-logo");
        addToCollection(nameOnly, "guess-name");
        const matching = (filter) =>
            [both, nameOnly, none].filter((image) => matchesCollectionFilter(image, filter)).map(({ key }) => key);

        assert.deepEqual(matching("all"), [both.key, nameOnly.key, none.key]);
        assert.deepEqual(matching("missing-guess-name"), [none.key]);
        assert.deepEqual(matching("missing-guess-logo"), [nameOnly.key, none.key]);
        assert.deepEqual(matching("mastered"), [both.key]);
    });

    test("counts the logos caught in each game", () => {
        resetCategoryProgress("fylke");
        addToCollection({ type: "fylke", key: "oslo" }, "guess-name");
        addToCollection({ type: "fylke", key: "oslo" }, "guess-logo");
        addToCollection({ type: "fylke", key: "agder" }, "guess-name");
        assert.deepEqual(getCollectionProgress("fylke").caught, { "guess-name": 2, "guess-logo": 1 });
        assert.equal(getCollectionProgress("kommune").caught["guess-logo"], 0);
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
        assert.equal(stats.bestScore, 9);
    });

    test("the games played and the best score before a wrong answer are saved", () => {
        addPlayedGame();
        addPlayedGame();
        saveFlawlessScoreIfImproved(8);
        saveFlawlessScoreIfImproved(5);
        assert.equal(getPlayerStats().gamesPlayed, 2);
        assert.equal(getPlayerStats().bestFlawlessScore, 8);
        assert.deepEqual(saved().stats, { gamesPlayed: 2, bestFlawlessScore: 8 });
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

    test("a backup brings back all the saved data", () => {
        addToCollection({ type: "fylke", key: "agder" }, "guess-name", new Date("2026-12-20T10:15:00.000Z"));
        const backupText = createBackup(new Date("2026-12-21T09:00:00.000Z"));
        const before = saved();

        resetCategoryProgress("fylke");
        addStoredXp(100);
        const restoreCountBefore = getRestoreCount();

        const backup = readBackup(backupText);
        assert.deepEqual(backup.savedAt, new Date("2026-12-21T09:00:00.000Z"));
        restoreBackup(backup.data);
        assert.deepEqual(saved(), before);
        assert.equal(isCollected({ type: "fylke", key: "agder" }), true);
        assert.equal(getRestoreCount(), restoreCountBefore + 1, "so Samling draws its grid again");
    });

    // Last, since the logo and the score it saves would change the counts in the tests above
    test("changes made together are saved once, by themselves", async () => {
        flushStoredData();
        const storage = globalThis.localStorage;
        let writes = 0;
        const setItem = storage.setItem;
        storage.setItem = function (...args) {
            writes++;
            return setItem.apply(this, args);
        };
        try {
            addToCollection({ type: "fylke", key: "vestland" }, "guess-name");
            addStoredXp(10);
            saveFlawlessScoreIfImproved(1000);
            assert.equal(writes, 0, "not saved in the middle of the changes");

            await Promise.resolve();
            assert.equal(writes, 1);
            const stored = JSON.parse(storage.getItem("mailoapp"));
            assert.ok(stored.collection.fylke_vestland);
            assert.equal(stored.stats.bestFlawlessScore, 1000);
        } finally {
            storage.setItem = setItem;
        }
    });
});

describe("readBackup", () => {
    test("leaves out what is not valid, as when loading", () => {
        const text = JSON.stringify({ app: "mailoapp", version: 1, xp: -5, collection: { fylke_agder: "x" } });
        const { data, savedAt } = readBackup(text);
        assert.deepEqual(data, { ...DEFAULT_DATA, xp: 0 });
        assert.equal(savedAt, null);
    });

    test("does not take other files for a backup", () => {
        assert.deepEqual(readBackup("not json"), { error: "invalid" });
        assert.deepEqual(readBackup("[]"), { error: "invalid" });
        assert.deepEqual(readBackup(JSON.stringify({ version: 1, xp: 5 })), { error: "invalid" }, "no app mark");
        assert.deepEqual(readBackup(JSON.stringify({ app: "mailoapp" })), { error: "invalid" }, "no version");
    });

    test("does not read a backup from a newer version of the app", () => {
        assert.deepEqual(readBackup(JSON.stringify({ app: "mailoapp", version: 2 })), { error: "newer" });
    });
});

describe("requestPersistentStorage", () => {
    // Runs the function with a fake navigator.storage, and returns how many times persist() was called
    async function countPersistCalls(storage) {
        const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
        let calls = 0;
        const fakeStorage = storage && { ...storage, persist: async () => { calls++; return storage.persist(); } };
        Object.defineProperty(globalThis, "navigator", { value: { storage: fakeStorage }, configurable: true });
        try {
            await requestPersistentStorage();
        } finally {
            Object.defineProperty(globalThis, "navigator", original);
        }
        return calls;
    }

    test("asks when the data is not kept yet", async () => {
        assert.equal(await countPersistCalls({ persisted: async () => false, persist: async () => true }), 1);
    });

    test("does not ask again when the data is already kept", async () => {
        assert.equal(await countPersistCalls({ persisted: async () => true, persist: async () => true }), 0);
    });

    test("does nothing in browsers without the Storage API", async () => {
        assert.equal(await countPersistCalls(undefined), 0);
    });

    test("does not fail when the browser refuses", async () => {
        const refusing = { persisted: async () => false, persist: async () => { throw new Error("Not allowed"); } };
        assert.equal(await countPersistCalls(refusing), 1);
    });
});
