// The "Øve" screen: browse the logos of a category, one at a time or all at once

import { images, filterByType, sortByTitle, shuffle, getImageUrl } from "../dataHelpers.js";
import { goBackToMenu } from "../router.js";
import { byId, setHidden, setToggleButton, setImageSource } from "./dom.js";

function orderImages(imagesToOrder, sortAlphabetically) {
    return sortAlphabetically ? sortByTitle(imagesToOrder) : shuffle(imagesToOrder);
}

export function openTraining(store, type) {
    store.update((state) => {
        const training = state.training;
        training.type = type;
        training.images = orderImages(filterByType(images, type), training.sortAlphabetically);
        training.index = 0;
        state.screen = "training";
    });
}

// Goes round to the first logo after the last one, and the other way
function showImageAt(store, index) {
    store.update(({ training }) => {
        training.index = (index + training.images.length) % training.images.length;
    });
}

export function initTraining(store) {
    byId("show-image-types-menu-screen").addEventListener("click", goBackToMenu);
    byId("previous-image-button").addEventListener("click", () => {
        showImageAt(store, store.state.training.index - 1);
    });
    byId("next-image-button").addEventListener("click", () => {
        showImageAt(store, store.state.training.index + 1);
    });
    byId("image-preview").addEventListener("click", () => {
        showImageAt(store, store.state.training.index + 1);
    });
    byId("toggle-image-order").addEventListener("click", () => {
        store.update(({ training }) => {
            training.sortAlphabetically = !training.sortAlphabetically;
            training.images = orderImages(training.images, training.sortAlphabetically);
            training.index = 0;
        });
    });
    byId("toggle-image-title").addEventListener("click", () => {
        store.update(({ training }) => {
            training.showTitle = !training.showTitle;
        });
    });
    byId("toggle-multiple-images").addEventListener("click", () => {
        store.update(({ training }) => {
            training.showAll = !training.showAll;
        });
    });
    byId("image-list-preview").addEventListener("click", (event) => {
        const itemElement = event.target.closest(".image-list-item");
        if (itemElement) {
            store.update(({ training }) => {
                training.index = Number(itemElement.dataset.index);
                training.showAll = false;
            });
        }
    });
}

function createImageListItem(image, index) {
    const itemElement = document.createElement("figure");
    itemElement.classList.add("image-list-item");
    itemElement.dataset.index = index;

    const imageElement = document.createElement("img");
    imageElement.setAttribute("src", getImageUrl(image));
    imageElement.setAttribute("alt", image.title);

    const titleElement = document.createElement("figcaption");
    titleElement.textContent = image.title;

    itemElement.append(imageElement, titleElement);
    return itemElement;
}

// The list of all logos is only made again when the logos or their order change
let renderedListImages = null;

export function renderTraining(state) {
    const isVisible = state.screen === "training";
    setHidden(byId("image-screen"), !isVisible);
    if (!isVisible) {
        return;
    }
    const { images: trainingImages, index, sortAlphabetically, showTitle, showAll } = state.training;
    const image = trainingImages[index];

    setImageSource(byId("image-preview"), getImageUrl(image));
    // Without alt text, screen readers would read the file name, which gives away the name
    byId("image-preview").setAttribute("alt", showTitle ? image.title : "Logo");
    byId("image-title").textContent = image.title;
    setHidden(byId("image-title"), !showTitle);
    byId("current-image-number").textContent = index + 1;
    byId("total-image-number").textContent = trainingImages.length;

    setToggleButton(byId("toggle-image-order"), sortAlphabetically);
    setToggleButton(byId("toggle-image-title"), showTitle);
    setToggleButton(byId("toggle-multiple-images"), showAll);

    setHidden(byId("image-preview-container"), showAll);
    setHidden(byId("image-navigation-bar"), showAll);
    setHidden(byId("image-list-preview-container"), !showAll);

    const listElement = byId("image-list-preview");
    listElement.classList.toggle("show-title", showTitle);
    if (renderedListImages !== trainingImages) {
        listElement.replaceChildren(...trainingImages.map(createImageListItem));
        renderedListImages = trainingImages;
    }
}
