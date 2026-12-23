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

// Stores a response for offline use. Through event.waitUntil, so the browser does not stop the service worker
// before it is stored.
function storeInCache(event, response) {
    if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(cacheName).then((cache) => cache.put(event.request, copy)));
    }
    return response;
}

async function cacheFirst(event) {
    const cachedResponse = await caches.match(event.request);
    return cachedResponse ?? storeInCache(event, await fetch(event.request));
}

// The stored copy of a file. Opening the app offline from e.g. /MailoApp/ instead of /MailoApp/index.html
// gives the stored index.html.
async function findInCache(request) {
    const cachedResponse = await caches.match(request);
    if (cachedResponse || request.mode !== "navigate") {
        return cachedResponse;
    }
    return caches.match("index.html");
}

// How long to wait for the network before the stored copy is used, so the app starts on a weak connection too.
// After a wait like that, stored copies are used right away for a while: the app loads in a chain (index.html,
// the scripts, the scripts they import, the data), and each step should not wait again.
const NETWORK_TIMEOUT_MS = 3000;
const SLOW_NETWORK_MS = 30000;
let slowNetworkUntil = 0;

// Everything else (index.html, scripts, styles, data) is fetched from the network first so updates show up right away.
// The fresh copy is stored, so the app works offline with the latest version it has seen. If the network is gone or
// slow, the stored copy is used. An answer that comes too late is still stored for the next time.
async function networkFirst(event) {
    const startedAt = Date.now();
    const fromNetwork = fetch(event.request).then((response) => {
        // A quick answer means the network is fine again
        if (Date.now() - startedAt < NETWORK_TIMEOUT_MS) {
            slowNetworkUntil = 0;
        }
        return storeInCache(event, response);
    });
    event.waitUntil(fromNetwork.catch(() => {}));
    const cachedResponse = await findInCache(event.request);
    if (!cachedResponse) {
        return fromNetwork;
    }
    const waitMs = Date.now() < slowNetworkUntil ? 0 : NETWORK_TIMEOUT_MS;
    let timeoutId = null;
    const timeout = new Promise((resolve) => {
        timeoutId = setTimeout(() => {
            slowNetworkUntil = Date.now() + SLOW_NETWORK_MS;
            resolve(cachedResponse);
        }, waitMs);
    });
    // Only a wait that ran out means the network is slow. Without this, the timer would still go off after a quick
    // answer, and the next load would use stored copies for no reason.
    const fromNetworkOrCache = fromNetwork.catch(() => cachedResponse).finally(() => clearTimeout(timeoutId));
    return Promise.race([fromNetworkOrCache, timeout]);
}

self.addEventListener("fetch", (event) => {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== "GET" || url.origin !== self.location.origin) {
        return;
    }
    const isCacheFirst = cacheFirstPaths.some((path) => url.pathname.includes(path));
    event.respondWith(isCacheFirst ? cacheFirst(event) : networkFirst(event));
});
