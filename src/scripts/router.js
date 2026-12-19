// Each screen has its own address after # in the URL, so the back button (and the back gesture on phones)
// goes back to the menu instead of closing the app, and a category can be linked to directly:
//     #/                          the menu
//     #/spill/fylke/gjett-navn    "Gjett navn" with Fylkesvåpen
//     #/spill/fylke/gjett-logo    "Gjett våpen" with Fylkesvåpen (guess the picture: logo, arms or flag)
//     #/samling/fylke             Samling for Fylkesvåpen
//
// A route is an object: { screen: "menu" }, { screen: "game", type, variant } or { screen: "collection", type }

import { getImageType } from "./dataHelpers.js";
import { GAME_VARIANT_GUESS_NAME, GAME_VARIANT_GUESS_LOGO } from "./storage.js";

const SCREEN_PATHS = { game: "spill", collection: "samling" };
const VARIANT_PATHS = { [GAME_VARIANT_GUESS_NAME]: "gjett-navn", [GAME_VARIANT_GUESS_LOGO]: "gjett-logo" };

const MENU_ROUTE = { screen: "menu" };

function findKey(object, value) {
    return Object.keys(object).find((key) => object[key] === value);
}

// Returns null if the hash is not a valid route
export function parseRoute(hash) {
    const [screenPath, type, variantPath, ...rest] = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    if (!screenPath) {
        return MENU_ROUTE;
    }
    const screen = findKey(SCREEN_PATHS, screenPath);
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

// Opens a screen from the menu
export function navigateTo(route) {
    // Remember that the menu is the page before, so going back to it can use the browser's history
    history.pushState({ fromMenu: true }, "", getRouteHash(route));
    applyRoute(route);
}

export function goBackToMenu() {
    if (history.state?.fromMenu) {
        history.back();
    } else {
        // Opened directly from a link: there is no menu to go back to, so replace this page with the menu
        history.replaceState(null, "", getRouteHash(MENU_ROUTE));
        applyRoute(MENU_ROUTE);
    }
}
