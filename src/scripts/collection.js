// The "Samling" screen: an album per category. Collected logos are shown with their name,
// the rest as dark silhouettes.

function getCollectionScreenElement() {
    return document.getElementById("collection-screen");
}

function showCollectionScreen(type) {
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

function initCollectionScreen() {
    document.getElementById("collection-show-image-types-menu-screen").addEventListener("click", () => {
        getCollectionScreenElement().classList.add("hidden");
        showImageTypesMenuScreen();
    });
}
