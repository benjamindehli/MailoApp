// Innstillinger: a dialog with the sound, confetti and vibration switches, opened with the gear in the top bar of
// the menu and Profil

import {
    isEffectEnabled,
    setEffectEnabled,
    playCorrectSound,
    confettiFromElement,
    canVibrate,
    vibrate,
    VIBRATION
} from "../effects.js";
import { byId, setDialogOpen, setHidden, setPressed } from "./dom.js";

// The screens with the gear in their top bar
const SCREENS_WITH_SETTINGS = ["menu", "profile"];

function setSettingsOpen(store, isOpen) {
    store.update((state) => {
        state.isSettingsOpen = isOpen;
    });
}

export function initSettings(store) {
    document.querySelectorAll(".settings-button").forEach((buttonElement) => {
        buttonElement.addEventListener("click", () => setSettingsOpen(store, true));
    });
    const dialogElement = byId("settings-dialog");
    // Only where the phone can vibrate from a web page, so there is no switch that does nothing
    setHidden(dialogElement.querySelector('[data-effect="vibration"]'), !canVibrate());
    byId("settings-close-button").addEventListener("click", () => setSettingsOpen(store, false));
    // A click on the dialog element itself, and not on anything inside it, is a click on the backdrop
    dialogElement.addEventListener("click", (event) => {
        if (event.target === dialogElement) {
            setSettingsOpen(store, false);
        }
    });
    // Also when the browser closes the dialog itself, e.g. with the Escape key
    dialogElement.addEventListener("close", () => {
        if (store.state.isSettingsOpen) {
            setSettingsOpen(store, false);
        }
    });

    dialogElement.querySelectorAll(".settings-toggle").forEach((buttonElement) => {
        buttonElement.addEventListener("click", () => {
            const effect = buttonElement.dataset.effect;
            const enabled = !isEffectEnabled(effect);
            store.update(() => setEffectEnabled(effect, enabled));
            // Give a small preview when turned on
            if (enabled && effect === "sound") {
                playCorrectSound();
            } else if (enabled && effect === "confetti") {
                confettiFromElement(buttonElement);
            } else if (enabled && effect === "vibration") {
                vibrate(VIBRATION.celebrate);
            }
        });
    });
}

// Called when the address changes, so the dialog does not open again when coming back to the screen
export function closeSettings(store) {
    if (store.state.isSettingsOpen) {
        setSettingsOpen(store, false);
    }
}

export function renderSettings(state) {
    // Closed together with the screen, e.g. when going back with the browser while it is open
    const isOpen = state.isSettingsOpen && SCREENS_WITH_SETTINGS.includes(state.screen);
    setDialogOpen(byId("settings-dialog"), isOpen);
    if (!isOpen) {
        return;
    }
    byId("settings-dialog")
        .querySelectorAll(".settings-toggle")
        .forEach((buttonElement) => {
            const enabled = isEffectEnabled(buttonElement.dataset.effect);
            buttonElement.querySelector(".settings-toggle-state").textContent = enabled ? "På" : "Av";
            setPressed(buttonElement, enabled);
        });
}
