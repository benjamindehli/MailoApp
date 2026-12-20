import { loadData } from "./dataHelpers.js";
import { initRouter } from "./router.js";
import { createInitialState, createStore } from "./state.js";
import { initMenu, renderMenu, showMenu } from "./screens/menu.js";
import { initGame, renderGame, startGame, stopGame } from "./screens/game.js";
import { initCollection, renderCollection, openCollection } from "./screens/collection.js";
import { initProfile, renderProfile, showProfile } from "./screens/profile.js";
import { initSettings, renderSettings, closeSettings } from "./screens/settings.js";

if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker
            // Check sw.js and precache-manifest.js for a new version without using the browser's HTTP cache
            .register("./sw.js", { updateViaCache: "none" })
            .then((reg) => console.log("service Worker: registered"))
            .catch((err) => console.log(`service worker; Error:${err}`));
    });
}

// The width of the scrollbar as --scrollbar-width, for the strip that continues the top bar over the room kept
// for it (see --navigation-gutter-bg in main.css). 0 where scrollbars float over the content, as on phones.
// Measured again on resize, since zooming changes it.
function updateScrollbarWidth() {
    const probeElement = document.createElement("div");
    probeElement.style.cssText = "position: absolute; visibility: hidden; width: 100px; overflow-y: scroll";
    document.body.append(probeElement);
    const width = probeElement.offsetWidth - probeElement.clientWidth;
    document.documentElement.style.setProperty("--scrollbar-width", `${width}px`);
    probeElement.remove();
}
updateScrollbarWidth();
window.addEventListener("resize", updateScrollbarWidth);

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
