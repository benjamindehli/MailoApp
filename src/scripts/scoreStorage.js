import { images, filterByType } from "./dataHelpers.js";

const SCORES_STORAGE_KEY = "mailoapp-scores";
const MODE_STORAGE_KEY = "mailoapp-mode";
const GAME_VARIANT_STORAGE_KEY = "mailoapp-game-variant";

export const GAME_VARIANT_GUESS_NAME = "guess-name";
export const GAME_VARIANT_GUESS_LOGO = "guess-logo";

function getAllStoredScores() {
    try {
        return JSON.parse(localStorage.getItem(SCORES_STORAGE_KEY)) || {};
    } catch {
        return {};
    }
}

function getScoresKey(type, variant) {
    // "Gjett navn" uses the plain type as key, so records saved before game variants existed are kept
    return variant === GAME_VARIANT_GUESS_NAME ? type : `${type}/${variant}`;
}

export function getStoredScores(type, variant) {
    const scores = getAllStoredScores()[getScoresKey(type, variant)];
    return {
        highScore: scores?.highScore || 0,
        longestStreak: scores?.longestStreak || 0
    };
}

export function saveStoredScores(type, variant, scores) {
    const allScores = getAllStoredScores();
    allScores[getScoresKey(type, variant)] = scores;
    try {
        localStorage.setItem(SCORES_STORAGE_KEY, JSON.stringify(allScores));
    } catch {
        // Storage can be unavailable (e.g. private browsing). The game still works, records are just not kept.
    }
}

export function getStoredSetting(key, allowedValues) {
    try {
        const value = localStorage.getItem(key);
        return allowedValues.includes(value) ? value : allowedValues[0];
    } catch {
        return allowedValues[0];
    }
}

export function saveStoredSetting(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch {
        // Ignore, see saveStoredScores
    }
}

export function getStoredMode() {
    return getStoredSetting(MODE_STORAGE_KEY, ["training", "game", "collection"]);
}

export function saveStoredMode(mode) {
    saveStoredSetting(MODE_STORAGE_KEY, mode);
}

export function getStoredGameVariant() {
    return getStoredSetting(GAME_VARIANT_STORAGE_KEY, [GAME_VARIANT_GUESS_NAME, GAME_VARIANT_GUESS_LOGO]);
}

export function saveStoredGameVariant(variant) {
    saveStoredSetting(GAME_VARIANT_STORAGE_KEY, variant);
}

const COLLECTION_STORAGE_KEY = "mailoapp-collection";

function getCollectionId(image) {
    return `${image.type}_${image.key}`;
}

export function getCollection() {
    try {
        return new Set(JSON.parse(localStorage.getItem(COLLECTION_STORAGE_KEY)) || []);
    } catch {
        return new Set();
    }
}

export function isCollected(image, collection = getCollection()) {
    return collection.has(getCollectionId(image));
}

// Adds the logo to the collection. Returns true if it was not collected before.
export function addToCollection(image) {
    const collection = getCollection();
    const id = getCollectionId(image);
    if (collection.has(id)) {
        return false;
    }
    collection.add(id);
    saveCollection(collection);
    return true;
}

function saveCollection(collection) {
    try {
        localStorage.setItem(COLLECTION_STORAGE_KEY, JSON.stringify([...collection]));
    } catch {
        // Ignore, see saveStoredScores
    }
}

// Deletes records (for all game variants) and collected logos for one category
export function resetCategoryProgress(type) {
    const allScores = getAllStoredScores();
    [GAME_VARIANT_GUESS_NAME, GAME_VARIANT_GUESS_LOGO].forEach((variant) => {
        delete allScores[getScoresKey(type, variant)];
    });
    try {
        localStorage.setItem(SCORES_STORAGE_KEY, JSON.stringify(allScores));
    } catch {
        // Ignore, see saveStoredScores
    }

    const collection = getCollection();
    filterByType(images, type).forEach((image) => collection.delete(getCollectionId(image)));
    saveCollection(collection);
}

export function getCollectionProgress(type) {
    const collection = getCollection();
    const imagesOfType = filterByType(images, type);
    return {
        collected: imagesOfType.filter((image) => isCollected(image, collection)).length,
        total: imagesOfType.length
    };
}

export function getCollectionProgressText(type) {
    const { collected, total } = getCollectionProgress(type);
    return collected === total ? `★ Alle ${total} samlet!` : `★ ${collected} av ${total} samlet`;
}
