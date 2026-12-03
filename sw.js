const cacheName = "Mailo App v8";

// Load the logo data, so the list of logos to cache is built from images.js and imageTypes.js.
// Adding a logo to images.js is enough to have it cached for offline use.
importScripts("src/data/imageTypes.js", "src/data/images.js", "src/scripts/dataHelpers.js");

const imagesAsset = images.map(getImageUrl).concat(imageTypes.map(getImageTypeUrl));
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
    "src/assets/icons/shuffle.svg",
    "src/assets/icons/sort_by_alpha.svg",
    "src/assets/icons/visibility_off.svg",
    "src/assets/icons/visibility_on.svg"
];
const dataAsset = ["src/data/imageTypes.js", "src/data/images.js"];
const cacheAsset = ["index.html"].concat(imagesAsset, scriptsAsset, stylesAsset, fontsAsset, iconsAsset, dataAsset); //this is the asset that we want to cache

self.addEventListener("install", (e) => {
    console.log("service worker installed");
    e.waitUntil(
        caches
            .open(cacheName)
            .then((cache) => {
                console.log("service worker: caching files");
                return cache.addAll(cacheAsset);
            })
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", (e) => {
    console.log("service worker activated");

    //removing unwanted caches
    e.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cache) => {
                    if (cache !== cacheName) {
                        console.log("Service worker: clear old caches");
                        return caches.delete(cache);
                    }
                })
            );
        })
    );
});

self.addEventListener("fetch", (e) => {
    console.log("service worker: fetching");
    //checking if the live site is avaialble and if not, responsd with the cache site
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
