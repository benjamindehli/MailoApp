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

/* Installing the app */

// Chrome and Edge (Android, Windows, Mac) tell when the app can be installed. The event is kept, so the install
// dialog can be opened from "Installer appen". Listened for here, since it can come before the data is loaded.
let installPromptEvent = null;
let onInstallChange = () => {};
window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPromptEvent = event;
    onInstallChange();
});
window.addEventListener("appinstalled", () => {
    installPromptEvent = null;
    onInstallChange();
});

// Opened from the home screen (or as an installed app on a computer), and not in the browser
function isInstalled() {
    return window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
}

// iPhone and iPad, where apps are added to the home screen from the share menu. iPads say they are Macs, but
// Macs have no touch screen.
function isIos() {
    const { userAgent, maxTouchPoints } = navigator;
    return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

function renderInstall() {
    const canPrompt = Boolean(installPromptEvent);
    const showIosHelp = !canPrompt && isIos();
    setHidden(byId("settings-install"), isInstalled() || (!canPrompt && !showIosHelp));
    setHidden(byId("settings-install-button"), !canPrompt);
    byId("settings-install-text").textContent = showIosHelp
        ? "Legg Mailo App på Hjem-skjermen: trykk på Del-knappen i Safari, og velg «Legg til på Hjem-skjerm»."
        : "Installer Mailo App, så åpner den som en vanlig app, og virker uten nett.";
}

async function installApp() {
    const event = installPromptEvent;
    if (!event) {
        return;
    }
    // The event can only be used once
    installPromptEvent = null;
    await event.prompt();
    onInstallChange();
}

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
    byId("settings-install-button").addEventListener("click", installApp);
    // Draw the dialog again, e.g. when the browser says the app can be installed while it is open
    onInstallChange = () => store.update(() => {});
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
    renderInstall();
    byId("settings-dialog")
        .querySelectorAll(".settings-toggle")
        .forEach((buttonElement) => {
            const enabled = isEffectEnabled(buttonElement.dataset.effect);
            buttonElement.querySelector(".settings-toggle-state").textContent = enabled ? "På" : "Av";
            setPressed(buttonElement, enabled);
        });
}
