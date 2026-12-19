// The "Samling" screen: an album per category. Collected logos are shown with their name and which games
// they were caught in, mastered ones (caught in both games) with a gold frame, and the rest as dark silhouettes.

import { images, filterByType, sortByTitle, getImageUrl, getImageType, getImageName } from "../dataHelpers.js";
import { goBack, PROFILE_ROUTE } from "../router.js";
import {
    GAME_VARIANT_GUESS_NAME,
    GAME_VARIANT_GUESS_LOGO,
    getCollection,
    getCaughtVariants,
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
        state.screen = "collection";
    });
    byId("collection-grid-container").scrollTop = 0;
}

function setResetDialogOpen(store, isOpen) {
    store.update(({ collection }) => {
        collection.isResetDialogOpen = isOpen;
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

function getCollectionItemAltText(image, caughtVariants, imageType) {
    if (caughtVariants.length === 0) {
        return "Ikke samlet ennå";
    }
    if (caughtVariants.length === 2) {
        return `${image.title}, mestret`;
    }
    const gameName = caughtVariants[0] === GAME_VARIANT_GUESS_NAME ? "navn" : getImageName(imageType);
    return `${image.title}, samlet i Gjett ${gameName}`;
}

function createCollectionItem(image, collection, imageType) {
    const caughtVariants = getCaughtVariants(image, collection);
    const collected = isCollected(image, collection);

    const itemElement = document.createElement("figure");
    itemElement.classList.add("collection-item");
    itemElement.classList.toggle("collected", collected);
    itemElement.classList.toggle("mastered", isMastered(image, collection));

    const imageElement = document.createElement("img");
    imageElement.setAttribute("src", getImageUrl(image));
    imageElement.setAttribute("alt", getCollectionItemAltText(image, caughtVariants, imageType));
    imageElement.setAttribute("loading", "lazy");

    const captionElement = document.createElement("figcaption");
    captionElement.textContent = collected ? image.title : "?";

    itemElement.append(imageElement, captionElement);
    if (collected) {
        itemElement.append(createCaughtMarks(caughtVariants, imageType));
    }
    return itemElement;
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
}
