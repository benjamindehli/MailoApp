// Profil: the player's level and stats, and tabs for the collection in each category and for the achievements

import { getAchievements, getAchievementProgress, getAchievementStats } from "../achievements.js";
import { images, imageTypes, filterByType, getImageTypeUrl } from "../dataHelpers.js";
import { navigateTo, goBackToMenu, PROFILE_ROUTE } from "../router.js";
import {
    getPlayerStats,
    getStoredXp,
    getUnlockedAchievements,
    getCaughtCount,
    getCollectionProgress
} from "../storage.js";
import {
    byId,
    setHidden,
    createElement,
    formatDate,
    GAMES,
    getGame,
    createGameIcon,
    createMasteredIcon
} from "./dom.js";
import { renderLevelBar } from "./progressBars.js";
import { getLevelTitle, getNextLevelTitle } from "../progression.js";

// An achievement to scroll to when Profil opens, see openAchievement
let achievementToShow = null;

export function showProfile(store) {
    store.update((state) => {
        state.screen = "profile";
    });
    byId("profile-scroll").scrollTop = 0;
    if (achievementToShow) {
        const rowElement = byId("profile-achievements").querySelector(`[data-id="${achievementToShow}"]`);
        rowElement?.scrollIntoView({ block: "center" });
        // A short glow, so it is easy to see which one it is
        rowElement?.animate([{ backgroundColor: "rgba(253, 214, 99, 0.25)" }, { backgroundColor: "transparent" }], {
            duration: 1600,
            easing: "ease-out"
        });
        achievementToShow = null;
    }
}

// Opens Profil at the achievement, in the Prestasjoner tab. Used by the next goal on the menu.
export function openAchievement(store, id) {
    store.update((state) => {
        state.profileTab = "achievements";
    });
    achievementToShow = id;
    navigateTo(PROFILE_ROUTE);
}

// A button that opens Samling for a category. renderCollections fills in how many are caught and mastered.
function createCollectionRow(imageType) {
    const buttonElement = createElement("button", "profile-collection");
    buttonElement.dataset.type = imageType.type;

    const iconElement = createElement("img", "profile-collection-icon");
    iconElement.setAttribute("src", getImageTypeUrl(imageType));
    iconElement.setAttribute("alt", "");

    const textElement = createElement("span", "profile-collection-text");
    // The short numbers are for the eye. The button's label says the same in words.
    const countsElement = createElement("span", "profile-collection-counts");
    countsElement.setAttribute("aria-hidden", "true");
    GAMES.forEach((game) => {
        const countElement = createElement("span", "profile-collection-count");
        countElement.dataset.variant = game.variant;
        countElement.append(createGameIcon(game), createElement("span", "profile-collection-count-text"));
        countsElement.append(countElement);
    });
    const masteredElement = createElement("span", "profile-collection-count-mastered");
    masteredElement.append(createMasteredIcon(), createElement("span", "profile-collection-count-text"));
    countsElement.append(masteredElement);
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
    rowElement.classList.add(`tier-${achievement.tier}`);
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

const PROFILE_TABS = ["collections", "achievements"];

function showTab(store, tab) {
    store.update((state) => {
        state.profileTab = tab;
    });
}

export function initProfile(store) {
    const tabElements = [...document.querySelectorAll(".profile-tab")];
    tabElements.forEach((tabElement) => {
        tabElement.addEventListener("click", () => showTab(store, tabElement.dataset.tab));
    });
    // The arrow keys move between the tabs, as in other tab lists
    document.querySelector(".profile-tabs").addEventListener("keydown", (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) {
            return;
        }
        const index = PROFILE_TABS.indexOf(store.state.profileTab);
        const tab = PROFILE_TABS[(index + step + PROFILE_TABS.length) % PROFILE_TABS.length];
        showTab(store, tab);
        tabElements.find((tabElement) => tabElement.dataset.tab === tab).focus();
    });

    byId("profile-achievements").append(...getAchievements().map(createAchievementRow));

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
}

function renderLevel() {
    const barElement = byId("profile-level-bar");
    const { level, xpIntoLevel, xpForNextLevel } = renderLevelBar(barElement);
    byId("profile-level-number").textContent = `Nivå ${level}`;
    byId("profile-level-title").textContent = getLevelTitle(level);
    const nextTitle = getNextLevelTitle(level);
    byId("profile-next-title").textContent = nextTitle
        ? `Neste tittel: ${nextTitle.title} på nivå ${nextTitle.level}`
        : "Du har den høyeste tittelen!";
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
    const achievements = getAchievements();
    const unlockedCount = achievements.filter(({ id }) => id in unlocked).length;
    byId("profile-achievements-count").textContent = `${unlockedCount}/${achievements.length}`;
    achievements.forEach((achievement) => {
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

// E.g. "8/15" in Gjett navn, "3/15" in Gjett bilde and 2 mestret, with the label
// "Fylkesvåpen. 8 av 15 i Gjett navn, 3 av 15 i Gjett bilde, 2 mestret"
function renderCollections() {
    byId("profile-collections")
        .querySelectorAll(".profile-collection")
        .forEach((buttonElement) => {
            const { type } = buttonElement.dataset;
            const total = filterByType(images, type).length;
            const labels = [];
            buttonElement.querySelectorAll(".profile-collection-count").forEach((countElement) => {
                const { variant } = countElement.dataset;
                const caught = getCaughtCount(type, variant);
                countElement.querySelector(".profile-collection-count-text").textContent = `${caught}/${total}`;
                labels.push(`${caught} av ${total} i ${getGame(variant).name}`);
            });
            const { mastered } = getCollectionProgress(type);
            const masteredElement = buttonElement.querySelector(".profile-collection-count-mastered");
            masteredElement.querySelector(".profile-collection-count-text").textContent = mastered;
            const title = buttonElement.querySelector(".profile-collection-title").textContent;
            buttonElement.setAttribute("aria-label", `${title}. ${labels.join(", ")}, ${mastered} mestret`);
        });
}

// E.g. "188 samlet · 3 mestret · 40 på rad"
function renderStats() {
    const { collected, mastered, longestStreak } = getPlayerStats();
    byId("profile-stats").textContent = `${collected} samlet · ${mastered} mestret · ${longestStreak} på rad`;
}

// Only the selected tab is in the tab order, and only its panel is shown
function renderTabs(selectedTab) {
    document.querySelectorAll(".profile-tab").forEach((tabElement) => {
        const isSelected = tabElement.dataset.tab === selectedTab;
        tabElement.setAttribute("aria-selected", isSelected);
        tabElement.tabIndex = isSelected ? 0 : -1;
        setHidden(byId(tabElement.getAttribute("aria-controls")), !isSelected);
    });
}

export function renderProfile(state) {
    const isVisible = state.screen === "profile";
    setHidden(byId("profile-screen"), !isVisible);
    if (!isVisible) {
        return;
    }
    renderLevel();
    renderStats();
    renderTabs(state.profileTab);
    renderCollections();
    renderAchievements();
}
