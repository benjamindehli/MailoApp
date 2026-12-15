// The "Samling" screen: an album per category. Collected logos are shown with their name,
// the rest as dark silhouettes.

import { images, filterByType, sortByTitle, getImageUrl, getImageType } from "../dataHelpers.js";
import {
    getCollection,
    isCollected,
    resetCategoryProgress,
    getCollectionProgress,
    getCollectionProgressText
} from "../storage.js";
import { byId, setHidden } from "./dom.js";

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
    // Focus the safe choice when opening, and go back to the reset button when closing
    byId(isOpen ? "reset-dialog-cancel-button" : "collection-reset-button").focus();
}

export function initCollection(store) {
    byId("collection-show-image-types-menu-screen").addEventListener("click", () => {
        store.update((state) => {
            state.collection.isResetDialogOpen = false;
            state.screen = "menu";
        });
    });
    byId("collection-reset-button").addEventListener("click", () => setResetDialogOpen(store, true));
    byId("reset-dialog-cancel-button").addEventListener("click", () => setResetDialogOpen(store, false));
    byId("reset-dialog-confirm-button").addEventListener("click", () => {
        store.update(({ collection }) => resetCategoryProgress(collection.type));
        setResetDialogOpen(store, false);
    });
    byId("reset-dialog").addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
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

// The grid is only made again when the category or the number of collected logos changes.
// Logos are only ever added to the collection, or all removed by a reset, so the number is enough.
let renderedGridKey = null;

export function renderCollection(state) {
    const isVisible = state.screen === "collection";
    setHidden(byId("collection-screen"), !isVisible);
    if (!isVisible) {
        return;
    }
    const { type, isResetDialogOpen } = state.collection;
    const imageType = getImageType(type);

    byId("collection-title").textContent = imageType.title;
    byId("collection-screen-progress").textContent = getCollectionProgressText(type);
    byId("reset-dialog-title").textContent = `Nullstille ${imageType.title}?`;
    setHidden(byId("reset-dialog"), !isResetDialogOpen);

    const gridKey = `${type}:${getCollectionProgress(type).collected}`;
    if (renderedGridKey !== gridKey) {
        const collection = getCollection();
        const items = sortByTitle(filterByType(images, type)).map((image) => createCollectionItem(image, collection));
        byId("collection-grid").replaceChildren(...items);
        renderedGridKey = gridKey;
    }
}
