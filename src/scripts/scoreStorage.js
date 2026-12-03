const SCORES_STORAGE_KEY = "mailoapp-scores";
const MODE_STORAGE_KEY = "mailoapp-mode";

function getAllStoredScores() {
    try {
        return JSON.parse(localStorage.getItem(SCORES_STORAGE_KEY)) || {};
    } catch {
        return {};
    }
}

function getStoredScores(type) {
    const scores = getAllStoredScores()[type];
    return {
        highScore: scores?.highScore || 0,
        longestStreak: scores?.longestStreak || 0
    };
}

function saveStoredScores(type, scores) {
    const allScores = getAllStoredScores();
    allScores[type] = scores;
    try {
        localStorage.setItem(SCORES_STORAGE_KEY, JSON.stringify(allScores));
    } catch {
        // Storage can be unavailable (e.g. private browsing). The game still works, records are just not kept.
    }
}

function getStoredMode() {
    try {
        return localStorage.getItem(MODE_STORAGE_KEY) === "game" ? "game" : "training";
    } catch {
        return "training";
    }
}

function saveStoredMode(mode) {
    try {
        localStorage.setItem(MODE_STORAGE_KEY, mode);
    } catch {
        // Ignore, see saveStoredScores
    }
}
