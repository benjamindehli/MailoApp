import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
    XP_REWARDS,
    getXpForLevel,
    getLevelProgress,
    getLevelTitle,
    getNextLevelTitle,
    getNewLevelTitle,
    getCorrectAnswerXp,
    sumXp
} from "../src/scripts/progression.js";

describe("levels", () => {
    test("each level takes 50 XP more than the one before, starting at 100", () => {
        assert.deepEqual([1, 2, 3, 4].map(getXpForLevel), [100, 150, 200, 250]);
    });

    test("everyone starts at level 1", () => {
        assert.deepEqual(getLevelProgress(0), { level: 1, xpIntoLevel: 0, xpForNextLevel: 100 });
    });

    test("the next level starts exactly when its XP is reached", () => {
        assert.deepEqual(getLevelProgress(99), { level: 1, xpIntoLevel: 99, xpForNextLevel: 100 });
        assert.deepEqual(getLevelProgress(100), { level: 2, xpIntoLevel: 0, xpForNextLevel: 150 });
        assert.deepEqual(getLevelProgress(249), { level: 2, xpIntoLevel: 149, xpForNextLevel: 150 });
        assert.deepEqual(getLevelProgress(250), { level: 3, xpIntoLevel: 0, xpForNextLevel: 200 });
        assert.deepEqual(getLevelProgress(460), { level: 4, xpIntoLevel: 10, xpForNextLevel: 250 });
    });

    test("more XP never gives a lower level", () => {
        let previousLevel = 1;
        for (let xp = 0; xp < 20000; xp += 7) {
            const { level, xpIntoLevel, xpForNextLevel } = getLevelProgress(xp);
            assert.ok(level >= previousLevel);
            assert.ok(xpIntoLevel >= 0 && xpIntoLevel < xpForNextLevel);
            previousLevel = level;
        }
    });
});

describe("level titles", () => {
    test("everyone starts with a title, and a title lasts until the next one", () => {
        assert.equal(getLevelTitle(1), "Nybegynner");
        assert.equal(getLevelTitle(2), "Nybegynner");
        assert.equal(getLevelTitle(3), "Lærling");
        assert.equal(getLevelTitle(29), "Ikon");
        assert.equal(getLevelTitle(30), "Helt");
        assert.equal(getLevelTitle(100), "Uendelig");
        assert.equal(getLevelTitle(109), "Uendelig");
    });

    test("the next title is the first at a higher level, and there is none after the last", () => {
        assert.deepEqual(getNextLevelTitle(1), { level: 3, title: "Lærling" });
        assert.deepEqual(getNextLevelTitle(3), { level: 5, title: "Utforsker" });
        assert.deepEqual(getNextLevelTitle(90), { level: 100, title: "Uendelig" });
    });

    test("after Uendelig at level 100 there is a new title every 10 levels, without end", () => {
        assert.equal(getLevelTitle(110), "Uendelig II");
        assert.equal(getLevelTitle(119), "Uendelig II");
        assert.equal(getLevelTitle(120), "Uendelig III");
        assert.equal(getLevelTitle(130), "Uendelig IV");
        assert.equal(getLevelTitle(190), "Uendelig X");
        assert.equal(getLevelTitle(1000), "Uendelig XCI");
        assert.deepEqual(getNextLevelTitle(100), { level: 110, title: "Uendelig II" });
        assert.deepEqual(getNextLevelTitle(125), { level: 130, title: "Uendelig IV" });
    });

    test("every level up to 500 has a title, and the next title is always at a higher level", () => {
        for (let level = 1; level <= 500; level++) {
            const next = getNextLevelTitle(level);
            assert.ok(next.level > level, `level ${level}`);
            assert.equal(getLevelTitle(next.level), next.title, `level ${level}`);
            assert.equal(getLevelTitle(next.level - 1), getLevelTitle(level), `level ${level}`);
        }
    });

    test("a new title is only given when the title changes, also when skipping levels", () => {
        assert.equal(getNewLevelTitle(1, 2), null);
        assert.equal(getNewLevelTitle(2, 3), "Lærling");
        assert.equal(getNewLevelTitle(2, 6), "Utforsker");
    });

    test("the titles are different from the achievement titles", async () => {
        const { getAchievements } = await import("../src/scripts/achievements.js");
        const achievementTitles = new Set(getAchievements().map(({ title }) => title));
        for (let level = 1; level <= 200; level++) {
            assert.ok(!achievementTitles.has(getLevelTitle(level)), getLevelTitle(level));
        }
    });
});

describe("XP for a correct answer", () => {
    const answer = (details) => getCorrectAnswerXp({ streak: 1, ...details });

    test("a plain correct answer gives the base XP", () => {
        assert.deepEqual(answer({}), [{ reason: "correct", xp: XP_REWARDS.correctAnswer }]);
    });

    test("answers in a row give a growing bonus, up to the max", () => {
        const streakBonus = (streak) => answer({ streak }).find((reward) => reward.reason === "streak")?.xp ?? 0;
        assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 20].map(streakBonus), [0, 2, 4, 6, 8, 10, 10, 10]);
    });

    test("catching something new, mastering it and completing a category add up", () => {
        assert.equal(sumXp(answer({ isNew: true })), 10 + 25);
        assert.equal(sumXp(answer({ isMastered: true })), 10 + 50);
        assert.equal(sumXp(answer({ streak: 3, isNew: true, isCategoryCollected: true })), 10 + 4 + 25 + 250);
        assert.equal(sumXp(answer({ isMastered: true, isCategoryMastered: true })), 10 + 50 + 500);
    });

    test("lists the reasons in a fixed order, so the game can show them", () => {
        const reasons = answer({ streak: 2, isNew: true, isCategoryCollected: true }).map((reward) => reward.reason);
        assert.deepEqual(reasons, ["correct", "streak", "new", "categoryCollected"]);
    });
});
