// Shared setup for the tests. Run all tests with: npm test

import { readFile } from "node:fs/promises";
import { loadData } from "../src/scripts/dataHelpers.js";

export const rootDir = new URL("../", import.meta.url);

// Loads images.json and imageTypes.json from disk, the same way the app loads them in the browser
export async function loadTestData() {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url) => ({
        ok: true,
        json: async () => JSON.parse(await readFile(new URL(url, rootDir), "utf8"))
    });
    try {
        await loadData();
    } finally {
        globalThis.fetch = originalFetch;
    }
}

// Works like localStorage, with the items kept in a plain object
export function createFakeStorage(items = {}) {
    return {
        items: { ...items },
        getItem(key) {
            return Object.hasOwn(this.items, key) ? this.items[key] : null;
        },
        setItem(key, value) {
            this.items[key] = String(value);
        },
        removeItem(key) {
            delete this.items[key];
        }
    };
}

// Logos for tests that should not depend on the real data
export function createTestImages(count, type = "test") {
    return Array.from({ length: count }, (_, index) => ({ key: `logo-${index}`, title: `Logo ${index}`, type }));
}
