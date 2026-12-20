// The bar for the player's level, used by Profil and the game over dialog

import { getLevelProgress } from "../progression.js";
import { getStoredXp } from "../storage.js";

// Fills a .level-bar with the XP towards the next level, and returns the level progress
export function renderLevelBar(barElement) {
    const progress = getLevelProgress(getStoredXp());
    const { xpIntoLevel, xpForNextLevel } = progress;
    barElement.querySelector(".level-bar-fill").style.width = `${(xpIntoLevel / xpForNextLevel) * 100}%`;
    return progress;
}
