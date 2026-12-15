import { images, imageTypes, filterByType, sortByTitle, getImageUrl } from "./dataHelpers.js";
import { showImageTypesMenuScreen, updateImageTypesMenuRecords } from "./domHelpers.js";
import { getCollection, isCollected, resetCategoryProgress, getCollectionProgressText } from "./scoreStorage.js";

// The "Samling" screen: an album per category. Collected logos are shown with their name,
// the rest as dark silhouettes.

let collectionScreenType = null;

function getCollectionScreenElement() {
    return document.getElementById("collection-screen");
}

function getResetDialogElement() {
    return document.getElementById("reset-dialog");
}

export function showCollectionScreen(type) {
    collectionScreenType = type;
    const imageType = imageTypes.find((imageTypeItem) => imageTypeItem.type === type);
    document.getElementById("collection-title").textContent = imageType.title;
    document.getElementById("collection-screen-progress").textContent = getCollectionProgressText(type);

    const collection = getCollection();
    const gridElement = document.getElementById("collection-grid");
    gridElement.innerHTML = "";
    sortByTitle(filterByType(images, type)).forEach((image) => {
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

        itemElement.appendChild(imageElement);
        itemElement.appendChild(captionElement);
        gridElement.appendChild(itemElement);
    });

    getCollectionScreenElement().classList.remove("hidden");
    document.getElementById("collection-grid-container").scrollTop = 0;
}

function openResetDialog() {
    const imageType = imageTypes.find((imageTypeItem) => imageTypeItem.type === collectionScreenType);
    document.getElementById("reset-dialog-title").textContent = `Nullstille ${imageType.title}?`;
    getResetDialogElement().classList.remove("hidden");
    // Focus the safe choice
    document.getElementById("reset-dialog-cancel-button").focus();
}

function closeResetDialog() {
    getResetDialogElement().classList.add("hidden");
    document.getElementById("collection-reset-button").focus();
}

export function initCollectionScreen(appState) {
    document.getElementById("collection-show-image-types-menu-screen").addEventListener("click", () => {
        getResetDialogElement().classList.add("hidden");
        getCollectionScreenElement().classList.add("hidden");
        updateImageTypesMenuRecords(appState);
        showImageTypesMenuScreen();
    });
    document.getElementById("collection-reset-button").addEventListener("click", openResetDialog);
    document.getElementById("reset-dialog-cancel-button").addEventListener("click", closeResetDialog);
    document.getElementById("reset-dialog-confirm-button").addEventListener("click", () => {
        resetCategoryProgress(collectionScreenType);
        closeResetDialog();
        showCollectionScreen(collectionScreenType);
    });
    getResetDialogElement().addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            closeResetDialog();
        }
    });
}
