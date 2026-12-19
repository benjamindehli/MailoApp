import { test, describe, before } from "node:test";
import assert from "node:assert/strict";
import { createFakeStorage, loadTestData } from "./helpers.js";
import { images, filterByType } from "../src/scripts/dataHelpers.js";
import {
    ACHIEVEMENTS,
    getAchievementProgress,
    getNewlyReachedAchievements,
    unlockReachedAchievements
} from "../src/scripts/achievements.js";
import { addToCollection, getStoredXp, addStoredXp, getUnlockedAchievements } from "../src/scripts/storage.js";

const NO_PROGRESS = {
    collected: 0,
    mastered: 0,
    longestStreak: 0,
    level: 1,
    categoriesCollected: 0,
    categoriesMastered: 0
};

describe("the list of achievements", () => {
    test("every achievement has a unique id, a known stat, a target and XP", () => {
        const ids = ACHIEVEMENTS.map(({ id }) => id);
        assert.equal(new Set(ids).size, ids.length);
        for (const achievement of ACHIEVEMENTS) {
            assert.ok(achievement.stat in NO_PROGRESS, achievement.id);
            assert.ok(achievement.target > 0, achievement.id);
            assert.ok(achievement.xp > 0, achievement.id);
            assert.ok(achievement.title && achievement.description, achievement.id);
        }
    });

    test("nothing is reached before playing", () => {
        assert.deepEqual(getNewlyReachedAchievements(NO_PROGRESS, []), []);
    });
});

describe("reaching achievements", () => {
    const ids = (achievements) => achievements.map(({ id }) => id);

    test("an achievement is reached when its stat gets to the target", () => {
        const stats = { ...NO_PROGRESS, collected: 50, longestStreak: 9 };
        assert.deepEqual(ids(getNewlyReachedAchievements(stats, [])), ["first-catch", "collected-50"]);
    });

    test("unlocked achievements are not reached again", () => {
        const stats = { ...NO_PROGRESS, collected: 50 };
        assert.deepEqual(ids(getNewlyReachedAchievements(stats, ["first-catch"])), ["collected-50"]);
    });

    test("progress counts up to the target and stops there", () => {
        const achievement = ACHIEVEMENTS.find(({ id }) => id === "collected-50");
        assert.deepEqual(getAchievementProgress(achievement, { ...NO_PROGRESS, collected: 37 }), {
            current: 37,
            target: 50
        });
        assert.deepEqual(getAchievementProgress(achievement, { ...NO_PROGRESS, collected: 80 }), {
            current: 50,
            target: 50
        });
    });
});

// storage.js keeps the data in memory, so these tests share their data
describe("unlocking with saved data", () => {
    before(async () => {
        await loadTestData();
        globalThis.localStorage = createFakeStorage();
    });

    test("unlocks, saves and gives XP once", () => {
        const [image] = filterByType(images, "fylke");
        addToCollection(image, "guess-name");
        const date = new Date("2026-12-20T10:00:00.000Z");

        const unlocked = unlockReachedAchievements(1, date);

        assert.deepEqual(
            unlocked.map(({ id }) => id),
            ["first-catch"]
        );
        assert.deepEqual(getUnlockedAchievements(), { "first-catch": date });
        assert.equal(getStoredXp(), 25);
        assert.deepEqual(unlockReachedAchievements(1), [], "not again");
        assert.equal(getStoredXp(), 25);
    });

    test("the streak in the game being played counts", () => {
        assert.deepEqual(
            unlockReachedAchievements(10).map(({ id }) => id),
            ["streak-10"]
        );
    });

    test("XP from an achievement that gives a new level can unlock the level achievement too", () => {
        // Level 5 starts at 100 + 150 + 200 + 250 = 700 XP
        addStoredXp(700 - getStoredXp() - 1);
        addToCollection(filterByType(images, "fylke")[0], "guess-logo");

        assert.deepEqual(
            unlockReachedAchievements(0).map(({ id }) => id),
            ["first-mastered", "level-5"]
        );
    });
});
