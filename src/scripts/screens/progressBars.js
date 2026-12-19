// The bars for the player's level and for how much of a category is collected, used by the menu and Profil

import { getLevelProgress } from "../progression.js";
import { getCollectionProgress, getStoredXp } from "../storage.js";

function createElement(tagName, className) {
    const element = document.createElement(tagName);
    element.classList.add(className);
    return element;
}

// Two bars on top of each other: light for the logos caught in at least one game, gold for those caught in both
export function createCollectionProgress() {
    const progressElement = createElement("div", "collection-progress");
    // One label for screen readers instead of the bar and the short numbers
    progressElement.setAttribute("role", "img");
    const barElement = createElement("div", "collection-progress-bar");
    barElement.append(
        createElement("div", "collection-progress-collected"),
        createElement("div", "collection-progress-mastered")
    );
    progressElement.append(barElement, createElement("span", "collection-progress-text"));
    return progressElement;
}

// E.g. "4/15 · 2 ★★", or "15/15 ★★" when all are mastered
function getCollectionProgressShortText({ collected, mastered, total }) {
    if (mastered === total) {
        return `${total}/${total} ★★`;
    }
    return mastered > 0 ? `${collected}/${total} · ${mastered} ★★` : `${collected}/${total}`;
}

// E.g. "4 av 15 samlet, 2 mestret"
export function getCollectionProgressLabel(type) {
    const { collected, mastered, total } = getCollectionProgress(type);
    return `${collected} av ${total} samlet, ${mastered} mestret`;
}

export function renderCollectionProgress(progressElement, type) {
    const progress = getCollectionProgress(type);
    const { mastered, total } = progress;
    const percent = (count) => `${(count / total) * 100}%`;
    progressElement.querySelector(".collection-progress-collected").style.width = percent(progress.collected);
    progressElement.querySelector(".collection-progress-mastered").style.width = percent(mastered);
    progressElement.querySelector(".collection-progress-text").textContent = getCollectionProgressShortText(progress);
    progressElement.classList.toggle("complete", mastered === total);
    progressElement.setAttribute("aria-label", getCollectionProgressLabel(type));
}

// Fills a .level-bar with the XP towards the next level, and returns the level progress
export function renderLevelBar(barElement) {
    const progress = getLevelProgress(getStoredXp());
    const { xpIntoLevel, xpForNextLevel } = progress;
    barElement.querySelector(".level-bar-fill").style.width = `${(xpIntoLevel / xpForNextLevel) * 100}%`;
    return progress;
}
