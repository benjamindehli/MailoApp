// Profil: the player's level and stats, the collection for each category, and the sound and confetti settings

import { imageTypes, getImageTypeUrl } from "../dataHelpers.js";
import { isEffectEnabled, setEffectEnabled, playCorrectSound, confettiFromElement } from "../effects.js";
import { navigateTo, goBackToMenu } from "../router.js";
import { getPlayerStats, getStoredXp } from "../storage.js";
import { byId, setHidden, setPressed } from "./dom.js";
import {
    createCollectionProgress,
    renderCollectionProgress,
    getCollectionProgressLabel,
    renderLevelBar
} from "./progressBars.js";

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

// A button that opens Samling for a category
function createCollectionRow(imageType) {
    const buttonElement = createElement("button", "profile-collection");
    buttonElement.dataset.type = imageType.type;

    const iconElement = createElement("img", "profile-collection-icon");
    iconElement.setAttribute("src", getImageTypeUrl(imageType));
    iconElement.setAttribute("alt", "");

    const textElement = createElement("span", "profile-collection-text");
    textElement.append(createElement("span", "profile-collection-title", imageType.title), createCollectionProgress());

    const arrowElement = createElement("span", "profile-collection-arrow", "›");
    arrowElement.setAttribute("aria-hidden", "true");

    buttonElement.append(iconElement, textElement, arrowElement);
    const itemElement = createElement("li", "profile-collections-item");
    itemElement.append(buttonElement);
    return itemElement;
}

export function initProfile(store) {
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

    byId("profile-collections")
        .querySelectorAll(".profile-collection")
        .forEach((buttonElement) => {
            const { type } = buttonElement.dataset;
            renderCollectionProgress(buttonElement.querySelector(".collection-progress"), type);
            const title = buttonElement.querySelector(".profile-collection-title").textContent;
            buttonElement.setAttribute("aria-label", `Samling for ${title}, ${getCollectionProgressLabel(type)}`);
        });

    document.querySelectorAll(".effect-button").forEach((buttonElement) => {
        const effect = buttonElement.dataset.effect;
        const enabled = isEffectEnabled(effect);
        buttonElement.textContent = `${EFFECT_NAMES[effect]}: ${enabled ? "På" : "Av"}`;
        setPressed(buttonElement, enabled);
    });
}
