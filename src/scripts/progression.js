// XP and levels: how much each thing in the game is worth, and which level an amount of XP gives.
// The rules only, without anything about how they are shown or saved, so they are easy to tune and test.

export const XP_REWARDS = {
    correctAnswer: 10,
    // For each answer in a row after the first, up to the max
    streakBonusPerAnswer: 2,
    maxStreakBonus: 10,
    // Caught for the first time, in either game
    newInCollection: 25,
    // Caught in the second game too
    mastered: 50,
    // Every logo in the category caught, or mastered
    categoryCollected: 250,
    categoryMastered: 500
};

// Going from level 1 to 2 takes 100 XP, and each level after that takes 50 more than the one before
const FIRST_LEVEL_XP = 100;
const LEVEL_XP_INCREASE = 50;

export function getXpForLevel(level) {
    return FIRST_LEVEL_XP + LEVEL_XP_INCREASE * (level - 1);
}

// The title a player has from each level on. Different from the achievement titles, so they are not mixed up.
const LEVEL_TITLES = [
    [1, "Nybegynner"],
    [3, "Lærling"],
    [5, "Utforsker"],
    [8, "Kjenner"],
    [12, "Veteran"],
    [16, "Stormester"],
    [20, "Orakel"],
    [25, "Ikon"],
    [30, "Udødelig"]
];

export function getLevelTitle(level) {
    return LEVEL_TITLES.findLast(([fromLevel]) => level >= fromLevel)[1];
}

// The next title and the level it comes at, e.g. { level: 5, title: "Utforsker" }, or null after the last one
export function getNextLevelTitle(level) {
    const next = LEVEL_TITLES.find(([fromLevel]) => fromLevel > level);
    return next ? { level: next[0], title: next[1] } : null;
}

// The title reached when going from one level to a higher one, or null if the title is the same
export function getNewLevelTitle(levelBefore, levelAfter) {
    const title = getLevelTitle(levelAfter);
    return title !== getLevelTitle(levelBefore) ? title : null;
}

// Returns { level, xpIntoLevel, xpForNextLevel } for a total amount of XP. Everyone starts at level 1.
export function getLevelProgress(totalXp) {
    let level = 1;
    let xpLeft = totalXp;
    while (xpLeft >= getXpForLevel(level)) {
        xpLeft -= getXpForLevel(level);
        level++;
    }
    return { level, xpIntoLevel: xpLeft, xpForNextLevel: getXpForLevel(level) };
}

// The XP for a correct answer, as a list of { reason, xp }, so the game can show what it was for.
// streak: answers in a row including this one. The rest are what the answer led to in the collection.
export function getCorrectAnswerXp({ streak, isNew, isMastered, isCategoryCollected, isCategoryMastered }) {
    const rewards = [{ reason: "correct", xp: XP_REWARDS.correctAnswer }];
    const streakBonus = Math.min((streak - 1) * XP_REWARDS.streakBonusPerAnswer, XP_REWARDS.maxStreakBonus);
    if (streakBonus > 0) {
        rewards.push({ reason: "streak", xp: streakBonus });
    }
    if (isNew) {
        rewards.push({ reason: "new", xp: XP_REWARDS.newInCollection });
    }
    if (isMastered) {
        rewards.push({ reason: "mastered", xp: XP_REWARDS.mastered });
    }
    if (isCategoryCollected) {
        rewards.push({ reason: "categoryCollected", xp: XP_REWARDS.categoryCollected });
    }
    if (isCategoryMastered) {
        rewards.push({ reason: "categoryMastered", xp: XP_REWARDS.categoryMastered });
    }
    return rewards;
}

export function sumXp(rewards) {
    return rewards.reduce((sum, reward) => sum + reward.xp, 0);
}
