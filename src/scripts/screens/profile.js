// Profil: the player's level and stats, the collection for each category, the achievements, and the sound and
// confetti settings

import { ACHIEVEMENTS, getAchievementProgress, getAchievementStats } from "../achievements.js";
import { images, imageTypes, filterByType, getImageTypeUrl } from "../dataHelpers.js";
import { isEffectEnabled, setEffectEnabled, playCorrectSound, confettiFromElement } from "../effects.js";
import { navigateTo, goBackToMenu } from "../router.js";
import {
    getPlayerStats,
    getStoredXp,
    getUnlockedAchievements,
    getCaughtCount,
    getCollectionProgress
} from "../storage.js";
import { byId, setHidden, setPressed, formatDate, GAMES, getGame, createGameIcon } from "./dom.js";
import { renderLevelBar } from "./progressBars.js";

const EFFECT_NAMES = { sound: "Lyd", confetti: "Konfetti" };

export function showProfile(store) {
    store.update((state) => {
        state.screen = "profile";
    });
    byId("profile-content").scrollTop = 0;
}

function createElement(tagName, className, textContent = "") {
    const element = document.createElement(tagName);
    element.classList.add(className);
    element.textContent = textContent;
    return element;
}

// A button that opens Samling for a category. renderCollections fills in how many are caught and mastered.
function createCollectionRow(imageType) {
    const buttonElement = createElement("button", "profile-collection");
    buttonElement.dataset.type = imageType.type;

    const iconElement = createElement("img", "profile-collection-icon");
    iconElement.setAttribute("src", getImageTypeUrl(imageType));
    iconElement.setAttribute("alt", "");

    const textElement = createElement("span", "profile-collection-text");
    const countsElement = createElement("span", "profile-collection-counts");
    GAMES.forEach((game) => {
        const countElement = createElement("span", "profile-collection-count");
        countElement.dataset.variant = game.variant;
        countElement.append(createGameIcon(game), createElement("span", "profile-collection-count-text"));
        countsElement.append(countElement);
    });
    countsElement.append(createElement("span", "profile-collection-count-mastered"));
    textElement.append(createElement("span", "profile-collection-title", imageType.title), countsElement);

    const arrowElement = createElement("span", "profile-collection-arrow", "›");
    arrowElement.setAttribute("aria-hidden", "true");

    buttonElement.append(iconElement, textElement, arrowElement);
    const itemElement = createElement("li", "profile-collections-item");
    itemElement.append(buttonElement);
    return itemElement;
}

// The icon, title, description and XP never change. renderAchievements fills in the date or the progress.
function createAchievementRow(achievement) {
    const rowElement = createElement("li", "profile-achievement");
    rowElement.dataset.id = achievement.id;
    const iconElement = createElement("img", "profile-achievement-icon");
    iconElement.setAttribute("src", "src/assets/icons/trophy.svg");
    iconElement.setAttribute("alt", "");

    const textElement = createElement("div", "profile-achievement-text");
    textElement.append(
        createElement("span", "profile-achievement-title", achievement.title),
        createElement("span", "profile-achievement-description", achievement.description)
    );

    const statusElement = createElement("div", "profile-achievement-status");
    const barElement = createElement("span", "profile-achievement-bar");
    barElement.setAttribute("aria-hidden", "true");
    barElement.append(createElement("span", "profile-achievement-bar-fill"));
    statusElement.append(
        createElement("span", "profile-achievement-xp", `+${achievement.xp} XP`),
        createElement("span", "profile-achievement-progress"),
        barElement
    );

    rowElement.append(iconElement, textElement, statusElement);
    return rowElement;
}

export function initProfile(store) {
    byId("profile-achievements").append(...ACHIEVEMENTS.map(createAchievementRow));

    byId("profile-back-button").addEventListener("click", goBackToMenu);

    const collectionsElement = byId("profile-collections");
    // The categories never change, so the rows are made once. renderProfile fills in the progress.
    collectionsElement.append(...imageTypes.map(createCollectionRow));
    collectionsElement.addEventListener("click", (event) => {
        const buttonElement = event.target.closest(".profile-collection");
        if (buttonElement) {
            navigateTo({ screen: "collection", type: buttonElement.dataset.type });
        }
    });

    document.querySelectorAll(".effect-button").forEach((buttonElement) => {
        buttonElement.addEventListener("click", () => {
            const effect = buttonElement.dataset.effect;
            const enabled = !isEffectEnabled(effect);
            store.update(() => setEffectEnabled(effect, enabled));
            // Give a small preview when turned on
            if (enabled && effect === "sound") {
                playCorrectSound();
            } else if (enabled && effect === "confetti") {
                confettiFromElement(buttonElement);
            }
        });
    });
}

function renderLevel() {
    const barElement = byId("profile-level-bar");
    const { level, xpIntoLevel, xpForNextLevel } = renderLevelBar(barElement);
    byId("profile-level-number").textContent = `Nivå ${level}`;
    byId("profile-level-xp").textContent = `${xpIntoLevel} / ${xpForNextLevel} XP til nivå ${level + 1}`;
    byId("profile-total-xp").textContent = `${getStoredXp()} XP totalt`;
    barElement.setAttribute("aria-label", `XP til nivå ${level + 1}`);
    barElement.setAttribute("aria-valuemax", xpForNextLevel);
    barElement.setAttribute("aria-valuenow", xpIntoLevel);
    barElement.setAttribute("aria-valuetext", `${xpIntoLevel} av ${xpForNextLevel} XP`);
}

// Unlocked achievements show when, the rest how far the player has come
function renderAchievements() {
    const unlocked = getUnlockedAchievements();
    const stats = getAchievementStats();
    const unlockedCount = ACHIEVEMENTS.filter(({ id }) => id in unlocked).length;
    byId("profile-achievements-count").textContent = `${unlockedCount} / ${ACHIEVEMENTS.length}`;
    ACHIEVEMENTS.forEach((achievement) => {
        const rowElement = byId("profile-achievements").querySelector(`[data-id="${achievement.id}"]`);
        const date = unlocked[achievement.id];
        rowElement.classList.toggle("unlocked", Boolean(date));
        const progressElement = rowElement.querySelector(".profile-achievement-progress");
        const barElement = rowElement.querySelector(".profile-achievement-bar");
        if (date) {
            progressElement.textContent = formatDate(date);
            setHidden(barElement, true);
            return;
        }
        const { current, target } = getAchievementProgress(achievement, stats);
        progressElement.textContent = `${current} / ${target}`;
        // A bar only where there is more than one step to go, e.g. not for "Første fangst"
        setHidden(barElement, target === 1);
        barElement.firstChild.style.width = `${(current / target) * 100}%`;
    });
}

// E.g. "8 av 15 i Gjett navn", "3 av 15 i Gjett bilde" and "★★ 2 mestret"
function renderCollections() {
    byId("profile-collections")
        .querySelectorAll(".profile-collection")
        .forEach((buttonElement) => {
            const { type } = buttonElement.dataset;
            const total = filterByType(images, type).length;
            buttonElement.querySelectorAll(".profile-collection-count").forEach((countElement) => {
                const { variant } = countElement.dataset;
                const text = `${getCaughtCount(type, variant)} av ${total} i ${getGame(variant).name}`;
                countElement.querySelector(".profile-collection-count-text").textContent = text;
            });
            const masteredElement = buttonElement.querySelector(".profile-collection-count-mastered");
            masteredElement.textContent = `★★ ${getCollectionProgress(type).mastered} mestret`;
        });
}

function renderStats() {
    const { collected, mastered, total, longestStreak } = getPlayerStats();
    byId("profile-stat-collected").textContent = `${collected} / ${total}`;
    byId("profile-stat-mastered").textContent = `${mastered} / ${total}`;
    byId("profile-stat-streak").textContent = longestStreak;
}

export function renderProfile(state) {
    const isVisible = state.screen === "profile";
    setHidden(byId("profile-screen"), !isVisible);
    if (!isVisible) {
        return;
    }
    renderLevel();
    renderStats();
    renderCollections();
    renderAchievements();

    document.querySelectorAll(".effect-button").forEach((buttonElement) => {
        const effect = buttonElement.dataset.effect;
        const enabled = isEffectEnabled(effect);
        buttonElement.textContent = `${EFFECT_NAMES[effect]}: ${enabled ? "På" : "Av"}`;
        setPressed(buttonElement, enabled);
    });
}
