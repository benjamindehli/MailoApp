// Imports a category of logos from Wikimedia Commons, described by a manifest such as tools/bilmerker.json:
//
//     { "type": "bilmerke", "title": "Bilmerker", "darkLogos": true,
//       "logos": [{ "key": "audi", "title": "Audi", "file": "Audi-Logo 2016.svg", "license": "Public domain" }] }
//
//     node tools/import-commons-logos.mjs tools/bilmerker.json
//
// Behind a proxy (as in the dev container), run it with NODE_USE_ENV_PROXY=1 so fetch uses HTTPS_PROXY.
//
// Only files that Commons marks as public domain are imported: the licence of every file is checked on Commons
// first, and the import stops if one is not public domain. Logos already in src/data/images are kept, so a
// run that is stopped by Commons' rate limit can be started again. Use --refresh to download them all again.
// Logos with an "edited" note in the manifest (e.g. the name under the emblem removed) were changed by hand after
// the download, so they are kept even with --refresh. Delete such a file to download the original again.
//
// Writes the logos to src/data/images/<type>_<key>.svg, replaces the entries of the type in images.json, and
// adds or updates the category in imageTypes.json. The category icon, src/data/imageTypes/type_<type>.svg,
// must be made by hand. Afterwards: make a new similarImages.json with tools/similar-images.html, then run
// npm run precache.

import { readFileSync, writeFileSync, existsSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const API = "https://commons.wikimedia.org/w/api.php";
// Commons asks scripts to say what they are
const HEADERS = { "User-Agent": "MailoApp-logo-import/1.0 (tools/import-commons-logos.mjs)" };
// Commons limits how fast files may be downloaded, so there is a pause between them
const DOWNLOAD_PAUSE_MS = 5000;

const rootDir = fileURLToPath(new URL("..", import.meta.url));
const imagesDir = join(rootDir, "src/data/images");
const imagesFile = join(rootDir, "src/data/images.json");
const imageTypesFile = join(rootDir, "src/data/imageTypes.json");

const manifestPath = process.argv[2];
const refresh = process.argv.includes("--refresh");
if (!manifestPath || !existsSync(manifestPath)) {
    console.error("Usage: node tools/import-commons-logos.mjs <manifest.json> [--refresh]");
    process.exit(1);
}
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const { type, title, darkLogos, logos } = manifest;
if (!existsSync(join(rootDir, `src/data/imageTypes/type_${type}.svg`))) {
    console.error(`Make the category icon src/data/imageTypes/type_${type}.svg first.`);
    process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Fetches with a few new tries when Commons says there have been too many requests
async function fetchWithRetry(url) {
    for (let attempt = 1; attempt <= 6; attempt++) {
        const response = await fetch(url, { headers: HEADERS });
        if (response.status !== 429) {
            if (!response.ok) {
                throw new Error(`${response.status} for ${url}`);
            }
            return response;
        }
        const waitSeconds = Number(response.headers.get("retry-after")) || 30 * attempt;
        console.log(`  Commons asks to wait, trying again in ${waitSeconds} s`);
        await sleep(waitSeconds * 1000);
    }
    throw new Error(`Commons kept saying "too many requests" for ${url}. Try again later.`);
}

// The licence and download address of each file, from the Commons API, 50 files at a time
async function getFileInfo(fileNames) {
    const info = new Map();
    for (let index = 0; index < fileNames.length; index += 50) {
        const batch = fileNames.slice(index, index + 50);
        const params = new URLSearchParams({
            action: "query",
            format: "json",
            formatversion: "2",
            titles: batch.map((fileName) => `File:${fileName}`).join("|"),
            prop: "imageinfo",
            iiprop: "url|extmetadata",
            iiextmetadatafilter: "License|LicenseShortName"
        });
        const result = await (await fetchWithRetry(`${API}?${params}`)).json();
        const normalized = new Map((result.query.normalized ?? []).map(({ from, to }) => [to, from]));
        result.query.pages.forEach((page) => {
            const fileName = (normalized.get(page.title) ?? page.title).replace(/^File:/, "");
            const imageInfo = page.imageinfo?.[0];
            if (imageInfo) {
                const metadata = imageInfo.extmetadata ?? {};
                info.set(fileName, {
                    url: imageInfo.url.split("?")[0],
                    license: metadata.License?.value ?? "",
                    licenseName: metadata.LicenseShortName?.value ?? ""
                });
            }
        });
    }
    return info;
}

const fileInfo = await getFileInfo(logos.map(({ file }) => file));
const problems = logos.flatMap(({ file }) => {
    const info = fileInfo.get(file);
    if (!info) {
        return [`${file}: not found on Commons`];
    }
    // "pd" is Commons' code for all the public domain licences
    return info.license.startsWith("pd") ? [] : [`${file}: ${info.licenseName || "no licence"}, not public domain`];
});
if (problems.length > 0) {
    console.error(`Nothing was imported:\n  ${problems.join("\n  ")}`);
    process.exit(1);
}

let downloaded = 0;
for (const { key, file, edited } of logos) {
    const target = join(imagesDir, `${type}_${key}.svg`);
    if (existsSync(target) && (!refresh || edited)) {
        continue;
    }
    if (downloaded > 0) {
        await sleep(DOWNLOAD_PAUSE_MS);
    }
    console.log(`Downloading ${file}`);
    const svg = await (await fetchWithRetry(fileInfo.get(file).url)).text();
    if (!/<svg[\s>]/.test(svg.slice(0, 2000))) {
        throw new Error(`${file} is not an SVG file`);
    }
    writeFileSync(target, svg);
    downloaded++;
}

// Logos of the type that are no longer in the manifest are removed. Only now, after the downloads, so a run that
// stops halfway leaves the logos images.json still lists.
const keys = new Set(logos.map(({ key }) => key));
readdirSync(imagesDir)
    .filter((fileName) => fileName.startsWith(`${type}_`) && !keys.has(fileName.slice(type.length + 1, -4)))
    .forEach((fileName) => unlinkSync(join(imagesDir, fileName)));

const entries = logos
    .map(({ key, title: logoTitle }) => ({ key, title: logoTitle, type }))
    .sort((a, b) => a.title.localeCompare(b.title, "nb"));
const images = JSON.parse(readFileSync(imagesFile, "utf8")).filter((image) => image.type !== type).concat(entries);
writeFileSync(imagesFile, `[\n${images.map((image) => `    ${JSON.stringify(image)}`).join(",\n")}\n]\n`);

const imageType = { type, title, ...(darkLogos ? { darkLogos } : {}) };
const imageTypes = JSON.parse(readFileSync(imageTypesFile, "utf8"));
const index = imageTypes.findIndex((existing) => existing.type === type);
imageTypes.splice(index === -1 ? imageTypes.length : index, index === -1 ? 0 : 1, imageType);
writeFileSync(imageTypesFile, `[\n${imageTypes.map((entry) => `    ${JSON.stringify(entry)}`).join(",\n")}\n]\n`);

console.log(`Imported ${logos.length} logos for ${title} (${downloaded} downloaded, the rest were already there).`);
console.log("Next: make a new similarImages.json with tools/similar-images.html, then run npm run precache.");
