// Achievements ("Prestasjoner"): goals that are unlocked once and give bonus XP.
// Each one is reached when a stat (see getAchievementStats) gets to its target, so the list is easy to change.

import { imageTypes } from "./dataHelpers.js";
import { getLevelProgress } from "./progression.js";
import {
    getPlayerStats,
    getCollectionProgress,
    getStoredXp,
    addStoredXp,
    getUnlockedAchievements,
    saveUnlockedAchievement
} from "./storage.js";

// One row per achievement: id, title, description, the stat it is measured by (a key in the object from
// getAchievementStats), the target for that stat, and the bonus XP. The id is what is saved, so keep it.
const ACHIEVEMENT_ROWS = [
    ["first-catch", "Første fangst", "Samle din første logo", "collected", 1, 25],
    ["first-mastered", "Mester", "Mestre en logo i begge spillene", "mastered", 1, 25],
    ["streak-10", "På rulle", "10 riktige på rad", "longestStreak", 10, 50],
    ["streak-25", "Uslåelig", "25 riktige på rad", "longestStreak", 25, 150],
    ["collected-50", "Samler", "Samle 50 logoer", "collected", 50, 75],
    ["collected-100", "Storsamler", "Samle 100 logoer", "collected", 100, 150],
    ["collected-250", "Museum", "Samle 250 logoer", "collected", 250, 300],
    ["mastered-25", "Ekspert", "Mestre 25 logoer", "mastered", 25, 100],
    ["mastered-100", "Professor", "Mestre 100 logoer", "mastered", 100, 300],
    ["level-5", "Nivå 5", "Nå nivå 5", "level", 5, 100],
    ["level-10", "Nivå 10", "Nå nivå 10", "level", 10, 250],
    ["category-collected", "Komplett", "Samle alle i én kategori", "categoriesCollected", 1, 150],
    ["category-mastered", "Gullsamling", "Mestre alle i én kategori", "categoriesMastered", 1, 300]
];

export const ACHIEVEMENTS = ACHIEVEMENT_ROWS.map(([id, title, description, stat, target, xp]) => {
    return { id, title, description, stat, target, xp };
});

// How far the player is towards an achievement: { current, target }, with current never above target
export function getAchievementProgress(achievement, stats) {
    return { current: Math.min(stats[achievement.stat], achievement.target), target: achievement.target };
}

// The achievements that the stats reach, and that are not unlocked yet
export function getNewlyReachedAchievements(stats, unlockedIds) {
    return ACHIEVEMENTS.filter(
        (achievement) => !unlockedIds.includes(achievement.id) && stats[achievement.stat] >= achievement.target
    );
}

// The stats the achievements are measured by, from the saved data. currentStreak: the answers in a row in the
// game being played, since the records are saved after the achievements are checked.
export function getAchievementStats(currentStreak = 0) {
    const { collected, mastered, longestStreak } = getPlayerStats();
    const categories = imageTypes.map(({ type }) => getCollectionProgress(type));
    return {
        collected,
        mastered,
        longestStreak: Math.max(longestStreak, currentStreak),
        level: getLevelProgress(getStoredXp()).level,
        categoriesCollected: categories.filter(({ collected, total }) => collected === total).length,
        categoriesMastered: categories.filter(({ mastered, total }) => mastered === total).length
    };
}

// Unlocks and saves every achievement that is reached, and adds its XP. Returns the ones unlocked now.
// Checks again after adding XP, since the XP can give a new level, and that can reach a level achievement.
export function unlockReachedAchievements(currentStreak = 0, date = new Date()) {
    const findReached = () =>
        getNewlyReachedAchievements(getAchievementStats(currentStreak), Object.keys(getUnlockedAchievements()));
    const unlocked = [];
    for (let reached = findReached(); reached.length > 0; reached = findReached()) {
        reached.forEach((achievement) => {
            saveUnlockedAchievement(achievement.id, date);
            addStoredXp(achievement.xp);
            unlocked.push(achievement);
        });
    }
    return unlocked;
}
