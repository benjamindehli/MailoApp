// The menu: the player's level, which leads to Profil, and one row per category with buttons for the two games

import { imageTypes, getImageTypeUrl, getImageName } from "../dataHelpers.js";
import { navigateTo, PROFILE_ROUTE } from "../router.js";
import { GAME_VARIANT_GUESS_NAME, GAME_VARIANT_GUESS_LOGO, getStoredScores } from "../storage.js";
import { byId, setHidden } from "./dom.js";
import { createCollectionProgress, renderCollectionProgress, renderLevelBar } from "./progressBars.js";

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
    buttonElement.append(
        createElement("span", "image-type-action-label", label),
        createElement("span", "image-type-action-record")
    );
    return buttonElement;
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
        })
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
    byId("player-level").addEventListener("click", () => navigateTo(PROFILE_ROUTE));
}

function renderPlayerLevel() {
    const { level, xpIntoLevel, xpForNextLevel } = renderLevelBar(byId("player-level-bar"));
    byId("player-level-number").textContent = `Nivå ${level}`;
    byId("player-level-xp").textContent = `${xpIntoLevel} / ${xpForNextLevel} XP`;
    // The bar is inside a button, so the button's label says it all
    byId("player-level").setAttribute(
        "aria-label",
        `Profil. Nivå ${level}, ${xpIntoLevel} av ${xpForNextLevel} XP til nivå ${level + 1}`
    );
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
            renderCollectionProgress(rowElement.querySelector(".collection-progress"), type);
            rowElement.querySelectorAll(".image-type-action").forEach((buttonElement) => {
                const { variant } = JSON.parse(buttonElement.dataset.route);
                const { highScore } = getStoredScores(type, variant);
                buttonElement.querySelector(".image-type-action-record").textContent = `Rekord ${highScore}`;
                buttonElement.setAttribute("aria-label", `${buttonElement.dataset.label}, rekord ${highScore} poeng`);
            });
        });
}
