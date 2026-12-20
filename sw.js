// The files to store for offline use, with a hash of each file's content, are listed in precache-manifest.js.
// Generate it with `node tools/generate-precache.mjs` after changing any file the app uses.
// The browser checks imported scripts for changes too, so a new list is enough to install a new version of the app.
importScripts("precache-manifest.js");

// Other apps can be served from the same origin (e.g. on GitHub Pages), so only caches with this prefix are touched
const cacheNamePrefix = "Mailo App ";
const cacheName = `${cacheNamePrefix}${self.precacheManifest.version}`;
const hashHeader = "X-Precache-Hash";

// Reuse a file stored by an earlier version when its content has not changed, otherwise download it
async function precacheFile(cache, { url, hash }) {
    const cachedResponse = await caches.match(url);
    if (cachedResponse?.headers.get(hashHeader) === hash) {
        return cache.put(url, cachedResponse);
    }
    // Skip the browser's HTTP cache, so an old copy is never stored with the new hash
    const response = await fetch(url, { cache: "reload" });
    if (!response.ok) {
        throw new Error(`Could not cache ${url}: ${response.status}`);
    }
    const headers = new Headers(response.headers);
    headers.set(hashHeader, hash);
    const body = await response.blob();
    return cache.put(url, new Response(body, { status: response.status, statusText: response.statusText, headers }));
}

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches
            .open(cacheName)
            .then((cache) => Promise.all(self.precacheManifest.files.map((file) => precacheFile(cache, file))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", (event) => {
    // Remove caches from older versions of the app
    event.waitUntil(
        caches
            .keys()
            .then((cacheNames) =>
                Promise.all(
                    cacheNames
                        .filter((name) => name.startsWith(cacheNamePrefix) && name !== cacheName)
                        .map((name) => caches.delete(name))
                )
            )
            // Take over open pages right away, so they can reload with the new version (see init.js)
            .then(() => self.clients.claim())
    );
});

// Logos, icons, fonts and background rarely change, so they are served from the cache without waiting for the network.
// A changed file gets a new hash in precache-manifest.js, so it is fetched again when the new version is installed.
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
