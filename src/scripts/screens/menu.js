// The menu: the player's avatar and level in the top bar, which leads to Profil, and one row per category with
// buttons for the two games

import { images, imageTypes, filterByType, getImageTypeUrl } from "../dataHelpers.js";
import { getLevelProgress } from "../progression.js";
import { navigateTo, PROFILE_ROUTE } from "../router.js";
import { getStoredScores, getCaughtCount, getStoredXp } from "../storage.js";
import { byId, setHidden, GAMES, createGameIcon } from "./dom.js";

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

// Opens the game for the category. Under the game's icon and name are the record and how many are caught in it.
function createActionButton(imageType, game) {
    const buttonElement = createElement("button", "image-type-action");
    buttonElement.dataset.route = JSON.stringify({ screen: "game", type: imageType.type, variant: game.variant });
    buttonElement.dataset.label = `${game.name}, ${imageType.title}`;
    const statsElement = createElement("span", "image-type-action-stats");
    statsElement.setAttribute("aria-hidden", "true");
    statsElement.append(
        createStat("image-type-action-record", "trophy"),
        createStat("image-type-action-caught", "collection")
    );
    const labelElement = createElement("span", "image-type-action-label");
    labelElement.append(createGameIcon(game), game.name);
    buttonElement.append(labelElement, statsElement);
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
    actionsElement.append(...GAMES.map((game) => createActionButton(imageType, game)));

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

// The avatar in the top bar: the XP towards the next level as a ring (see .player-avatar-ring), and the level
function renderPlayerLevel() {
    const { level, xpIntoLevel, xpForNextLevel } = getLevelProgress(getStoredXp());
    byId("player-avatar-ring").style.setProperty("--progress", xpIntoLevel / xpForNextLevel);
    byId("player-level-number").textContent = level;
    // The ring and the badge are only pictures, so the button's label says it all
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
