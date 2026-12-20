// The menu: the player's level, which leads to Profil, and one row per category with buttons for the two games

import { images, imageTypes, filterByType, getImageTypeUrl, getImageName } from "../dataHelpers.js";
import { navigateTo, PROFILE_ROUTE } from "../router.js";
import { GAME_VARIANT_GUESS_NAME, GAME_VARIANT_GUESS_LOGO, getStoredScores, getCaughtCount } from "../storage.js";
import { byId, setHidden } from "./dom.js";
import { renderLevelBar } from "./progressBars.js";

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

// An icon and a number, e.g. the trophy and the record. The button's label says the same for screen readers.
function createStat(className, iconName) {
    const statElement = createElement("span", className);
    const iconElement = createElement("img", "image-type-action-icon");
    iconElement.setAttribute("src", `src/assets/icons/${iconName}.svg`);
    iconElement.setAttribute("alt", "");
    statElement.append(iconElement, createElement("span", "image-type-action-value"));
    return statElement;
}

// route: where the button leads. Under the name of the game are the record and how many are caught in it.
function createActionButton(imageType, label, route) {
    const buttonElement = createElement("button", "image-type-action");
    buttonElement.dataset.route = JSON.stringify(route);
    buttonElement.dataset.label = `${label}, ${imageType.title}`;
    const statsElement = createElement("span", "image-type-action-stats");
    statsElement.setAttribute("aria-hidden", "true");
    statsElement.append(
        createStat("image-type-action-record", "trophy"),
        createStat("image-type-action-caught", "collection")
    );
    buttonElement.append(createElement("span", "image-type-action-label", label), statsElement);
    return buttonElement;
}

function createCategoryRow(imageType) {
    const { type } = imageType;
    const rowElement = createElement("li", "image-type");
    rowElement.dataset.type = type;

    const iconElement = createElement("img", "image-type-icon");
    iconElement.setAttribute("src", getImageTypeUrl(imageType));
    iconElement.setAttribute("alt", "");

    const headerElement = createElement("div", "image-type-header");
    headerElement.append(iconElement, createElement("h2", "image-type-title", imageType.title));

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
    // The categories never change, so the rows are made once. renderMenu fills in the records and counts.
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
            const total = filterByType(images, type).length;
            rowElement.querySelectorAll(".image-type-action").forEach((buttonElement) => {
                const { variant } = JSON.parse(buttonElement.dataset.route);
                const { highScore } = getStoredScores(type, variant);
                const caught = getCaughtCount(type, variant);
                const setValue = (selector, value) => {
                    buttonElement.querySelector(`${selector} .image-type-action-value`).textContent = value;
                };
                setValue(".image-type-action-record", highScore);
                setValue(".image-type-action-caught", `${caught}/${total}`);
                buttonElement.setAttribute(
                    "aria-label",
                    `${buttonElement.dataset.label}, rekord ${highScore} poeng, ${caught} av ${total} samlet`
                );
            });
        });
}
