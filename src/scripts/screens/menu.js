// The category menu, with the choice between Øve, Spill and Samling

import { imageTypes, getImageTypeUrl } from "../dataHelpers.js";
import { isEffectEnabled, setEffectEnabled, playCorrectSound, confettiFromElement } from "../effects.js";
import { getStoredSettings, saveStoredSettings, getStoredScores, getCollectionProgressText } from "../storage.js";
import { byId, setHidden, setPressed } from "./dom.js";
import { openTraining } from "./training.js";
import { startGame } from "./game.js";
import { openCollection } from "./collection.js";

const EFFECT_NAMES = { sound: "Lyd", confetti: "Konfetti" };

function createCategoryButton(imageType) {
    const buttonElement = document.createElement("button");
    buttonElement.classList.add("image-type-button");
    buttonElement.dataset.type = imageType.type;

    const iconElement = document.createElement("img");
    iconElement.setAttribute("src", getImageTypeUrl(imageType));
    iconElement.setAttribute("alt", "");
    iconElement.classList.add("image-type-icon");

    const titleElement = document.createElement("span");
    titleElement.textContent = imageType.title;
    titleElement.classList.add("image-type-title");

    const recordElement = document.createElement("span");
    recordElement.classList.add("image-type-record");

    const collectionElement = document.createElement("span");
    collectionElement.classList.add("image-type-collection");

    const textElement = document.createElement("span");
    textElement.classList.add("image-type-text");
    textElement.append(titleElement, recordElement, collectionElement);

    buttonElement.append(iconElement, textElement);
    return buttonElement;
}

function openCategory(store, type) {
    const { mode, gameVariant } = getStoredSettings();
    if (mode === "game") {
        startGame(store, type, gameVariant);
    } else if (mode === "collection") {
        openCollection(store, type);
    } else {
        openTraining(store, type);
    }
}

export function initMenu(store) {
    const menuElement = byId("image-types-menu");
    // The categories never change, so the buttons are made once. renderMenu fills in records and progress.
    menuElement.append(...imageTypes.map(createCategoryButton));
    menuElement.addEventListener("click", (event) => {
        const buttonElement = event.target.closest(".image-type-button");
        if (buttonElement) {
            openCategory(store, buttonElement.dataset.type);
        }
    });

    document.querySelectorAll(".mode-button").forEach((buttonElement) => {
        buttonElement.addEventListener("click", () => {
            store.update(() => saveStoredSettings({ mode: buttonElement.dataset.mode }));
        });
    });
    document.querySelectorAll(".variant-button").forEach((buttonElement) => {
        buttonElement.addEventListener("click", () => {
            store.update(() => saveStoredSettings({ gameVariant: buttonElement.dataset.variant }));
        });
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

export function renderMenu(state) {
    const isVisible = state.screen === "menu";
    setHidden(byId("image-types-menu-screen"), !isVisible);
    if (!isVisible) {
        return;
    }
    const { mode, gameVariant } = getStoredSettings();

    document.querySelectorAll(".mode-button").forEach((buttonElement) => {
        setPressed(buttonElement, buttonElement.dataset.mode === mode);
    });
    document.querySelectorAll(".variant-button").forEach((buttonElement) => {
        setPressed(buttonElement, buttonElement.dataset.variant === gameVariant);
    });
    document.querySelectorAll(".effect-button").forEach((buttonElement) => {
        const effect = buttonElement.dataset.effect;
        const enabled = isEffectEnabled(effect);
        buttonElement.textContent = `${EFFECT_NAMES[effect]}: ${enabled ? "På" : "Av"}`;
        setPressed(buttonElement, enabled);
    });
    setHidden(byId("variant-switch"), mode !== "game");
    setHidden(byId("effects-switch"), mode !== "game");

    const menuElement = byId("image-types-menu");
    menuElement.classList.toggle("game-mode", mode === "game");
    menuElement.classList.toggle("collection-mode", mode === "collection");
    menuElement.querySelectorAll(".image-type-button").forEach((buttonElement) => {
        const type = buttonElement.dataset.type;
        const records = getStoredScores(type, gameVariant);
        buttonElement.querySelector(".image-type-record").textContent =
            `Rekord: ${records.highScore} poeng · ${records.longestStreak} på rad`;
        buttonElement.querySelector(".image-type-collection").textContent = getCollectionProgressText(type);
    });
}
