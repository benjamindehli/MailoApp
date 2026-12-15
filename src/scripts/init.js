if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker
            .register("./sw.js")
            .then((reg) => console.log("service Worker: registered"))
            .catch((err) => console.log(`service worker; Error:${err}`));
    });
}

document.addEventListener("DOMContentLoaded", async function () {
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
});
