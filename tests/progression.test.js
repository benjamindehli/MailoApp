import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { XP_REWARDS, getXpForLevel, getLevelProgress, getCorrectAnswerXp, sumXp } from "../src/scripts/progression.js";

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
