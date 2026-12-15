// The logo data is kept as JSON in src/data and loaded once at startup (also by the service worker)
export let images = [];
export let imageTypes = [];

async function fetchJson(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Could not load ${url}: ${response.status}`);
    }
    return response.json();
}

export async function loadData() {
    [images, imageTypes] = await Promise.all([
        fetchJson("src/data/images.json"),
        fetchJson("src/data/imageTypes.json")
    ]);
}

function filterByPropertyValue(array, property, value) {
    return array.filter((arrayItem) => {
        return arrayItem[property] === value;
    });
}

export function filterByType(array, type) {
    return filterByPropertyValue(array, "type", type);
}

// Returns a sorted copy, the array itself is not changed
function sortByPropertyValue(array, property) {
    return [...array].sort((a, b) => {
        return a[property].localeCompare(b[property], "no-NB");
    });
}

export function sortByTitle(array) {
    return sortByPropertyValue(array, "title");
}

export function getImageType(type) {
    return imageTypes.find((imageType) => imageType.type === type);
}

function getImagePath() {
    return "src/data/images/";
}

function getImageTypePath() {
    return "src/data/imageTypes/";
}

function getImageFileName(image) {
    return `${image.type}_${image.key}.${image.fileExtension || "svg"}`;
}

function getImageTypeFileName(imageType) {
    return `type_${imageType.type}.svg`;
}

export function getImageUrl(image) {
    const imagePath = getImagePath();
    const imageFileName = getImageFileName(image);
    return `${imagePath}${imageFileName}`;
}

export function getImageTypeUrl(imageType) {
    const imageTypePath = getImageTypePath();
    const imageTypeFileName = getImageTypeFileName(imageType);
    return `${imageTypePath}${imageTypeFileName}`;
}

export function shuffle(array) {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}
