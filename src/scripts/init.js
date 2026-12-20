import { loadData } from "./dataHelpers.js";
import { initRouter, isGameHash } from "./router.js";
import { createInitialState, createStore } from "./state.js";
import { initMenu, renderMenu, showMenu } from "./screens/menu.js";
import { initGame, renderGame, startGame, stopGame } from "./screens/game.js";
import { initCollection, renderCollection, openCollection } from "./screens/collection.js";
import { initProfile, renderProfile, showProfile } from "./screens/profile.js";
import { initSettings, renderSettings, closeSettings } from "./screens/settings.js";

// A new version of the app is installed in the background after the page has loaded with the old one.
// The page then reloads to show it, but not in the middle of a game: then it reloads when the game is left.
let isUpdateWaiting = false;

if ("serviceWorker" in navigator) {
    // No controller means the first visit, where the page already has the newest files
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hadController || isUpdateWaiting) {
            return;
        }
        isUpdateWaiting = true;
        if (!isGameHash(location.hash)) {
            location.reload();
        }
    });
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

const store = createStore(createInitialState());
initMenu(store);
initGame(store);
initCollection(store);
initProfile(store);
initSettings(store);
store.subscribe((state) => {
    renderMenu(state);
    renderGame(state);
    renderCollection(state);
    renderProfile(state);
    renderSettings(state);
});

// Shows the screen for an address, see router.js
function applyRoute(route) {
    if (isUpdateWaiting && route.screen !== "game") {
        location.reload();
        return;
    }
    closeSettings(store);
    if (route.screen !== "game") {
        stopGame(store);
    }
    if (route.screen === "game") {
        startGame(store, route.type, route.variant);
    } else if (route.screen === "collection") {
        openCollection(store, route.type);
    } else if (route.screen === "profile") {
        showProfile(store);
    } else {
        showMenu(store);
    }
}

initRouter(applyRoute);
