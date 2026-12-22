// Achievements ("Prestasjoner"): goals that are unlocked once and give bonus XP.
// Each one is reached when a stat (see getAchievementStats) gets to its target, so the list is easy to change.

import { images, imageTypes, filterByType } from "./dataHelpers.js";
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
// getAchievementStats), the target for that stat, the bonus XP, and "bronze" or "silver" for a lower tier.
// The id is what is saved, so keep it.
// A target can be a function, for targets that depend on the data, e.g. the number of logos in a category.
const allCategories = () => imageTypes.length;
const allInCategory = (type) => () => filterByType(images, type).length;
const halfOfCategory = (type) => () => Math.ceil(filterByType(images, type).length / 2);

// Bronze, silver and gold for each category: collect half, collect all and master all. The titles in that order,
// and the logos as written at the end of "Samle alle fylkesvåpnene".
const CATEGORY_TIERS = [
    ["fylke", "fylkesvåpnene", ["Fylkesturist", "Fylkeskjenner", "Fylkesmester"]],
    ["kommune", "kommunevåpnene", ["Kommunevandrer", "Kommunekjenner", "Kommunemester"]],
    ["politisk-parti", "de politiske partiene", ["Velger", "Stortingsklar", "Statsminister"]],
    ["flagg", "flaggene", ["Flaggbærer", "Verdensborger", "Flaggmester"]],
    ["land", "landene", ["Reisende", "Globetrotter", "Kartmester"]],
    ["bilmerke", "bilmerkene", ["Passasjer", "Bilentusiast", "Bilekspert"]],
    ["trafikkskilt", "trafikkskiltene", ["Øvelseskjører", "Trafikkskolen", "Førerkort"]],
    ["merkevare", "merkevarene", ["Handlevant", "Merkekjenner", "Merkemester"]],
    ["delstatsflagg", "delstatsflaggene", ["Roadtrip", "Kyst til kyst", "Delstatsmester"]],
    ["riksvaapen", "riksvåpnene", ["Diplomat", "Ambassadør", "Heraldiker"]],
    ["signalflagg", "signalflaggene", ["Matros", "Navigatør", "Signalmester"]],
    ["fylkesomriss", "fylkesomrissene", ["Kartleser", "Landmåler", "Kartograf"]],
    ["flyselskap", "flyselskapene", ["Flyentusiast", "Pilot", "Flykaptein"]]
];

// The silver ones were there before the others, so they keep their ids ("all-fylke")
function createCategoryRows([type, logos, [bronzeTitle, silverTitle, goldTitle]]) {
    const collected = `collected:${type}`;
    return [
        [`half-${type}`, bronzeTitle, `Samle halvparten av ${logos}`, collected, halfOfCategory(type), 50, "bronze"],
        [`all-${type}`, silverTitle, `Samle alle ${logos}`, collected, allInCategory(type), 100, "silver"],
        [`mastered-all-${type}`, goldTitle, `Mestre alle ${logos}`, `mastered:${type}`, allInCategory(type), 250]
    ];
}

const ACHIEVEMENT_ROWS = [
    ["first-catch", "Første fangst", "Samle din første logo", "collected", 1, 25],
    ["first-mastered", "Mester", "Mestre en logo i begge spillene", "mastered", 1, 25],
    ["collected-50", "Samler", "Samle 50 logoer", "collected", 50, 75],
    ["collected-100", "Storsamler", "Samle 100 logoer", "collected", 100, 150],
    ["collected-250", "Museum", "Samle 250 logoer", "collected", 250, 300],
    ["collected-500", "Arkivar", "Samle 500 logoer", "collected", 500, 500],
    ["collected-1000", "Tusenkunstner", "Samle 1000 logoer", "collected", 1000, 1000],
    ["mastered-25", "Ekspert", "Mestre 25 logoer", "mastered", 25, 100],
    ["mastered-100", "Professor", "Mestre 100 logoer", "mastered", 100, 300],
    ["mastered-250", "Doktor", "Mestre 250 logoer", "mastered", 250, 500],
    ["mastered-500", "Geni", "Mestre 500 logoer", "mastered", 500, 1000],
    ["streak-10", "På rulle", "10 riktige på rad", "longestStreak", 10, 50],
    ["streak-25", "Uslåelig", "25 riktige på rad", "longestStreak", 25, 150],
    ["streak-50", "Legende", "50 riktige på rad", "longestStreak", 50, 300],
    ["flawless-20", "Feilfri", "20 riktige i én runde før første feil", "bestFlawlessScore", 20, 100],
    ["flawless-50", "Perfeksjonist", "50 riktige i én runde før første feil", "bestFlawlessScore", 50, 400],
    ["score-25", "Poengjeger", "25 poeng i én runde", "bestScore", 25, 75],
    ["score-50", "Poengkonge", "50 poeng i én runde", "bestScore", 50, 200],
    ["games-10", "Stamgjest", "Fullfør 10 runder", "gamesPlayed", 10, 50],
    ["games-50", "Ivrig", "Fullfør 50 runder", "gamesPlayed", 50, 150],
    ["games-100", "Hekta", "Fullfør 100 runder", "gamesPlayed", 100, 300],
    ["level-5", "Nivå 5", "Nå nivå 5", "level", 5, 100],
    ["level-10", "Nivå 10", "Nå nivå 10", "level", 10, 250],
    ["level-20", "Nivå 20", "Nå nivå 20", "level", 20, 500],
    ["level-30", "Nivå 30", "Nå nivå 30", "level", 30, 1000],
    ["explorer", "Oppdager", "Samle en logo i hver kategori", "categoriesStarted", allCategories, 100],
    ["category-collected", "Komplett", "Samle alle i én kategori", "categoriesCollected", 1, 150],
    ["categories-collected-3", "Hattrick", "Samle alle i tre kategorier", "categoriesCollected", 3, 400],
    [
        "categories-collected-all",
        "Fullt hus",
        "Samle alle i alle kategorier",
        "categoriesCollected",
        allCategories,
        2000
    ],
    ["category-mastered", "Gullsamling", "Mestre alle i én kategori", "categoriesMastered", 1, 300],
    ["categories-mastered-3", "Gulltrippel", "Mestre alle i tre kategorier", "categoriesMastered", 3, 800],
    ...CATEGORY_TIERS.flatMap(createCategoryRows)
];

const ACHIEVEMENTS = ACHIEVEMENT_ROWS.map(([id, title, description, stat, target, xp, tier = "gold"]) => {
    return {
        id,
        tier,
        title,
        description,
        stat,
        // Read when used, since a target from a function needs the data to be loaded
        get target() {
            return typeof target === "function" ? target() : target;
        },
        xp
    };
});

// The achievements, without those for a category that is not in the data (their target is 0)
export function getAchievements() {
    return ACHIEVEMENTS.filter((achievement) => achievement.target > 0);
}

// How far the player is towards an achievement: { current, target }, with current never above target
export function getAchievementProgress(achievement, stats) {
    return { current: Math.min(stats[achievement.stat], achievement.target), target: achievement.target };
}

// The achievements that the stats reach, and that are not unlocked yet
export function getNewlyReachedAchievements(stats, unlockedIds) {
    return getAchievements().filter(
        (achievement) => !unlockedIds.includes(achievement.id) && stats[achievement.stat] >= achievement.target
    );
}

// Where a stat is before playing, if not 0: everyone starts at level 1
const STAT_START = { level: 1 };

// The achievement the player is closest to, as the share of the way from the start to the target, for the menu:
// { achievement, current, target }, or null when there is none left to reach. Of those as close, the first in the
// list, so a new player gets "Første fangst".
export function getNextAchievement(stats, unlockedIds) {
    const share = ({ achievement, current, target }) => {
        const start = STAT_START[achievement.stat] ?? 0;
        return (current - start) / (target - start);
    };
    let next = null;
    getAchievements()
        .filter((achievement) => !unlockedIds.includes(achievement.id))
        .forEach((achievement) => {
            const progress = { achievement, ...getAchievementProgress(achievement, stats) };
            // Not one that is reached, but waits for the next right answer to be unlocked
            if (progress.current < progress.target && (!next || share(progress) > share(next))) {
                next = progress;
            }
        });
    return next;
}

// The stats the achievements are measured by, from the saved data. game: the game being played, if any
// ({ streak, score, flawlessScore }), since its records are saved after the achievements are checked.
export function getAchievementStats(game = null) {
    const { collected, mastered, longestStreak, bestScore, bestFlawlessScore, gamesPlayed } = getPlayerStats();
    const categories = imageTypes.map(({ type }) => ({ type, ...getCollectionProgress(type) }));
    return {
        collected,
        mastered,
        longestStreak: Math.max(longestStreak, game?.streak ?? 0),
        bestScore: Math.max(bestScore, game?.score ?? 0),
        bestFlawlessScore: Math.max(bestFlawlessScore, game?.flawlessScore ?? 0),
        gamesPlayed,
        level: getLevelProgress(getStoredXp()).level,
        categoriesStarted: categories.filter(({ collected }) => collected > 0).length,
        categoriesCollected: categories.filter(({ collected, total }) => collected === total).length,
        categoriesMastered: categories.filter(({ mastered, total }) => mastered === total).length,
        // "collected:fylke" and "mastered:fylke": the logos collected and mastered in each category
        ...Object.fromEntries(categories.map(({ type, collected }) => [`collected:${type}`, collected])),
        ...Object.fromEntries(categories.map(({ type, mastered }) => [`mastered:${type}`, mastered]))
    };
}

// Unlocks and saves every achievement that is reached, and adds its XP. Returns the ones unlocked now.
// Checks again after adding XP, since the XP can give a new level, and that can reach a level achievement.
export function unlockReachedAchievements(game = null, date = new Date()) {
    const findReached = () =>
        getNewlyReachedAchievements(getAchievementStats(game), Object.keys(getUnlockedAchievements()));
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
