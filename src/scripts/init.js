import { loadData } from "./dataHelpers.js";
import { createInitialState, createStore } from "./state.js";
import { initMenu, renderMenu } from "./screens/menu.js";
import { initTraining, renderTraining } from "./screens/training.js";
import { initGame, renderGame } from "./screens/game.js";
import { initCollection, renderCollection } from "./screens/collection.js";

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
