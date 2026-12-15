const cacheName = "Mailo App v12";

// The list of logos to cache is built from images.json and imageTypes.json when installing.
// Adding a logo to images.json is enough to have it cached for offline use.
// The file names follow the same pattern as getImageUrl and getImageTypeUrl in dataHelpers.js.
async function getLogoUrls() {
    const dataUrls = ["src/data/images.json", "src/data/imageTypes.json"];
    const [images, imageTypes] = await Promise.all(
        dataUrls.map((url) => fetch(url).then((response) => response.json()))
    );
    return images
        .map((image) => `src/data/images/${image.type}_${image.key}.${image.fileExtension || "svg"}`)
        .concat(imageTypes.map((imageType) => `src/data/imageTypes/type_${imageType.type}.svg`));
}

const scriptsAsset = [
    "src/scripts/dataHelpers.js",
    "src/scripts/domHelpers.js",
    "src/scripts/init.js",
    "src/scripts/state.js",
    "src/scripts/scoreStorage.js",
    "src/scripts/game.js",
    "src/scripts/similarity.js",
    "src/scripts/effects.js",
    "src/scripts/collection.js"
];
const stylesAsset = ["src/styles/fonts.css", "src/styles/main.css"];
const fontsAsset = [
    "src/assets/fonts/400-latin-ext.woff2",
    "src/assets/fonts/400-latin.woff2",
    "src/assets/fonts/700-latin-ext.woff2",
    "src/assets/fonts/700-latin.woff2"
];
const iconsAsset = [
    "src/assets/background.webp",
    "src/assets/icons/arrow_left.svg",
    "src/assets/icons/arrow_right.svg",
    "src/assets/icons/gallery.svg",
    "src/assets/icons/image.svg",
    "src/assets/icons/list.svg",
    "src/assets/icons/reset.svg",
    "src/assets/icons/shuffle.svg",
    "src/assets/icons/sort_by_alpha.svg",
    "src/assets/icons/visibility_off.svg",
    "src/assets/icons/visibility_on.svg"
];
const dataAsset = ["src/data/imageTypes.json", "src/data/images.json"];

async function getCacheAsset() {
    const imagesAsset = await getLogoUrls();
    return ["index.html"].concat(imagesAsset, scriptsAsset, stylesAsset, fontsAsset, iconsAsset, dataAsset);
}

self.addEventListener("install", (event) => {
    event.waitUntil(
        Promise.all([caches.open(cacheName), getCacheAsset()])
            .then(([cache, cacheAsset]) => cache.addAll(cacheAsset))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", (event) => {
    // Remove caches from older versions of the app
    event.waitUntil(
        caches
            .keys()
            .then((cacheNames) =>
                Promise.all(cacheNames.filter((name) => name !== cacheName).map((name) => caches.delete(name)))
            )
    );
});

// Logos, icons, fonts and background rarely change, so they are served from the cache without waiting for the network.
// If one of these files is replaced with the same file name, bump cacheName to make sure it is fetched again.
const cacheFirstPaths = ["/src/data/images/", "/src/data/imageTypes/", "/src/assets/"];

async function cacheFirst(request) {
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
        return cachedResponse;
    }
    const response = await fetch(request);
    if (response.ok) {
        const cache = await caches.open(cacheName);
        cache.put(request, response.clone());
    }
    return response;
}

// Everything else (index.html, scripts, styles, data) is fetched from the network first so updates show up right away.
// The fresh copy is stored, so the app works offline with the latest version it has seen.
async function networkFirst(request) {
    try {
        const response = await fetch(request);
        if (response.ok) {
            const cache = await caches.open(cacheName);
            cache.put(request, response.clone());
        }
        return response;
    } catch (error) {
        const cachedResponse = await caches.match(request);
        if (cachedResponse) {
            return cachedResponse;
        }
        // Opening the app offline from e.g. /MailoApp/ instead of /MailoApp/index.html
        if (request.mode === "navigate") {
            const cachedIndex = await caches.match("index.html");
            if (cachedIndex) {
                return cachedIndex;
            }
        }
        throw error;
    }
}

self.addEventListener("fetch", (event) => {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== "GET" || url.origin !== self.location.origin) {
        return;
    }
    const isCacheFirst = cacheFirstPaths.some((path) => url.pathname.includes(path));
    event.respondWith(isCacheFirst ? cacheFirst(request) : networkFirst(request));
});
