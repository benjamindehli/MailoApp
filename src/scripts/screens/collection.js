// The "Samling" screen: an album per category. Collected logos are shown with their name and which games
// they were caught in, mastered ones (caught in both games) with a gold frame, and the rest as dark silhouettes.
// Tapping a collected logo shows it larger, with when it was first caught in each game.

import { images, filterByType, sortByTitle, getImageUrl, getImageType, getImageName } from "../dataHelpers.js";
import { goBack, PROFILE_ROUTE } from "../router.js";
import {
    GAME_VARIANT_GUESS_NAME,
    GAME_VARIANT_GUESS_LOGO,
    getCollection,
    getCaughtVariants,
    getCaughtDates,
    isCollected,
    isMastered,
    resetCategoryProgress,
    getCollectionProgress,
    getCollectionProgressText
} from "../storage.js";
import { byId, setHidden, setDialogOpen } from "./dom.js";

export function openCollection(store, type) {
    store.update((state) => {
        state.collection.type = type;
        state.collection.isResetDialogOpen = false;
        state.collection.detailImageKey = null;
        state.screen = "collection";
    });
    byId("collection-grid-container").scrollTop = 0;
}

function setResetDialogOpen(store, isOpen) {
    store.update(({ collection }) => {
        collection.isResetDialogOpen = isOpen;
    });
}

// imageKey: the logo to show in the detail dialog, or null to close it
function setDetailImage(store, imageKey) {
    store.update(({ collection }) => {
        collection.detailImageKey = imageKey;
    });
}

export function initCollection(store) {
    byId("collection-back-button").addEventListener("click", () => goBack(PROFILE_ROUTE));
    byId("collection-reset-button").addEventListener("click", () => setResetDialogOpen(store, true));
    byId("reset-dialog-cancel-button").addEventListener("click", () => setResetDialogOpen(store, false));
    byId("reset-dialog-confirm-button").addEventListener("click", () => {
        store.update(({ collection }) => resetCategoryProgress(collection.type));
        setResetDialogOpen(store, false);
    });
    // Also when the browser closes the dialog itself, e.g. with the Escape key
    byId("reset-dialog").addEventListener("close", () => {
        if (store.state.collection.isResetDialogOpen) {
            setResetDialogOpen(store, false);
        }
    });

    byId("collection-grid").addEventListener("click", (event) => {
        const itemElement = event.target.closest("button.collection-item");
        if (itemElement) {
            setDetailImage(store, itemElement.dataset.key);
        }
    });
    const detailElement = byId("collection-detail");
    byId("collection-detail-close-button").addEventListener("click", () => setDetailImage(store, null));
    // A click on the dialog element itself, and not on anything inside it, is a click on the backdrop
    detailElement.addEventListener("click", (event) => {
        if (event.target === detailElement) {
            setDetailImage(store, null);
        }
    });
    detailElement.addEventListener("close", () => {
        if (store.state.collection.detailImageKey !== null) {
            setDetailImage(store, null);
        }
    });
}

// One mark per game, filled when the logo was caught in that game
function createCaughtMarks(caughtVariants, imageType) {
    const marksElement = document.createElement("div");
    marksElement.classList.add("collection-item-marks");
    // The alt text of the image says the same, for screen readers
    marksElement.setAttribute("aria-hidden", "true");
    const games = [
        [GAME_VARIANT_GUESS_NAME, "Navn"],
        [GAME_VARIANT_GUESS_LOGO, getImageName(imageType, true)]
    ];
    games.forEach(([variant, label]) => {
        const markElement = document.createElement("span");
        markElement.classList.add("collection-item-mark");
        markElement.classList.toggle("caught", caughtVariants.includes(variant));
        markElement.textContent = label;
        marksElement.appendChild(markElement);
    });
    return marksElement;
}

function getCollectionItemLabel(image, caughtVariants, imageType) {
    if (caughtVariants.length === 2) {
        return `${image.title}, mestret`;
    }
    const gameName = caughtVariants[0] === GAME_VARIANT_GUESS_NAME ? "navn" : getImageName(imageType);
    return `${image.title}, samlet i Gjett ${gameName}`;
}

function createItemImage(image, alt) {
    const imageElement = document.createElement("img");
    imageElement.setAttribute("src", getImageUrl(image));
    imageElement.setAttribute("alt", alt);
    imageElement.setAttribute("loading", "lazy");
    return imageElement;
}

function createItemName(text) {
    const nameElement = document.createElement("span");
    nameElement.classList.add("collection-item-name");
    nameElement.textContent = text;
    return nameElement;
}

// Collected logos are buttons that open the detail dialog. The rest are dark silhouettes with "?".
function createCollectionItem(image, collection, imageType) {
    if (!isCollected(image, collection)) {
        const itemElement = document.createElement("div");
        itemElement.classList.add("collection-item");
        const nameElement = createItemName("?");
        nameElement.setAttribute("aria-hidden", "true");
        itemElement.append(createItemImage(image, "Ikke samlet ennå"), nameElement);
        return itemElement;
    }
    const caughtVariants = getCaughtVariants(image, collection);
    const itemElement = document.createElement("button");
    itemElement.classList.add("collection-item", "collected");
    itemElement.classList.toggle("mastered", isMastered(image, collection));
    itemElement.dataset.key = image.key;
    itemElement.setAttribute("aria-label", getCollectionItemLabel(image, caughtVariants, imageType));
    itemElement.append(
        createItemImage(image, ""),
        createItemName(image.title),
        createCaughtMarks(caughtVariants, imageType)
    );
    return itemElement;
}

const dateFormat = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", year: "numeric" });

// One row per game: "Gjett navn  ✓ 20. des. 2026" or "Gjett våpen  Ikke samlet ennå"
function createDetailGameRows(image, imageType) {
    const caughtDates = getCaughtDates(image);
    const games = [
        [GAME_VARIANT_GUESS_NAME, "Gjett navn"],
        [GAME_VARIANT_GUESS_LOGO, `Gjett ${getImageName(imageType)}`]
    ];
    return games.flatMap(([variant, gameName]) => {
        const date = caughtDates[variant];
        const termElement = document.createElement("dt");
        termElement.textContent = gameName;
        const valueElement = document.createElement("dd");
        valueElement.classList.toggle("caught", Boolean(date));
        valueElement.textContent = date ? `✓ ${dateFormat.format(date)}` : "Ikke samlet ennå";
        return [termElement, valueElement];
    });
}

function renderDetail(type, imageKey) {
    const image = filterByType(images, type).find(({ key }) => key === imageKey);
    // Closed if the logo is gone or not collected, e.g. after a reset or with an old key
    const isOpen = Boolean(image) && isCollected(image);
    setDialogOpen(byId("collection-detail"), isOpen);
    if (!isOpen) {
        return;
    }
    const imageType = getImageType(type);
    const mastered = isMastered(image);
    byId("collection-detail").classList.toggle("mastered", mastered);
    byId("collection-detail-image").setAttribute("src", getImageUrl(image));
    byId("collection-detail-title").textContent = image.title;
    byId("collection-detail-status").textContent = mastered ? "★★ Mestret" : "★ Samlet";
    byId("collection-detail-games").replaceChildren(...createDetailGameRows(image, imageType));
}

// The grid is only made again when the category or the number of collected or mastered logos changes.
// Logos are only ever added to the collection, or all removed by a reset, so the numbers are enough.
let renderedGridKey = null;

export function renderCollection(state) {
    const isVisible = state.screen === "collection";
    setHidden(byId("collection-screen"), !isVisible);
    // Closed together with the screen, since an open modal dialog would block the rest of the app
    setDialogOpen(byId("reset-dialog"), isVisible && state.collection.isResetDialogOpen);
    if (!isVisible) {
        setDialogOpen(byId("collection-detail"), false);
        return;
    }
    const { type } = state.collection;
    const imageType = getImageType(type);

    byId("collection-title").textContent = imageType.title;
    byId("collection-screen-progress").textContent = getCollectionProgressText(type);
    byId("reset-dialog-title").textContent = `Nullstille ${imageType.title}?`;

    const { collected, mastered } = getCollectionProgress(type);
    const gridKey = `${type}:${collected}:${mastered}`;
    if (renderedGridKey !== gridKey) {
        const collection = getCollection();
        const items = sortByTitle(filterByType(images, type)).map((image) =>
            createCollectionItem(image, collection, imageType)
        );
        byId("collection-grid").replaceChildren(...items);
        renderedGridKey = gridKey;
    }
    renderDetail(type, state.collection.detailImageKey);
}
