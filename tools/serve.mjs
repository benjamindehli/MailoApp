// Serves the app from the project folder, as GitHub Pages does, for the browser tests (see playwright.config.js).
// Uses only Node itself. Can also be used to try the app:
//
//     node tools/serve.mjs [port]
//
// Then open http://127.0.0.1:8080/ (the default port).

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = fileURLToPath(new URL("..", import.meta.url));
const port = Number(process.argv[2]) || 8080;

const CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".txt": "text/plain; charset=utf-8"
};

// The file for a URL path, or null if it is outside the project folder or hidden (such as .git)
function getFilePath(urlPath) {
    const decodedPath = decodeURIComponent(urlPath);
    if (decodedPath.split("/").some((part) => part.startsWith("."))) {
        return null;
    }
    const path = normalize(join(rootDir, decodedPath));
    return path.startsWith(rootDir) || `${path}${sep}` === rootDir ? path : null;
}

createServer(async (request, response) => {
    const { pathname } = new URL(request.url, "http://localhost");
    try {
        // Throws on a malformed address such as "/%E0"
        let path = getFilePath(pathname);
        if (path && (await stat(path)).isDirectory()) {
            path = join(path, "index.html");
        }
        const content = path ? await readFile(path) : null;
        if (!content) {
            throw new Error("Outside the project folder");
        }
        response.writeHead(200, {
            "Content-Type": CONTENT_TYPES[extname(path)] ?? "application/octet-stream",
            // Always the newest files, so the tests never see an old version
            "Cache-Control": "no-cache"
        });
        response.end(content);
    } catch {
        response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Not found");
    }
}).listen(port, "127.0.0.1", () => {
    console.log(`Serving the app at http://127.0.0.1:${port}/`);
});
