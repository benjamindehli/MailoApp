// The menu: the player's avatar and level in the top bar, which leads to Profil, and one row per category with
// buttons for the two games

import { imageTypes, getImageTypeUrl } from "../dataHelpers.js";
import { getAchievementStats, getNextAchievement } from "../achievements.js";
import { getLevelProgress, getLevelTitle } from "../progression.js";
import { navigateTo, PROFILE_ROUTE } from "../router.js";
import { getStoredScores, getCollectionProgress, getStoredXp, getUnlockedAchievements } from "../storage.js";
import { byId, setHidden, createElement, GAMES, createGameIcon, createMasteredIcon } from "./dom.js";
import { openAchievement } from "./profile.js";

export function showMenu(store) {
    store.update((state) => {
        state.screen = "menu";
    });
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
    buttonElement.dataset.type = imageType.type;
    buttonElement.dataset.variant = game.variant;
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

    // How far the category is, with the mastered icon when it is complete (see .image-type.complete)
    const percentElement = createElement("span", "image-type-percent");
    // One label for the icon and the number together, set by renderCategoryProgress
    percentElement.setAttribute("role", "img");
    percentElement.append(createMasteredIcon(), createElement("span", "image-type-percent-value"));

    const headerElement = createElement("div", "image-type-header");
    headerElement.append(iconElement, createElement("h2", "image-type-title", imageType.title), percentElement);

    // The same as the percentage, so only a picture for screen readers
    const barElement = createElement("span", "image-type-bar");
    barElement.setAttribute("aria-hidden", "true");
    barElement.append(createElement("span", "image-type-bar-fill"));

    const actionsElement = createElement("div", "image-type-actions");
    actionsElement.append(...GAMES.map((game) => createActionButton(imageType, game)));

    rowElement.append(headerElement, barElement, actionsElement);
    return rowElement;
}

export function initMenu(store) {
    const menuElement = byId("image-types-menu");
    // The categories never change, so the rows are made once. renderMenu fills in the records and counts.
    menuElement.append(...imageTypes.map(createCategoryRow));
    menuElement.addEventListener("click", (event) => {
        const buttonElement = event.target.closest(".image-type-action");
        if (buttonElement) {
            const { type, variant } = buttonElement.dataset;
            navigateTo({ screen: "game", type, variant });
        }
    });
    byId("player-level").addEventListener("click", () => navigateTo(PROFILE_ROUTE));
    byId("next-achievement").addEventListener("click", (event) => {
        openAchievement(store, event.currentTarget.dataset.id);
    });
}

// "Neste mål": the achievement the player is closest to, with the progress towards it
function renderNextAchievement() {
    const buttonElement = byId("next-achievement");
    const next = getNextAchievement(getAchievementStats(), Object.keys(getUnlockedAchievements()));
    setHidden(buttonElement, !next);
    if (!next) {
        return;
    }
    const { achievement, current, target } = next;
    buttonElement.dataset.id = achievement.id;
    byId("next-achievement-title").textContent = achievement.title;
    byId("next-achievement-description").textContent = achievement.description;
    byId("next-achievement-progress").textContent = `${current} / ${target}`;
    // A bar only where there is more than one step to go, as in Profil
    setHidden(byId("next-achievement-bar"), target === 1);
    byId("next-achievement-bar-fill").style.width = `${(current / target) * 100}%`;
    buttonElement.setAttribute(
        "aria-label",
        `Neste mål: ${achievement.title}. ${achievement.description}. ${current} av ${target}.`
    );
}

// The avatar in the top bar: the XP towards the next level as a ring (see .player-avatar-ring), and the level
function renderPlayerLevel() {
    const { level, xpIntoLevel, xpForNextLevel } = getLevelProgress(getStoredXp());
    byId("player-avatar-ring").style.setProperty("--progress", xpIntoLevel / xpForNextLevel);
    byId("player-level-number").textContent = level;
    // The ring and the badge are only pictures, so the button's label says it all
    byId("player-level").setAttribute(
        "aria-label",
        `Profil. Nivå ${level}, ${getLevelTitle(level)}. ${xpIntoLevel} av ${xpForNextLevel} XP til nivå ${level + 1}`
    );
}

const percentFormat = new Intl.NumberFormat("nb-NO", { style: "percent" });

// The share of the category caught, counting each game, so a logo caught in both games counts twice. Rounded
// down, so 100 % only shows when every logo is mastered.
function renderCategoryProgress(rowElement, caughtByVariant, mastered, total) {
    const caught = Object.values(caughtByVariant).reduce((sum, count) => sum + count, 0);
    const share = total > 0 ? caught / (total * GAMES.length) : 0;
    const isComplete = total > 0 && mastered === total;
    rowElement.classList.toggle("complete", isComplete);
    rowElement.querySelector(".image-type-bar-fill").style.width = `${share * 100}%`;
    const percent = percentFormat.format(Math.floor(share * 100) / 100);
    const percentElement = rowElement.querySelector(".image-type-percent");
    percentElement.querySelector(".image-type-percent-value").textContent = percent;
    // Screen readers hear it after the title, e.g. "Fylke, 42 % fullført" or "Fylke, alle mestret"
    percentElement.setAttribute("aria-label", isComplete ? "alle mestret" : `${percent} fullført`);
}

export function renderMenu(state) {
    const isVisible = state.screen === "menu";
    setHidden(byId("image-types-menu-screen"), !isVisible);
    if (!isVisible) {
        return;
    }
    renderPlayerLevel();
    renderNextAchievement();

    byId("image-types-menu")
        .querySelectorAll(".image-type")
        .forEach((rowElement) => {
            const type = rowElement.dataset.type;
            const { caught: caughtByVariant, mastered, total } = getCollectionProgress(type);
            renderCategoryProgress(rowElement, caughtByVariant, mastered, total);
            rowElement.querySelectorAll(".image-type-action").forEach((buttonElement) => {
                const { variant } = buttonElement.dataset;
                const { highScore } = getStoredScores(type, variant);
                const caught = caughtByVariant[variant];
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
