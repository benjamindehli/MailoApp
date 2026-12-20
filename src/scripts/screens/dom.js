// Small helpers shared by the screens

import { GAME_VARIANT_GUESS_NAME, GAME_VARIANT_GUESS_LOGO } from "../storage.js";

// The two games, with the same name and icon for every category
export const GAMES = [
    { variant: GAME_VARIANT_GUESS_NAME, name: "Gjett navn", icon: "guess-name" },
    { variant: GAME_VARIANT_GUESS_LOGO, name: "Gjett bilde", icon: "guess-picture" }
];

export function getGame(variant) {
    return GAMES.find((game) => game.variant === variant);
}

// The game's icon, in the color of the text around it (see .game-icon). Hidden from screen readers, since the
// name of the game is always said too.
export function createGameIcon(game) {
    const iconElement = document.createElement("span");
    iconElement.classList.add("game-icon", `game-icon-${game.icon}`);
    iconElement.setAttribute("aria-hidden", "true");
    return iconElement;
}

// The icon for mastered (caught in both games): a gold tile with a star, the same size as the games' icons.
// Hidden from screen readers, since "mestret" is always said too.
export function createMasteredIcon() {
    return createGameIcon({ icon: "mastered" });
}

export function byId(id) {
    return document.getElementById(id);
}

// An element with a class, and optionally a text
export function createElement(tagName, className, textContent = "") {
    const element = document.createElement(tagName);
    element.classList.add(className);
    element.textContent = textContent;
    return element;
}

export function setHidden(element, hidden) {
    element.classList.toggle("hidden", hidden);
}

// For buttons that are switched on and off: the settings and the filters in Samling
export function setPressed(buttonElement, pressed) {
    buttonElement.classList.toggle("selected", pressed);
    buttonElement.setAttribute("aria-pressed", pressed);
}

// Opens or closes a <dialog> as a modal, so the rest of the page can not be used while it is open
export function setDialogOpen(dialogElement, open) {
    if (open && !dialogElement.open) {
        dialogElement.showModal();
    } else if (!open && dialogElement.open) {
        // The browser moves focus back to where it was before the dialog opened
        dialogElement.close();
    }
}

// Only sets src when it changes, so the image is not loaded again on every render
export function setImageSource(imageElement, src) {
    if (imageElement.getAttribute("src") !== src) {
        imageElement.setAttribute("src", src);
    }
}

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric" });

// E.g. "20. des. 2026"
export function formatDate(date) {
    return dateFormat.format(date);
}
