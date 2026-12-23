import { images, filterByType } from "./dataHelpers.js";

export const GAME_VARIANT_GUESS_NAME = "guess-name";
export const GAME_VARIANT_GUESS_LOGO = "guess-logo";
const GAME_VARIANTS = [GAME_VARIANT_GUESS_NAME, GAME_VARIANT_GUESS_LOGO];

// Everything the app saves is kept in one object in localStorage:
// {
//     version: 1,
//     settings: { sound, confetti, vibration },
//     scores: { [type]: { [variant]: { highScore, longestStreak } } },
//     collection: { "fylke_agder": { "guess-name": "2026-12-20T10:15:00.000Z", "guess-logo": "..." }, ... },
//     xp: 0,
//     achievements: { "first-catch": "2026-12-20T10:15:00.000Z", ... },
//     stats: { gamesPlayed, bestFlawlessScore }
// }
// collection has the games each logo has been caught in, with when it was first caught in each.
// A logo caught in both games is mastered. achievements has the ones unlocked, with when (see achievements.js).
// stats has what the achievements need beyond that: the games played to the end, and the best score in a game
// before the first wrong answer.
// settings.confetti is null until chosen, so the default can follow the device's reduced motion setting.
// Until the app is released, the shape can change without migrations: normalizeStoredData drops what no longer
// fits. After the release, bump STORAGE_VERSION and add a migration step to migrateStoredData instead.
const STORAGE_KEY = "mailoapp";
const STORAGE_VERSION = 1;

function parseJson(text, fallback) {
    try {
        return JSON.parse(text) ?? fallback;
    } catch {
        return fallback;
    }
}

function isPlainObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Brings data saved by an older version of the app up to the current version
function migrateStoredData(data) {
    // Add a step here for each new version, e.g. if (data.version === 1) { ...; data = { ...data, version: 2 }; }
    return data;
}

function normalizeScores(scores) {
    const result = {};
    if (!isPlainObject(scores)) {
        return result;
    }
    Object.entries(scores).forEach(([type, scoresByVariant]) => {
        if (!isPlainObject(scoresByVariant)) {
            return;
        }
        result[type] = {};
        Object.entries(scoresByVariant).forEach(([variant, variantScores]) => {
            result[type][variant] = {
                highScore: Number(variantScores?.highScore) || 0,
                longestStreak: Number(variantScores?.longestStreak) || 0
            };
        });
    });
    return result;
}

function normalizeCollection(collection) {
    const result = {};
    if (!isPlainObject(collection)) {
        return result;
    }
    Object.entries(collection).forEach(([id, caughtAt]) => {
        if (!isPlainObject(caughtAt)) {
            return;
        }
        const entry = {};
        // In the order of GAME_VARIANTS, and only with dates that can be read
        GAME_VARIANTS.forEach((variant) => {
            const date = caughtAt[variant];
            if (typeof date === "string" && !Number.isNaN(Date.parse(date))) {
                entry[variant] = date;
            }
        });
        if (Object.keys(entry).length > 0) {
            result[id] = entry;
        }
    });
    return result;
}

// { [id]: date }, keeping only the dates that can be read
function normalizeAchievements(achievements) {
    if (!isPlainObject(achievements)) {
        return {};
    }
    return Object.fromEntries(
        Object.entries(achievements).filter(([, date]) => typeof date === "string" && !Number.isNaN(Date.parse(date)))
    );
}

// A whole number of 0 or more
function normalizeCount(value) {
    return Math.max(0, Math.floor(Number(value) || 0));
}

// Fills in defaults and drops anything that is not valid, so the rest of the app can trust the data
export function normalizeStoredData(data) {
    const settings = isPlainObject(data?.settings) ? data.settings : {};
    return {
        version: STORAGE_VERSION,
        settings: {
            sound: typeof settings.sound === "boolean" ? settings.sound : true,
            confetti: typeof settings.confetti === "boolean" ? settings.confetti : null,
            vibration: typeof settings.vibration === "boolean" ? settings.vibration : true
        },
        scores: normalizeScores(data?.scores),
        collection: normalizeCollection(data?.collection),
        xp: normalizeCount(data?.xp),
        achievements: normalizeAchievements(data?.achievements),
        stats: {
            gamesPlayed: normalizeCount(data?.stats?.gamesPlayed),
            bestFlawlessScore: normalizeCount(data?.stats?.bestFlawlessScore)
        }
    };
}

// storage is localStorage, or anything with the same getItem method
export function loadStoredData(storage) {
    const text = storage.getItem(STORAGE_KEY);
    if (text === null) {
        return normalizeStoredData(null);
    }
    return normalizeStoredData(migrateStoredData(parseJson(text, null)));
}

// The data is read once and kept in memory. If localStorage is unavailable (e.g. private browsing),
// progress is still kept until the app is closed.
let storedData = null;

function getStoredData() {
    if (!storedData) {
        try {
            storedData = loadStoredData(localStorage);
        } catch {
            storedData = normalizeStoredData(null);
        }
    }
    return storedData;
}

// The whole object is written each time, so the changes are saved together once the current work is done:
// one right answer changes the collection, the XP, the records and maybe achievements, and is saved once.
let isSavePending = false;

function saveStoredData() {
    if (!isSavePending) {
        isSavePending = true;
        queueMicrotask(flushStoredData);
    }
}

// Saves the changes now, if there are any. Called by itself after the changes; tests call it to read localStorage.
export function flushStoredData() {
    if (!isSavePending) {
        return;
    }
    isSavePending = false;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(getStoredData()));
    } catch {
        // Storage can be unavailable or full. The app still works, progress is just not kept.
    }
}

/* Backup */

// Marks a file as a backup from this app, so other JSON files are not taken for one
const BACKUP_APP = "mailoapp";

// Goes up each time saved data is replaced with a backup, so screens that keep what they drew can tell
let restoreCount = 0;
export function getRestoreCount() {
    return restoreCount;
}

// All the saved data as the text of a backup file
export function createBackup(date = new Date()) {
    return `${JSON.stringify({ app: BACKUP_APP, savedAt: date.toISOString(), ...getStoredData() }, null, 2)}\n`;
}

// Reads the text of a backup file. Returns { data, savedAt } with the data ready to restore and when the backup
// was made (null if unknown), or { error } with "invalid" (not a backup from this app) or "newer" (from a newer
// version of the app, which this one cannot read).
export function readBackup(text) {
    const backup = parseJson(text, null);
    if (!isPlainObject(backup) || backup.app !== BACKUP_APP || !Number.isInteger(backup.version)) {
        return { error: "invalid" };
    }
    if (backup.version > STORAGE_VERSION) {
        return { error: "newer" };
    }
    const savedAt = new Date(backup.savedAt);
    return {
        data: normalizeStoredData(migrateStoredData(backup)),
        savedAt: typeof backup.savedAt === "string" && !Number.isNaN(savedAt.getTime()) ? savedAt : null
    };
}

// Replaces all saved data with data from readBackup
export function restoreBackup(data) {
    storedData = normalizeStoredData(data);
    saveStoredData();
    restoreCount++;
}

/* Settings */

export function getStoredSettings() {
    return { ...getStoredData().settings };
}

// Saves the given settings, e.g. saveStoredSettings({ sound: false })
export function saveStoredSettings(settings) {
    const data = getStoredData();
    data.settings = normalizeStoredData({ settings: { ...data.settings, ...settings } }).settings;
    saveStoredData();
}

/* Scores */

export function getStoredScores(type, variant) {
    const scores = getStoredData().scores[type]?.[variant];
    return {
        highScore: scores?.highScore || 0,
        longestStreak: scores?.longestStreak || 0
    };
}

export function saveStoredScores(type, variant, scores) {
    const data = getStoredData();
    data.scores[type] = { ...data.scores[type], [variant]: { ...scores } };
    saveStoredData();
}

/* Collection */

function getCollectionId(image) {
    return `${image.type}_${image.key}`;
}

// { [id]: { [variant]: date } }, see the description of the saved data at the top
export function getCollection() {
    return getStoredData().collection;
}

// When the logo was first caught in each game: { [variant]: Date }, only for the games it has been caught in
export function getCaughtDates(image, collection = getCollection()) {
    const caughtAt = collection[getCollectionId(image)] ?? {};
    return Object.fromEntries(Object.entries(caughtAt).map(([variant, date]) => [variant, new Date(date)]));
}

// The games the logo has been caught in
export function getCaughtVariants(image, collection = getCollection()) {
    return Object.keys(collection[getCollectionId(image)] ?? {});
}

// Caught in at least one of the games
export function isCollected(image, collection = getCollection()) {
    return getCaughtVariants(image, collection).length > 0;
}

// Caught in both games
export function isMastered(image, collection = getCollection()) {
    return getCaughtVariants(image, collection).length === GAME_VARIANTS.length;
}

// Marks the logo as caught in the game variant, at date. Returns what changed:
// isNew when the logo was not caught in any game before, isMastered when this made it caught in both.
export function addToCollection(image, variant, date = new Date()) {
    const data = getStoredData();
    const id = getCollectionId(image);
    const caughtBefore = data.collection[id] ?? {};
    if (variant in caughtBefore) {
        return { isNew: false, isMastered: false };
    }
    const caughtAt = { ...caughtBefore, [variant]: date.toISOString() };
    // Kept in the order of GAME_VARIANTS
    data.collection[id] = Object.fromEntries(
        GAME_VARIANTS.filter((known) => known in caughtAt).map((known) => [known, caughtAt[known]])
    );
    saveStoredData();
    const caughtCount = Object.keys(caughtAt).length;
    return { isNew: caughtCount === 1, isMastered: caughtCount === GAME_VARIANTS.length };
}

// Deletes records (for all game variants) and collected logos for one category. XP and achievements are kept.
export function resetCategoryProgress(type) {
    const data = getStoredData();
    delete data.scores[type];
    filterByType(images, type).forEach((image) => delete data.collection[getCollectionId(image)]);
    saveStoredData();
}

// The filters in Samling: "all", "missing-guess-name" and "missing-guess-logo" (not caught in that game yet,
// including the logos not caught at all), and "mastered"
export const COLLECTION_FILTERS = ["all", ...GAME_VARIANTS.map((variant) => `missing-${variant}`), "mastered"];

export function matchesCollectionFilter(image, filter, collection = getCollection()) {
    if (filter === "mastered") {
        return isMastered(image, collection);
    }
    if (filter.startsWith("missing-")) {
        return !getCaughtVariants(image, collection).includes(filter.slice("missing-".length));
    }
    return true;
}

// The logos in the category that are collected (caught in at least one game), mastered (caught in both), and caught
// in each game: { collected, mastered, total, caught: { "guess-name": 8, "guess-logo": 3 } }. Counted in one pass,
// since the screens ask for it for every category on every render.
export function getCollectionProgress(type) {
    const collection = getCollection();
    const imagesOfType = filterByType(images, type);
    const progress = {
        collected: 0,
        mastered: 0,
        total: imagesOfType.length,
        caught: Object.fromEntries(GAME_VARIANTS.map((variant) => [variant, 0]))
    };
    imagesOfType.forEach((image) => {
        const caughtVariants = getCaughtVariants(image, collection);
        if (caughtVariants.length > 0) {
            progress.collected++;
        }
        if (caughtVariants.length === GAME_VARIANTS.length) {
            progress.mastered++;
        }
        caughtVariants.forEach((variant) => progress.caught[variant]++);
    });
    return progress;
}

/* Stats and XP */

// Totals for the profile: logos collected and mastered in all categories, and the most correct answers in a row
export function getPlayerStats() {
    const collection = getCollection();
    const { scores, stats } = getStoredData();
    const allScores = Object.values(scores).flatMap((variants) => Object.values(variants));
    return {
        collected: images.filter((image) => isCollected(image, collection)).length,
        mastered: images.filter((image) => isMastered(image, collection)).length,
        total: images.length,
        longestStreak: Math.max(0, ...allScores.map((scores) => scores.longestStreak)),
        bestScore: Math.max(0, ...allScores.map((scores) => scores.highScore)),
        ...stats
    };
}

// Called when a game has been played to the end
export function addPlayedGame() {
    getStoredData().stats.gamesPlayed++;
    saveStoredData();
}

// flawlessScore: a game's score before its first wrong answer
export function saveFlawlessScoreIfImproved(flawlessScore) {
    const { stats } = getStoredData();
    if (flawlessScore > stats.bestFlawlessScore) {
        stats.bestFlawlessScore = flawlessScore;
        saveStoredData();
    }
}

export function getStoredXp() {
    return getStoredData().xp;
}

export function addStoredXp(amount) {
    const data = getStoredData();
    data.xp += amount;
    saveStoredData();
}

/* Achievements */

// When each achievement was unlocked: { [id]: Date }, only for the unlocked ones
export function getUnlockedAchievements() {
    const achievements = getStoredData().achievements;
    return Object.fromEntries(Object.entries(achievements).map(([id, date]) => [id, new Date(date)]));
}

export function saveUnlockedAchievement(id, date = new Date()) {
    const data = getStoredData();
    if (!(id in data.achievements)) {
        data.achievements[id] = date.toISOString();
        saveStoredData();
    }
}

/* Keeping the data */

// Asks the browser not to delete the saved progress when the device runs low on space, or (in Safari) when the
// site has not been used for a while. Asked after a finished game, so it comes once the player has something to
// lose; Chrome and Safari decide by themselves, Firefox asks the player once. Does nothing if already granted.
export async function requestPersistentStorage() {
    try {
        if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
            await navigator.storage.persist();
        }
    } catch {
        // Not allowed here (e.g. in a private window). The data is still saved, only not protected.
    }
}
