// Each screen has its own address after # in the URL, so the back button (and the back gesture on phones)
// goes back to the screen before instead of closing the app, and a category can be linked to directly:
//     #/                          the menu
//     #/profil                    the player's level, collections and settings
//     #/spill/fylke/gjett-navn    "Gjett navn" with Fylkesvåpen
//     #/spill/fylke/gjett-bilde   "Gjett bilde" with Fylkesvåpen: guess the picture for a name
//     #/samling/fylke             Samling for Fylkesvåpen
//
// A route is an object: { screen: "menu" }, { screen: "profile" }, { screen: "game", type, variant }
// or { screen: "collection", type }

import { getImageType } from "./dataHelpers.js";
import { GAME_VARIANT_GUESS_NAME, GAME_VARIANT_GUESS_LOGO } from "./storage.js";

const SCREEN_PATHS = { game: "spill", collection: "samling", profile: "profil" };
const VARIANT_PATHS = { [GAME_VARIANT_GUESS_NAME]: "gjett-navn", [GAME_VARIANT_GUESS_LOGO]: "gjett-bilde" };

const MENU_ROUTE = { screen: "menu" };
export const PROFILE_ROUTE = { screen: "profile" };

function findKey(object, value) {
    return Object.keys(object).find((key) => object[key] === value);
}

// "#/spill/fylke/gjett-navn" gives ["spill", "fylke", "gjett-navn"]
function getHashParts(hash) {
    return hash.replace(/^#\/?/, "").split("/").filter(Boolean);
}

// Whether the hash is a game's address. Unlike parseRoute, this works before the data is loaded.
export function isGameHash(hash) {
    return getHashParts(hash)[0] === SCREEN_PATHS.game;
}

// Returns null if the hash is not a valid route
export function parseRoute(hash) {
    const [screenPath, type, variantPath, ...rest] = getHashParts(hash);
    if (!screenPath) {
        return MENU_ROUTE;
    }
    const screen = findKey(SCREEN_PATHS, screenPath);
    if (screen === "profile") {
        return type === undefined ? PROFILE_ROUTE : null;
    }
    if (!screen || !getImageType(type) || rest.length > 0) {
        return null;
    }
    if (screen === "game") {
        const variant = findKey(VARIANT_PATHS, variantPath ?? VARIANT_PATHS[GAME_VARIANT_GUESS_NAME]);
        return variant ? { screen, type, variant } : null;
    }
    return variantPath === undefined ? { screen, type } : null;
}

export function getRouteHash(route) {
    if (route.screen === "menu") {
        return "#/";
    }
    if (route.screen === "profile") {
        return `#/${SCREEN_PATHS.profile}`;
    }
    const parts = [SCREEN_PATHS[route.screen], route.type];
    if (route.screen === "game") {
        parts.push(VARIANT_PATHS[route.variant]);
    }
    return `#/${parts.join("/")}`;
}

let applyRoute = null;

// applyRoute(route) shows the screen for a route. It is called for the address the app is opened with,
// and every time the address changes.
export function initRouter(onRoute) {
    applyRoute = onRoute;
    window.addEventListener("popstate", () => applyCurrentRoute());
    applyCurrentRoute();
}

function applyCurrentRoute() {
    const route = parseRoute(location.hash);
    if (!route) {
        // Unknown address, e.g. a removed category: show the menu instead
        history.replaceState(null, "", getRouteHash(MENU_ROUTE));
        applyRoute(MENU_ROUTE);
        return;
    }
    applyRoute(route);
}

// Opens a screen from another screen in the app
export function navigateTo(route) {
    // Remember that there is a screen before this one, so going back to it can use the browser's history
    history.pushState({ canGoBack: true }, "", getRouteHash(route));
    applyRoute(route);
}

// Goes back to the screen before, e.g. from Samling to Profil. fallbackRoute is the screen to show
// instead when this one was opened directly from a link, and there is nothing in the app to go back to.
export function goBack(fallbackRoute) {
    if (history.state?.canGoBack) {
        history.back();
    } else {
        history.replaceState(null, "", getRouteHash(fallbackRoute));
        applyRoute(fallbackRoute);
    }
}

export function goBackToMenu() {
    goBack(MENU_ROUTE);
}
