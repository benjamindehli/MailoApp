import { test, describe, before } from "node:test";
import assert from "node:assert/strict";
import { createFakeStorage, loadTestData } from "./helpers.js";
import { images, imageTypes, filterByType } from "../src/scripts/dataHelpers.js";
import {
    getAchievements,
    getAchievementProgress,
    getAchievementStats,
    getNewlyReachedAchievements,
    getNextAchievement,
    unlockReachedAchievements
} from "../src/scripts/achievements.js";
import {
    addToCollection,
    getStoredXp,
    addStoredXp,
    getUnlockedAchievements,
    addPlayedGame
} from "../src/scripts/storage.js";

// Some targets depend on the data. storage.js keeps the data in memory, so all these tests share their data.
let NO_PROGRESS;
before(async () => {
    await loadTestData();
    globalThis.localStorage = createFakeStorage();
    NO_PROGRESS = getAchievementStats();
});

const findAchievement = (id) => getAchievements().find((achievement) => achievement.id === id);

describe("the list of achievements", () => {
    test("every achievement has a unique id, a known stat, a target and XP", () => {
        const ids = getAchievements().map(({ id }) => id);
        assert.equal(new Set(ids).size, ids.length);
        for (const achievement of getAchievements()) {
            assert.ok(achievement.stat in NO_PROGRESS, achievement.id);
            assert.ok(achievement.target > 0, achievement.id);
            assert.ok(achievement.xp > 0, achievement.id);
            assert.ok(achievement.title && achievement.description, achievement.id);
        }
    });

    test("nothing is reached before playing", () => {
        assert.deepEqual(getNewlyReachedAchievements(NO_PROGRESS, []), []);
    });

    test("there is one for collecting all in each category, with the size of the category as target", () => {
        for (const { type } of imageTypes) {
            assert.equal(findAchievement(`all-${type}`)?.target, filterByType(images, type).length, type);
        }
    });

    test("each category has bronze for half, silver for all and gold for mastering all", () => {
        for (const { type } of imageTypes) {
            const total = filterByType(images, type).length;
            const bronze = findAchievement(`half-${type}`);
            const silver = findAchievement(`all-${type}`);
            const gold = findAchievement(`mastered-all-${type}`);
            const half = Math.ceil(total / 2);
            assert.deepEqual([bronze.tier, bronze.stat, bronze.target], ["bronze", `collected:${type}`, half]);
            assert.deepEqual([silver.tier, silver.stat, silver.target], ["silver", `collected:${type}`, total]);
            assert.deepEqual([gold.tier, gold.stat, gold.target], ["gold", `mastered:${type}`, total]);
        }
    });

    test("the titles are all different", () => {
        const titles = getAchievements().map(({ title }) => title);
        assert.equal(new Set(titles).size, titles.length);
    });

    test("the goals for all categories follow the number of categories", () => {
        assert.equal(findAchievement("explorer").target, imageTypes.length);
        assert.equal(findAchievement("categories-collected-all").target, imageTypes.length);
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
        const achievement = findAchievement("collected-50");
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

describe("the next goal", () => {
    const nextId = (stats, unlockedIds = []) => getNextAchievement(stats, unlockedIds)?.achievement.id;

    test("a new player gets the first achievement in the list", () => {
        assert.equal(nextId(NO_PROGRESS), "first-catch");
    });

    test("is the achievement with the largest share of its target, not the fewest left", () => {
        // 40 of 50 is 80 %, 9 of 10 in a row is 90 %
        const stats = { ...NO_PROGRESS, collected: 40, longestStreak: 9 };
        assert.equal(nextId(stats, ["first-catch"]), "streak-10");
        assert.deepEqual(getNextAchievement(stats, ["first-catch"]).current, 9);
    });

    test("levels count from level 1, where everyone starts", () => {
        // Level 3 is half the way from 1 to 5, more than 20 of 50 logos
        const stats = { ...NO_PROGRESS, collected: 20, level: 3 };
        assert.equal(nextId(stats, ["first-catch"]), "level-5");
    });

    test("skips the ones that are reached but not unlocked yet", () => {
        const stats = { ...NO_PROGRESS, collected: 1, longestStreak: 3 };
        assert.equal(nextId(stats), "streak-10");
    });

    test("skips the unlocked ones, and there is none when all are unlocked", () => {
        const allIds = getAchievements().map(({ id }) => id);
        assert.notEqual(nextId(NO_PROGRESS, ["first-catch"]), "first-catch");
        assert.equal(getNextAchievement(NO_PROGRESS, allIds), null);
    });
});

describe("unlocking with saved data", () => {
    test("unlocks, saves and gives XP once", () => {
        const [image] = filterByType(images, "fylke");
        addToCollection(image, "guess-name");
        const date = new Date("2026-12-20T10:00:00.000Z");

        const unlocked = unlockReachedAchievements({ streak: 1 }, date);

        assert.deepEqual(
            unlocked.map(({ id }) => id),
            ["first-catch"]
        );
        assert.deepEqual(getUnlockedAchievements(), { "first-catch": date });
        assert.equal(getStoredXp(), 25);
        assert.deepEqual(unlockReachedAchievements({ streak: 1 }), [], "not again");
        assert.equal(getStoredXp(), 25);
    });

    test("the streak in the game being played counts", () => {
        assert.deepEqual(
            unlockReachedAchievements({ streak: 10 }).map(({ id }) => id),
            ["streak-10"]
        );
    });

    test("the score of the game being played counts, also the score before the first wrong answer", () => {
        assert.deepEqual(
            unlockReachedAchievements({ streak: 3, score: 25, flawlessScore: 20 }).map(({ id }) => id),
            ["flawless-20", "score-25"]
        );
    });

    test("games played to the end count", () => {
        for (let i = 0; i < 10; i++) {
            addPlayedGame();
        }
        assert.deepEqual(
            unlockReachedAchievements().map(({ id }) => id),
            ["games-10"]
        );
    });

    test("XP from an achievement that gives a new level can unlock the level achievement too", () => {
        // Level 5 starts at 100 + 150 + 200 + 250 = 700 XP
        addStoredXp(700 - getStoredXp() - 1);
        addToCollection(filterByType(images, "fylke")[0], "guess-logo");

        assert.deepEqual(
            unlockReachedAchievements().map(({ id }) => id),
            ["first-mastered", "level-5"]
        );
    });

    test("a category gives bronze at half, then silver and gold when all are collected and mastered", () => {
        const fylker = filterByType(images, "fylke");
        const half = Math.ceil(fylker.length / 2);
        const unlockedIds = () => unlockReachedAchievements().map(({ id }) => id);
        fylker.slice(0, half).forEach((image) => addToCollection(image, "guess-name"));
        assert.ok(unlockedIds().includes("half-fylke"));

        fylker.forEach((image) => addToCollection(image, "guess-name"));
        const all = unlockedIds();
        assert.ok(all.includes("all-fylke") && !all.includes("mastered-all-fylke"));

        fylker.forEach((image) => addToCollection(image, "guess-logo"));
        assert.ok(unlockedIds().includes("mastered-all-fylke"));
    });
});
