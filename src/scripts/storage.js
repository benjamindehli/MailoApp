import { images, filterByType } from "./dataHelpers.js";

export const GAME_VARIANT_GUESS_NAME = "guess-name";
export const GAME_VARIANT_GUESS_LOGO = "guess-logo";
const GAME_VARIANTS = [GAME_VARIANT_GUESS_NAME, GAME_VARIANT_GUESS_LOGO];

// Everything the app saves is kept in one object in localStorage:
// {
//     version: 1,
//     settings: { sound, confetti },
//     scores: { [type]: { [variant]: { highScore, longestStreak } } },
//     collection: { "fylke_agder": ["guess-name", "guess-logo"], ... },
//     xp: 0
// }
// collection lists the games each logo has been caught in. A logo caught in both games is mastered.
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
    Object.entries(collection).forEach(([id, variants]) => {
        const knownVariants = Array.isArray(variants)
            ? GAME_VARIANTS.filter((variant) => variants.includes(variant))
            : [];
        if (knownVariants.length > 0) {
            result[id] = knownVariants;
        }
    });
    return result;
}

// Fills in defaults and drops anything that is not valid, so the rest of the app can trust the data
export function normalizeStoredData(data) {
    const settings = isPlainObject(data?.settings) ? data.settings : {};
    return {
        version: STORAGE_VERSION,
        settings: {
            sound: typeof settings.sound === "boolean" ? settings.sound : true,
            confetti: typeof settings.confetti === "boolean" ? settings.confetti : null
        },
        scores: normalizeScores(data?.scores),
        collection: normalizeCollection(data?.collection),
        xp: Math.max(0, Math.floor(Number(data?.xp) || 0))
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

function saveStoredData() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(getStoredData()));
    } catch {
        // Storage can be unavailable or full. The app still works, progress is just not kept.
    }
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

// { [id]: [variants] }, see the description of the saved data at the top
export function getCollection() {
    return getStoredData().collection;
}

// The games the logo has been caught in
export function getCaughtVariants(image, collection = getCollection()) {
    return collection[getCollectionId(image)] ?? [];
}

// Caught in at least one of the games
export function isCollected(image, collection = getCollection()) {
    return getCaughtVariants(image, collection).length > 0;
}

// Caught in both games
export function isMastered(image, collection = getCollection()) {
    return getCaughtVariants(image, collection).length === GAME_VARIANTS.length;
}

// Marks the logo as caught in the game variant. Returns what changed:
// isNew when the logo was not caught in any game before, isMastered when this made it caught in both.
export function addToCollection(image, variant) {
    const data = getStoredData();
    const id = getCollectionId(image);
    const caughtBefore = data.collection[id] ?? [];
    if (caughtBefore.includes(variant)) {
        return { isNew: false, isMastered: false };
    }
    data.collection[id] = GAME_VARIANTS.filter((knownVariant) => [...caughtBefore, variant].includes(knownVariant));
    saveStoredData();
    return { isNew: caughtBefore.length === 0, isMastered: data.collection[id].length === GAME_VARIANTS.length };
}

// Deletes records (for all game variants) and collected logos for one category. XP is kept.
export function resetCategoryProgress(type) {
    const data = getStoredData();
    delete data.scores[type];
    filterByType(images, type).forEach((image) => delete data.collection[getCollectionId(image)]);
    saveStoredData();
}

export function getCollectionProgress(type) {
    const collection = getCollection();
    const imagesOfType = filterByType(images, type);
    return {
        collected: imagesOfType.filter((image) => isCollected(image, collection)).length,
        mastered: imagesOfType.filter((image) => isMastered(image, collection)).length,
        total: imagesOfType.length
    };
}

/* XP */

// Totals for the profile: logos collected and mastered in all categories, and the most correct answers in a row
export function getPlayerStats() {
    const collection = getCollection();
    const longestStreaks = Object.values(getStoredData().scores)
        .flatMap((variants) => Object.values(variants))
        .map((scores) => scores.longestStreak || 0);
    return {
        collected: images.filter((image) => isCollected(image, collection)).length,
        mastered: images.filter((image) => isMastered(image, collection)).length,
        total: images.length,
        longestStreak: Math.max(0, ...longestStreaks)
    };
}

export function getStoredXp() {
    return getStoredData().xp;
}

export function addStoredXp(amount) {
    const data = getStoredData();
    data.xp += amount;
    saveStoredData();
}

// E.g. "★ 8 av 15 samlet · 3 mestret", "★ Alle 15 samlet · 3 mestret" or "★★ Alle 15 mestret!"
export function getCollectionProgressText(type) {
    const { collected, mastered, total } = getCollectionProgress(type);
    if (mastered === total) {
        return `★★ Alle ${total} mestret!`;
    }
    const collectedText = collected === total ? `★ Alle ${total} samlet` : `★ ${collected} av ${total} samlet`;
    // A non-breaking space keeps "3 mestret" together when the text wraps
    return mastered > 0 ? `${collectedText} · ${mastered}\u00a0mestret` : collectedText;
}
