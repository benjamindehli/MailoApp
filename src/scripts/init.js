import { loadData } from "./dataHelpers.js";
import { initRouter } from "./router.js";
import { createInitialState, createStore } from "./state.js";
import { saveStoredSettings } from "./storage.js";
import { initMenu, renderMenu, showMenu } from "./screens/menu.js";
import { initTraining, renderTraining, openTraining } from "./screens/training.js";
import { initGame, renderGame, startGame, stopGame } from "./screens/game.js";
import { initCollection, renderCollection, openCollection } from "./screens/collection.js";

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

const store = createStore(createInitialState());
initMenu(store);
initTraining(store);
initGame(store);
initCollection(store);
store.subscribe((state) => {
    renderMenu(state);
    renderTraining(state);
    renderGame(state);
    renderCollection(state);
});

// Shows the screen for an address, see router.js
function applyRoute(route) {
    if (route.screen !== "game") {
        stopGame(store);
    }
    if (route.screen !== "menu") {
        // Opening a link to e.g. a game also chooses Spill in the menu, so the menu matches when going back
        saveStoredSettings({ mode: route.screen, ...(route.variant && { gameVariant: route.variant }) });
    }
    if (route.screen === "training") {
        openTraining(store, route.type);
    } else if (route.screen === "game") {
        startGame(store, route.type, route.variant);
    } else if (route.screen === "collection") {
        openCollection(store, route.type);
    } else {
        showMenu(store);
    }
}

initRouter(applyRoute);
