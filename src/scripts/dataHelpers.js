// The logo data is kept as JSON in src/data and loaded once at startup
export let images = [];
export let imageTypes = [];
// The most similar logos for each logo, made by tools/similar-images.html. See similarity.js.
export let similarImages = {};

async function fetchJson(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Could not load ${url}: ${response.status}`);
    }
    return response.json();
}

export async function loadData() {
    [images, imageTypes, similarImages] = await Promise.all([
        fetchJson("src/data/images.json"),
        fetchJson("src/data/imageTypes.json"),
        // The game works without look-alikes (only random wrong answers), and the tool that makes this file
        // needs the app to load without it
        fetchJson("src/data/similarImages.json").catch(() => ({}))
    ]);
}

// The lists by type, made once for each list, since the game and the achievements ask for them on every answer.
// Frozen, so they can be shared: use a copy to change one.
const listsByType = new WeakMap();

export function filterByType(array, type) {
    if (!listsByType.has(array)) {
        listsByType.set(array, new Map());
    }
    const byType = listsByType.get(array);
    if (!byType.has(type)) {
        byType.set(type, Object.freeze(array.filter((item) => item.type === type)));
    }
    return byType.get(type);
}

// Norwegian order (æ, ø and å last). Made once, since sorting with it is much faster than localeCompare.
const collator = new Intl.Collator("nb-NO");

// Returns a sorted copy, the array itself is not changed
export function sortByTitle(array) {
    return [...array].sort((a, b) => collator.compare(a.title, b.title));
}

export function getImageType(type) {
    return imageTypes.find((imageType) => imageType.type === type);
}

// Categories with "darkLogos": true in imageTypes.json have logos that can be dark, e.g. black car emblems.
// They get a soft light outline (see .dark-logos in main.css), so they can be seen on the dark app.
export function hasDarkLogos(type) {
    return getImageType(type)?.darkLogos === true;
}

// E.g. "src/data/images/fylke_agder.svg"
export function getImageUrl(image) {
    return `src/data/images/${image.type}_${image.key}.${image.fileExtension || "svg"}`;
}

// E.g. "src/data/imageTypes/type_fylke.svg"
export function getImageTypeUrl(imageType) {
    return `src/data/imageTypes/type_${imageType.type}.svg`;
}

export function shuffle(array) {
    const result = [...array];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}
