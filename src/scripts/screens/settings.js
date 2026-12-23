// Innstillinger: a dialog with the sound, confetti and vibration switches, installing the app, backups of the
// progress, and deleting all of it. Opened with the gear in the top bar of the menu and Profil.

import {
    isEffectEnabled,
    setEffectEnabled,
    playCorrectSound,
    confettiFromElement,
    canVibrate,
    vibrate,
    VIBRATION
} from "../effects.js";
import { createBackup, readBackup, restoreBackup, resetAllProgress, requestPersistentStorage } from "../storage.js";
import { getLevelProgress } from "../progression.js";
import { byId, formatDate, setDialogOpen, setHidden, setPressed } from "./dom.js";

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

/* Backup */

const BACKUP_MESSAGES = {
    restored: "Fremgangen er hentet inn.",
    invalid: "Filen er ikke en sikkerhetskopi fra Mailo App.",
    newer: "Sikkerhetskopien er fra en nyere versjon av appen. Last inn appen på nytt, og prøv igjen."
};

// E.g. "mailo-app-2026-12-21.json", with the date where the player is
function getBackupFileName(date) {
    const pad = (number) => String(number).padStart(2, "0");
    return `mailo-app-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

// On phones and tablets the share sheet is opened, so the file can be put in Files, Drive, a message and so on.
// On computers, and where files cannot be shared, the file is downloaded.
async function saveBackup() {
    const date = new Date();
    const file = new File([createBackup(date)], getBackupFileName(date), { type: "application/json" });
    if (window.matchMedia?.("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
        try {
            await navigator.share({ files: [file], title: "Mailo App sikkerhetskopi" });
            return;
        } catch (error) {
            // Closed by the player
            if (error.name === "AbortError") {
                return;
            }
        }
    }
    const url = URL.createObjectURL(file);
    const linkElement = document.createElement("a");
    linkElement.href = url;
    linkElement.download = file.name;
    linkElement.click();
    // After the browser has started the download
    setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function setBackup(store, backup) {
    store.update((state) => {
        state.backup = { status: null, data: null, savedAt: null, ...backup };
    });
}

async function openBackupFile(store, file) {
    let backup;
    try {
        backup = readBackup(await file.text());
    } catch {
        backup = { error: "invalid" };
    }
    if (backup.error) {
        setBackup(store, { status: backup.error });
        return;
    }
    setBackup(store, { status: "confirm", data: backup.data, savedAt: backup.savedAt });
    byId("settings-backup-cancel-button").focus();
}

function restoreChosenBackup(store) {
    store.update((state) => {
        restoreBackup(state.backup.data);
        state.backup = { status: "restored", data: null, savedAt: null };
    });
    requestPersistentStorage();
    byId("settings-backup-open-button").focus();
}

// E.g. "Sikkerhetskopien er fra 21. des. 2026, med 120 logoer i samlingen og nivå 7."
function getBackupSummary({ data, savedAt }) {
    const collected = Object.keys(data.collection).length;
    const level = getLevelProgress(data.xp).level;
    const from = savedAt ? ` fra ${formatDate(savedAt)}` : "";
    return `Sikkerhetskopien er${from}, med ${collected} ${collected === 1 ? "logo" : "logoer"} i samlingen og ` +
        `nivå ${level}. Fremgangen på denne enheten blir erstattet, og kan ikke hentes tilbake.`;
}

function renderBackup({ backup }) {
    const isConfirming = backup.status === "confirm";
    setHidden(byId("settings-backup-actions"), isConfirming);
    setHidden(byId("settings-backup-confirm"), !isConfirming);
    byId("settings-backup-confirm-text").textContent = isConfirming ? getBackupSummary(backup) : "";
    const message = BACKUP_MESSAGES[backup.status] ?? "";
    byId("settings-backup-message").textContent = message;
    setHidden(byId("settings-backup-message"), !message);
}

/* Deleting all progress */

// Has to be written before the progress can be deleted, so it is never done by mistake
const RESET_PHRASE = "Jeg vil nullstille alle data";

// Big or small letters and spaces at the ends do not matter, since phones often start with a capital letter
function isResetPhrase(text) {
    return text.trim().toLowerCase() === RESET_PHRASE.toLowerCase();
}

function setReset(store, reset) {
    store.update((state) => {
        state.reset = { status: null, text: "", ...reset };
    });
}

function resetProgress(store) {
    if (!isResetPhrase(store.state.reset.text)) {
        return;
    }
    store.update((state) => {
        resetAllProgress();
        state.reset = { status: "done", text: "" };
    });
    byId("settings-reset-button").focus();
}

function renderReset({ reset }) {
    const isConfirming = reset.status === "confirm";
    setHidden(byId("settings-reset-start"), isConfirming);
    setHidden(byId("settings-reset-confirm"), !isConfirming);
    const inputElement = byId("settings-reset-input");
    // Only emptied here, since setting the value while writing would move the cursor
    if (!isConfirming) {
        inputElement.value = "";
    }
    byId("settings-reset-confirm-button").disabled = !isResetPhrase(reset.text);
    const message = reset.status === "done" ? "All fremgang er nullstilt." : "";
    byId("settings-reset-message").textContent = message;
    setHidden(byId("settings-reset-message"), !message);
}

function setSettingsOpen(store, isOpen) {
    store.update((state) => {
        state.isSettingsOpen = isOpen;
        // Starts afresh the next time
        state.backup = { status: null, data: null, savedAt: null };
        state.reset = { status: null, text: "" };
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
    byId("settings-backup-save-button").addEventListener("click", saveBackup);
    const fileInputElement = byId("settings-backup-file");
    byId("settings-backup-open-button").addEventListener("click", () => fileInputElement.click());
    fileInputElement.addEventListener("change", () => {
        const file = fileInputElement.files[0];
        // Emptied, so choosing the same file again also counts as a change
        fileInputElement.value = "";
        if (file) {
            openBackupFile(store, file);
        }
    });
    byId("settings-backup-cancel-button").addEventListener("click", () => {
        setBackup(store, {});
        byId("settings-backup-open-button").focus();
    });
    byId("settings-backup-restore-button").addEventListener("click", () => restoreChosenBackup(store));
    byId("settings-reset-phrase").textContent = RESET_PHRASE;
    byId("settings-reset-button").addEventListener("click", () => {
        setReset(store, { status: "confirm" });
        byId("settings-reset-input").focus();
    });
    byId("settings-reset-input").addEventListener("input", (event) => {
        setReset(store, { status: "confirm", text: event.target.value });
    });
    // Enter in the field does the same as the button, once the phrase is right
    byId("settings-reset-input").addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            resetProgress(store);
        }
    });
    byId("settings-reset-cancel-button").addEventListener("click", () => {
        setReset(store, {});
        byId("settings-reset-button").focus();
    });
    byId("settings-reset-confirm-button").addEventListener("click", () => resetProgress(store));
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
    renderBackup(state);
    renderReset(state);
    byId("settings-dialog")
        .querySelectorAll(".settings-toggle")
        .forEach((buttonElement) => {
            const enabled = isEffectEnabled(buttonElement.dataset.effect);
            buttonElement.querySelector(".settings-toggle-state").textContent = enabled ? "På" : "Av";
            setPressed(buttonElement, enabled);
        });
}
