const SCORES_STORAGE_KEY = "mailoapp-scores";
const MODE_STORAGE_KEY = "mailoapp-mode";
const GAME_VARIANT_STORAGE_KEY = "mailoapp-game-variant";

const GAME_VARIANT_GUESS_NAME = "guess-name";
const GAME_VARIANT_GUESS_LOGO = "guess-logo";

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

function getStoredScores(type, variant) {
    const scores = getAllStoredScores()[getScoresKey(type, variant)];
    return {
        highScore: scores?.highScore || 0,
        longestStreak: scores?.longestStreak || 0
    };
}

function saveStoredScores(type, variant, scores) {
    const allScores = getAllStoredScores();
    allScores[getScoresKey(type, variant)] = scores;
    try {
        localStorage.setItem(SCORES_STORAGE_KEY, JSON.stringify(allScores));
    } catch {
        // Storage can be unavailable (e.g. private browsing). The game still works, records are just not kept.
    }
}

function getStoredSetting(key, allowedValues) {
    try {
        const value = localStorage.getItem(key);
        return allowedValues.includes(value) ? value : allowedValues[0];
    } catch {
        return allowedValues[0];
    }
}

function saveStoredSetting(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch {
        // Ignore, see saveStoredScores
    }
}

function getStoredMode() {
    return getStoredSetting(MODE_STORAGE_KEY, ["training", "game"]);
}

function saveStoredMode(mode) {
    saveStoredSetting(MODE_STORAGE_KEY, mode);
}

function getStoredGameVariant() {
    return getStoredSetting(GAME_VARIANT_STORAGE_KEY, [GAME_VARIANT_GUESS_NAME, GAME_VARIANT_GUESS_LOGO]);
}

function saveStoredGameVariant(variant) {
    saveStoredSetting(GAME_VARIANT_STORAGE_KEY, variant);
}
