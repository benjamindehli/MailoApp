import { initCollectionScreen } from "./collection.js";
import { imageTypes, loadData } from "./dataHelpers.js";
import {
    populateImageTypesMenu,
    initModeSwitch,
    initEffectButtons,
    initShowImageTypesMenuScreen,
    initImagePreview,
    initToggleImageOrderOnChange,
    initToggleImageTitleOnChange,
    initToggleMultipleImagesOnChange,
    initPreviousImageButton,
    initNextImageButton
} from "./domHelpers.js";
import { initEffectSettings } from "./effects.js";
import { initGame } from "./game.js";
import { getStoredMode, getStoredGameVariant } from "./scoreStorage.js";
import { AppState } from "./state.js";

if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker
            // Check sw.js and precache-manifest.js for a new version without using the browser's HTTP cache
            .register("./sw.js", { updateViaCache: "none" })
            .then((reg) => console.log("service Worker: registered"))
            .catch((err) => console.log(`service worker; Error:${err}`));
    });
}

// Module scripts run after the page has been parsed, so the elements are ready
await loadData();
const appState = new AppState({ mode: getStoredMode(), gameVariant: getStoredGameVariant() });
populateImageTypesMenu(imageTypes, appState);
initEffectSettings();
initModeSwitch(appState);
initEffectButtons();
initGame(appState);
initCollectionScreen(appState);
initShowImageTypesMenuScreen(appState);
initImagePreview(appState);
initToggleImageOrderOnChange(appState);
initToggleImageTitleOnChange(appState);
initToggleMultipleImagesOnChange(appState);
initPreviousImageButton(appState);
initNextImageButton(appState);
