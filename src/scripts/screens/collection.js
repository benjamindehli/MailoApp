// The "Samling" screen: an album per category. Collected logos are shown with their name,
// the rest as dark silhouettes.

import { images, filterByType, sortByTitle, getImageUrl, getImageType } from "../dataHelpers.js";
import { goBackToMenu } from "../router.js";
import {
    getCollection,
    isCollected,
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
    byId("collection-show-image-types-menu-screen").addEventListener("click", goBackToMenu);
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

function createCollectionItem(image, collection) {
    const collected = isCollected(image, collection);

    const itemElement = document.createElement("figure");
    itemElement.classList.add("collection-item");
    itemElement.classList.toggle("collected", collected);

    const imageElement = document.createElement("img");
    imageElement.setAttribute("src", getImageUrl(image));
    imageElement.setAttribute("alt", collected ? image.title : "Ikke samlet ennå");
    imageElement.setAttribute("loading", "lazy");

    const captionElement = document.createElement("figcaption");
    captionElement.textContent = collected ? image.title : "?";

    itemElement.append(imageElement, captionElement);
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
        const items = sortByTitle(filterByType(images, type)).map((image) => createCollectionItem(image, collection));
        byId("collection-grid").replaceChildren(...items);
        renderedGridKey = gridKey;
    }
}
