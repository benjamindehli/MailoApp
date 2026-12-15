import { images, filterByType } from "./dataHelpers.js";

export const GAME_VARIANT_GUESS_NAME = "guess-name";
export const GAME_VARIANT_GUESS_LOGO = "guess-logo";
const GAME_VARIANTS = [GAME_VARIANT_GUESS_NAME, GAME_VARIANT_GUESS_LOGO];
const MODES = ["training", "game", "collection"];

// Everything the app saves is kept in one object in localStorage:
// {
//     version: 1,
//     settings: { mode, gameVariant, sound, confetti },
//     scores: { [type]: { [variant]: { highScore, longestStreak } } },
//     collection: ["fylke_agder", ...]
// }
// settings.confetti is null until chosen, so the default can follow the device's reduced motion setting.
// When the shape changes, bump STORAGE_VERSION and add a migration step to migrateStoredData.
const STORAGE_KEY = "mailoapp";
const STORAGE_VERSION = 1;

// Each setting was kept under its own key before version 1
const LEGACY_STORAGE_KEYS = {
    scores: "mailoapp-scores",
    mode: "mailoapp-mode",
    gameVariant: "mailoapp-game-variant",
    sound: "mailoapp-sound",
    confetti: "mailoapp-confetti",
    collection: "mailoapp-collection"
};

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

// Builds a version 1 object from the separate keys used before
export function readLegacyData(storage) {
    const onOff = (value) => (value === "on" ? true : value === "off" ? false : null);
    const scores = {};
    const legacyScores = parseJson(storage.getItem(LEGACY_STORAGE_KEYS.scores), {});
    if (isPlainObject(legacyScores)) {
        Object.entries(legacyScores).forEach(([key, value]) => {
            // "Gjett navn" records were saved under the plain type, "Gjett logo" records under "type/guess-logo"
            const [type, variant = GAME_VARIANT_GUESS_NAME] = key.split("/");
            scores[type] = { ...scores[type], [variant]: value };
        });
    }
    return {
        version: 1,
        settings: {
            mode: storage.getItem(LEGACY_STORAGE_KEYS.mode),
            gameVariant: storage.getItem(LEGACY_STORAGE_KEYS.gameVariant),
            sound: onOff(storage.getItem(LEGACY_STORAGE_KEYS.sound)),
            confetti: onOff(storage.getItem(LEGACY_STORAGE_KEYS.confetti))
        },
        scores,
        collection: parseJson(storage.getItem(LEGACY_STORAGE_KEYS.collection), [])
    };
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

// Fills in defaults and drops anything that is not valid, so the rest of the app can trust the data
export function normalizeStoredData(data) {
    const settings = isPlainObject(data?.settings) ? data.settings : {};
    return {
        version: STORAGE_VERSION,
        settings: {
            mode: MODES.includes(settings.mode) ? settings.mode : MODES[0],
            gameVariant: GAME_VARIANTS.includes(settings.gameVariant) ? settings.gameVariant : GAME_VARIANTS[0],
            sound: typeof settings.sound === "boolean" ? settings.sound : true,
            confetti: typeof settings.confetti === "boolean" ? settings.confetti : null
        },
        scores: normalizeScores(data?.scores),
        collection: Array.isArray(data?.collection) ? data.collection.filter((id) => typeof id === "string") : []
    };
}

// storage is localStorage, or anything with the same getItem/setItem/removeItem methods
export function loadStoredData(storage) {
    const text = storage.getItem(STORAGE_KEY);
    if (text !== null) {
        return normalizeStoredData(migrateStoredData(parseJson(text, null)));
    }
    const hasLegacyData = Object.values(LEGACY_STORAGE_KEYS).some((key) => storage.getItem(key) !== null);
    if (!hasLegacyData) {
        return normalizeStoredData(null);
    }
    const data = normalizeStoredData(migrateStoredData(readLegacyData(storage)));
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    // Only removed once the new object is saved, so nothing is lost if saving fails
    Object.values(LEGACY_STORAGE_KEYS).forEach((key) => storage.removeItem(key));
    return data;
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

export function getCollection() {
    return new Set(getStoredData().collection);
}

export function isCollected(image, collection = getCollection()) {
    return collection.has(getCollectionId(image));
}

// Adds the logo to the collection. Returns true if it was not collected before.
export function addToCollection(image) {
    const data = getStoredData();
    const id = getCollectionId(image);
    if (data.collection.includes(id)) {
        return false;
    }
    data.collection.push(id);
    saveStoredData();
    return true;
}

// Deletes records (for all game variants) and collected logos for one category
export function resetCategoryProgress(type) {
    const data = getStoredData();
    delete data.scores[type];
    const idsOfType = new Set(filterByType(images, type).map(getCollectionId));
    data.collection = data.collection.filter((id) => !idsOfType.has(id));
    saveStoredData();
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
