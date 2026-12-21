// The "Samling" screen: an album per category. Collected logos are shown with their name and which games
// they were caught in, mastered ones (caught in both games) with a gold frame, and the rest as dark silhouettes.
// Tapping a collected logo shows it larger, with when it was first caught in each game, and arrows to flip to the
// collected logos before and after it. The filters at the top show only the logos still missing in one of the
// games, or the mastered ones.

import {
    images,
    filterByType,
    sortByTitle,
    getImageUrl,
    getImageType,
    hasDarkLogos
} from "../dataHelpers.js";
import { goBack, PROFILE_ROUTE } from "../router.js";
import {
    getCollection,
    getCaughtVariants,
    getCaughtDates,
    isCollected,
    isMastered,
    resetCategoryProgress,
    getCollectionProgress,
    getCaughtCount,
    COLLECTION_FILTERS,
    matchesCollectionFilter,
    getRestoreCount
} from "../storage.js";
import {
    byId,
    setHidden,
    setDialogOpen,
    setPressed,
    formatDate,
    GAMES,
    getGame,
    createGameIcon,
    createMasteredIcon
} from "./dom.js";

export function openCollection(store, type) {
    store.update((state) => {
        state.collection.type = type;
        state.collection.isResetDialogOpen = false;
        state.collection.detailImageKey = null;
        state.collection.filter = "all";
        state.screen = "collection";
    });
    byId("collection-scroll").scrollTop = 0;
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

// The logos in a category in alphabetical order, each with its number, as on the cards: [{ image, number }].
// The logos never change after loading, so the list for each category is made once.
const numberedImagesByType = new Map();

function getNumberedImages(type) {
    if (!numberedImagesByType.has(type)) {
        const numberedImages = sortByTitle(filterByType(images, type)).map((image, index) => {
            return { image, number: index + 1 };
        });
        numberedImagesByType.set(type, numberedImages);
    }
    return numberedImagesByType.get(type);
}

// The logos shown with a filter, e.g. only the mastered ones
function getFilteredImages(type, filter, collection) {
    return getNumberedImages(type).filter(({ image }) => matchesCollectionFilter(image, filter, collection));
}

// The logos the detail dialog can flip between: the collected ones on the screen, in the same order as the grid
function getDetailImages({ type, filter }) {
    const collection = getCollection();
    return getFilteredImages(type, filter, collection).filter(({ image }) => isCollected(image, collection));
}

// step: -1 for the logo before, 1 for the one after. Nothing happens at the ends.
function showNeighbour(store, step) {
    const detailImages = getDetailImages(store.state.collection);
    const index = detailImages.findIndex(({ image }) => image.key === store.state.collection.detailImageKey);
    const neighbour = detailImages[index + step];
    if (index === -1 || !neighbour) {
        return;
    }
    setDetailImage(store, neighbour.image.key);
    // A button that is disabled at the end loses the focus, so it moves to the other arrow
    if (document.activeElement?.disabled) {
        byId(step < 0 ? "collection-detail-next" : "collection-detail-previous").focus();
    }
}

function setFilter(store, filter) {
    store.update(({ collection }) => {
        collection.filter = filter;
    });
    byId("collection-scroll").scrollTop = 0;
}

// The game a "missing-..." filter is for, or undefined for the other filters
function getFilterGame(filter) {
    return GAMES.find((game) => filter === `missing-${game.variant}`);
}

// Each filter button has a label on top, with the game's icon for the missing ones, and a count under it
function createFilterButton(filter) {
    const buttonElement = document.createElement("button");
    buttonElement.classList.add("collection-filter");
    buttonElement.dataset.filter = filter;
    const labelElement = document.createElement("span");
    labelElement.classList.add("collection-filter-label");
    const game = getFilterGame(filter);
    if (game) {
        labelElement.append(createGameIcon(game), "mangler");
    } else if (filter === "mastered") {
        labelElement.append(createMasteredIcon(), "mestret");
    } else {
        labelElement.textContent = "Alle";
    }
    const countElement = document.createElement("span");
    countElement.classList.add("collection-filter-count");
    buttonElement.append(labelElement, countElement);
    return buttonElement;
}

export function initCollection(store) {
    byId("collection-back-button").addEventListener("click", () => goBack(PROFILE_ROUTE));
    const filtersElement = byId("collection-filters");
    filtersElement.append(...COLLECTION_FILTERS.map(createFilterButton));
    filtersElement.addEventListener("click", (event) => {
        const buttonElement = event.target.closest(".collection-filter");
        if (buttonElement) {
            setFilter(store, buttonElement.dataset.filter);
        }
    });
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
    byId("collection-detail-previous").addEventListener("click", () => showNeighbour(store, -1));
    byId("collection-detail-next").addEventListener("click", () => showNeighbour(store, 1));
    detailElement.addEventListener("keydown", (event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (step) {
            event.preventDefault();
            showNeighbour(store, step);
        }
    });
    // A swipe sideways on the dialog flips too, as in a photo album
    let swipeStartX = null;
    detailElement.addEventListener("touchstart", (event) => {
        swipeStartX = event.touches.length === 1 ? event.touches[0].clientX : null;
    });
    detailElement.addEventListener("touchend", (event) => {
        if (swipeStartX === null) {
            return;
        }
        const distance = event.changedTouches[0].clientX - swipeStartX;
        swipeStartX = null;
        if (Math.abs(distance) > 50) {
            showNeighbour(store, distance < 0 ? 1 : -1);
        }
    });
    detailElement.addEventListener("close", () => {
        if (store.state.collection.detailImageKey !== null) {
            setDetailImage(store, null);
        }
    });
}

// One badge per game, with the game's icon: in the game's color when the logo was caught in that game, dim when
// not yet
function createCaughtBadges(caughtVariants) {
    const badgesElement = document.createElement("span");
    badgesElement.classList.add("collection-item-badges");
    GAMES.forEach((game) => {
        const badgeElement = document.createElement("span");
        badgeElement.classList.add("collection-item-badge");
        badgeElement.classList.toggle("caught", caughtVariants.includes(game.variant));
        badgeElement.append(createGameIcon(game));
        badgesElement.appendChild(badgeElement);
    });
    return badgesElement;
}

// E.g. "Nr. 1, Agder, mestret" or "Nr. 2, Akershus, samlet i Gjett navn". The badges are icons only, so this
// says the same.
function getCollectionItemLabel(image, number, caughtVariants) {
    if (caughtVariants.length === GAMES.length) {
        return `Nr. ${number}, ${image.title}, mestret`;
    }
    return `Nr. ${number}, ${image.title}, samlet i ${getGame(caughtVariants[0]).name}`;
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

// The top row of a card: its number in the category, and the badges for the games it was caught in
function createCardTop(number, caughtVariants) {
    const topElement = document.createElement("span");
    topElement.classList.add("collection-item-top");
    const numberElement = document.createElement("span");
    numberElement.classList.add("collection-item-number");
    numberElement.textContent = `Nr. ${number}`;
    topElement.append(numberElement);
    if (caughtVariants.length > 0) {
        topElement.append(createCaughtBadges(caughtVariants));
    }
    return topElement;
}

// Every logo is a card of the same size, like in a collector's album. number: its place in the category, in
// alphabetical order, so it stays the same with any filter. Collected logos are buttons that open the detail
// dialog, and the rest are dark cards with the silhouette and "???".
function createCollectionItem(image, number, collection) {
    if (!isCollected(image, collection)) {
        const itemElement = document.createElement("div");
        itemElement.classList.add("collection-item");
        const nameElement = createItemName("???");
        nameElement.setAttribute("aria-hidden", "true");
        itemElement.append(createCardTop(number, []), createItemImage(image, `Nr. ${number}, ikke samlet ennå`));
        itemElement.append(nameElement);
        return itemElement;
    }
    const caughtVariants = getCaughtVariants(image, collection);
    const itemElement = document.createElement("button");
    itemElement.classList.add("collection-item", "collected");
    itemElement.classList.toggle("mastered", isMastered(image, collection));
    itemElement.dataset.key = image.key;
    itemElement.setAttribute("aria-label", getCollectionItemLabel(image, number, caughtVariants));
    itemElement.append(createCardTop(number, caughtVariants), createItemImage(image, ""), createItemName(image.title));
    return itemElement;
}

// One row per game: "Gjett navn  ✓ 20. des. 2026" or "Gjett bilde  Ikke samlet ennå"
function createDetailGameRows(image) {
    const caughtDates = getCaughtDates(image);
    return GAMES.flatMap((game) => {
        const date = caughtDates[game.variant];
        const termElement = document.createElement("dt");
        termElement.append(createGameIcon(game), game.name);
        const valueElement = document.createElement("dd");
        valueElement.classList.toggle("caught", Boolean(date));
        valueElement.textContent = date ? `✓ ${formatDate(date)}` : "Ikke samlet ennå";
        return [termElement, valueElement];
    });
}

function renderDetail(collectionState) {
    const detailImages = getDetailImages(collectionState);
    const index = detailImages.findIndex(({ image }) => image.key === collectionState.detailImageKey);
    // Closed if the logo is gone or not collected, e.g. after a reset or with an old key
    const isOpen = index !== -1;
    setDialogOpen(byId("collection-detail"), isOpen);
    if (!isOpen) {
        return;
    }
    const { image, number } = detailImages[index];
    const total = getNumberedImages(collectionState.type).length;
    byId("collection-detail-number").textContent = `Nr. ${number} av ${total}`;
    byId("collection-detail-previous").disabled = index === 0;
    byId("collection-detail-next").disabled = index === detailImages.length - 1;
    const mastered = isMastered(image);
    byId("collection-detail").classList.toggle("mastered", mastered);
    byId("collection-detail-image").setAttribute("src", getImageUrl(image));
    byId("collection-detail-title").textContent = image.title;
    const statusElement = byId("collection-detail-status");
    statusElement.replaceChildren(...(mastered ? [createMasteredIcon(), "Mestret"] : ["Samlet"]));
    byId("collection-detail-games").replaceChildren(...createDetailGameRows(image));
}

// The counts on the filter buttons, and what screen readers hear for each, e.g. "Mangler i Gjett navn, 7"
function renderFilters(type, selectedFilter) {
    const { collected, mastered, total } = getCollectionProgress(type);
    byId("collection-filters")
        .querySelectorAll(".collection-filter")
        .forEach((buttonElement) => {
            const { filter } = buttonElement.dataset;
            const game = getFilterGame(filter);
            let count = `${collected}/${total}`;
            let label = `Alle, ${collected} av ${total} samlet`;
            if (game) {
                count = total - getCaughtCount(type, game.variant);
                label = `Mangler i ${game.name}, ${count}`;
            } else if (filter === "mastered") {
                count = mastered;
                label = `Mestret, ${count}`;
            }
            buttonElement.querySelector(".collection-filter-count").textContent = count;
            buttonElement.setAttribute("aria-label", label);
            setPressed(buttonElement, filter === selectedFilter);
        });
}

// Shown instead of the grid when no logos match the filter
function getEmptyText(filter) {
    const game = getFilterGame(filter);
    if (game) {
        return `Alle er samlet i ${game.name}!`;
    }
    return "Ingen er mestret ennå. Samle en i begge spillene for å mestre den.";
}

// The grid is only made again when the category, the filter, or the number of collected or mastered logos
// changes. Logos are only ever added to the collection, or all removed by a reset, so the numbers are enough,
// except after a backup is restored, which can change which logos are collected.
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
    byId("collection-screen").classList.toggle("dark-logos", hasDarkLogos(type));

    const { filter } = state.collection;
    byId("collection-title").textContent = imageType.title;
    byId("collection-reset-label").textContent = `Nullstill ${imageType.title}`;
    byId("reset-dialog-title").textContent = `Nullstille ${imageType.title}?`;
    renderFilters(type, filter);

    const { collected, mastered } = getCollectionProgress(type);
    const gridKey = `${type}:${filter}:${collected}:${mastered}:${getRestoreCount()}`;
    if (renderedGridKey !== gridKey) {
        const collection = getCollection();
        const items = getFilteredImages(type, filter, collection).map(({ image, number }) => {
            return createCollectionItem(image, number, collection);
        });
        byId("collection-grid").replaceChildren(...items);
        byId("collection-empty").textContent = getEmptyText(filter);
        setHidden(byId("collection-empty"), items.length > 0);
        renderedGridKey = gridKey;
    }
    renderDetail(state.collection);
}
