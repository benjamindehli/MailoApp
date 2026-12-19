// The menu: one row per category, with buttons for the two games and the collection

import { imageTypes, getImageTypeUrl, getImageName } from "../dataHelpers.js";
import { isEffectEnabled, setEffectEnabled, playCorrectSound, confettiFromElement } from "../effects.js";
import { getLevelProgress } from "../progression.js";
import { navigateTo } from "../router.js";
import {
    GAME_VARIANT_GUESS_NAME,
    GAME_VARIANT_GUESS_LOGO,
    getStoredScores,
    getStoredXp,
    getCollectionProgress
} from "../storage.js";
import { byId, setHidden, setPressed } from "./dom.js";

const EFFECT_NAMES = { sound: "Lyd", confetti: "Konfetti" };

export function showMenu(store) {
    store.update((state) => {
        state.screen = "menu";
    });
}

function createElement(tagName, className, textContent = "") {
    const element = document.createElement(tagName);
    element.classList.add(className);
    element.textContent = textContent;
    return element;
}

// route: where the button leads. The visible label is short, so the category is added for screen readers.
function createActionButton(imageType, label, route) {
    const buttonElement = createElement("button", "image-type-action");
    buttonElement.dataset.route = JSON.stringify(route);
    buttonElement.dataset.label = `${label}, ${imageType.title}`;
    buttonElement.append(createElement("span", "image-type-action-label", label));
    if (route.screen === "game") {
        buttonElement.append(createElement("span", "image-type-action-record"));
    }
    return buttonElement;
}

// Two bars on top of each other: light for the logos caught in at least one game, gold for those caught in both
function createCollectionProgress() {
    const progressElement = createElement("div", "image-type-progress");
    // One label for screen readers instead of the bar and the short numbers
    progressElement.setAttribute("role", "img");
    const barElement = createElement("div", "image-type-progress-bar");
    barElement.append(
        createElement("div", "image-type-progress-collected"),
        createElement("div", "image-type-progress-mastered")
    );
    progressElement.append(barElement, createElement("span", "image-type-progress-text"));
    return progressElement;
}

// E.g. "4/15 · 2 ★★", or "15/15 ★★" when all are mastered
function getCollectionProgressShortText({ collected, mastered, total }) {
    if (mastered === total) {
        return `${total}/${total} ★★`;
    }
    return mastered > 0 ? `${collected}/${total} · ${mastered} ★★` : `${collected}/${total}`;
}

function renderCollectionProgress(progressElement, type) {
    const progress = getCollectionProgress(type);
    const { collected, mastered, total } = progress;
    const percent = (count) => `${(count / total) * 100}%`;
    progressElement.querySelector(".image-type-progress-collected").style.width = percent(collected);
    progressElement.querySelector(".image-type-progress-mastered").style.width = percent(mastered);
    progressElement.querySelector(".image-type-progress-text").textContent = getCollectionProgressShortText(progress);
    progressElement.classList.toggle("complete", mastered === total);
    progressElement.setAttribute("aria-label", `${collected} av ${total} samlet, ${mastered} mestret`);
}

function createCategoryRow(imageType) {
    const { type } = imageType;
    const rowElement = createElement("li", "image-type");
    rowElement.dataset.type = type;

    const iconElement = createElement("img", "image-type-icon");
    iconElement.setAttribute("src", getImageTypeUrl(imageType));
    iconElement.setAttribute("alt", "");

    const textElement = createElement("div", "image-type-text");
    textElement.append(
        createElement("h2", "image-type-title", imageType.title),
        createCollectionProgress()
    );

    const headerElement = createElement("div", "image-type-header");
    headerElement.append(iconElement, textElement);

    const actionsElement = createElement("div", "image-type-actions");
    actionsElement.append(
        createActionButton(imageType, "Gjett navn", { screen: "game", type, variant: GAME_VARIANT_GUESS_NAME }),
        createActionButton(imageType, `Gjett ${getImageName(imageType)}`, {
            screen: "game",
            type,
            variant: GAME_VARIANT_GUESS_LOGO
        }),
        createActionButton(imageType, "Samling", { screen: "collection", type })
    );

    rowElement.append(headerElement, actionsElement);
    return rowElement;
}

export function initMenu(store) {
    const menuElement = byId("image-types-menu");
    // The categories never change, so the rows are made once. renderMenu fills in records and progress.
    menuElement.append(...imageTypes.map(createCategoryRow));
    menuElement.addEventListener("click", (event) => {
        const buttonElement = event.target.closest(".image-type-action");
        if (buttonElement) {
            navigateTo(JSON.parse(buttonElement.dataset.route));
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

function renderPlayerLevel() {
    const { level, xpIntoLevel, xpForNextLevel } = getLevelProgress(getStoredXp());
    byId("player-level-number").textContent = `Nivå ${level}`;
    byId("player-level-xp").textContent = `${xpIntoLevel} / ${xpForNextLevel} XP`;
    byId("player-level-bar-fill").style.width = `${(xpIntoLevel / xpForNextLevel) * 100}%`;
    const barElement = byId("player-level-bar");
    barElement.setAttribute("aria-label", `XP til nivå ${level + 1}`);
    barElement.setAttribute("aria-valuemax", xpForNextLevel);
    barElement.setAttribute("aria-valuenow", xpIntoLevel);
    barElement.setAttribute("aria-valuetext", `${xpIntoLevel} av ${xpForNextLevel} XP`);
}

export function renderMenu(state) {
    const isVisible = state.screen === "menu";
    setHidden(byId("image-types-menu-screen"), !isVisible);
    if (!isVisible) {
        return;
    }
    renderPlayerLevel();

    byId("image-types-menu")
        .querySelectorAll(".image-type")
        .forEach((rowElement) => {
            const type = rowElement.dataset.type;
            renderCollectionProgress(rowElement.querySelector(".image-type-progress"), type);
            rowElement.querySelectorAll(".image-type-action").forEach((buttonElement) => {
                const route = JSON.parse(buttonElement.dataset.route);
                let ariaLabel = buttonElement.dataset.label;
                if (route.screen === "game") {
                    const { highScore } = getStoredScores(type, route.variant);
                    buttonElement.querySelector(".image-type-action-record").textContent = `Rekord ${highScore}`;
                    ariaLabel += `, rekord ${highScore} poeng`;
                }
                buttonElement.setAttribute("aria-label", ariaLabel);
            });
        });

    document.querySelectorAll(".effect-button").forEach((buttonElement) => {
        const effect = buttonElement.dataset.effect;
        const enabled = isEffectEnabled(effect);
        buttonElement.textContent = `${EFFECT_NAMES[effect]}: ${enabled ? "På" : "Av"}`;
        setPressed(buttonElement, enabled);
    });
}
