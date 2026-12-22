// Imports a category of logos from Wikimedia Commons, described by a manifest such as tools/bilmerker.json:
//
//     { "type": "bilmerke", "title": "Bilmerker", "darkLogos": true,
//       "logos": [{ "key": "audi", "title": "Audi", "file": "Audi-Logo 2016.svg", "license": "Public domain" }] }
//
//     node tools/import-commons-logos.mjs tools/bilmerker.json
//
// Behind a proxy (as in the dev container), run it with NODE_USE_ENV_PROXY=1 so fetch uses HTTPS_PROXY.
//
// Only files that Commons marks as public domain, CC0 (given to the public domain by the author) or "Copyrighted
// free use" (free for anyone to use for any purpose, e.g. the flag of Mississippi) are imported: the licence of
// every file is checked on Commons first, and the import stops if one is something else. Logos already in
// src/data/images are kept, so a run that is stopped by Commons' rate limit can be started again. Use --refresh
// to download them all again.
// A logo can also come from Simple Icons (https://simpleicons.org, CC0) instead of Commons, given by its slug:
//
//     { "key": "github", "title": "GitHub", "simpleIcon": "github", "license": "CC0" }
//
// Simple Icons are of one colour, so they are given the brand colour from its data. Some icons there have a
// licence of their own instead of CC0; the import stops if one of those is used.
// Logos with an "edited" note in the manifest (e.g. the name under the emblem removed) were changed by hand after
// the download, so they are kept even with --refresh. Delete such a file to download the original again.
//
// Writes the logos, made smaller with SVGO, to src/data/images/<type>_<key>.svg, replaces the entries of the type
// in images.json, and adds or updates the category in imageTypes.json. The category icon,
// src/data/imageTypes/type_<type>.svg, must be made by hand. Afterwards: make a new similarImages.json with
// tools/similar-images.html, then run npm run precache.

import { existsSync } from "node:fs";
import {
    getImagePath, getImageTypeIconPath, imageTypesFile, readJson, removeStaleImages, replaceImagesOfType,
    sortByTitle, writeJsonLines, writeSvg
} from "./import-helpers.mjs";

const API = "https://commons.wikimedia.org/w/api.php";
const SIMPLE_ICONS = "https://raw.githubusercontent.com/simple-icons/simple-icons/develop";
// Commons asks scripts to say what they are
const HEADERS = { "User-Agent": "MailoApp-logo-import/1.0 (tools/import-commons-logos.mjs)" };
// Commons limits how fast files may be downloaded, so there is a pause between them
const DOWNLOAD_PAUSE_MS = 5000;

const manifestPath = process.argv[2];
const refresh = process.argv.includes("--refresh");
if (!manifestPath || !existsSync(manifestPath)) {
    console.error("Usage: node tools/import-commons-logos.mjs <manifest.json> [--refresh]");
    process.exit(1);
}
const manifest = readJson(manifestPath);
const { type, title, darkLogos, logos } = manifest;
if (!existsSync(getImageTypeIconPath(type))) {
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

// The brand colour and licence of each Simple Icons icon, by slug. Icons without their own licence are CC0.
async function getSimpleIcons() {
    const icons = await (await fetchWithRetry(`${SIMPLE_ICONS}/data/simple-icons.json`)).json();
    return new Map(icons.map((icon) => [icon.slug ?? getSimpleIconSlug(icon.title), icon]));
}

// The slug Simple Icons makes from a title when the data has none
function getSimpleIconSlug(iconTitle) {
    const replacements = {
        "+": "plus", ".": "dot", "&": "and", đ: "d", ħ: "h", ı: "i", ĸ: "k", ŀ: "l", ł: "l", ß: "ss", ŧ: "t"
    };
    return iconTitle
        .replace(/[+.&đħıĸŀłßŧ]/g, (character) => replacements[character])
        .normalize("NFD")
        .replace(/[^a-zA-Z\d]/g, "")
        .toLowerCase();
}

const commonsLogos = logos.filter(({ file }) => file);
const fileInfo = await getFileInfo(commonsLogos.map(({ file }) => file));
const simpleIcons = logos.some(({ simpleIcon }) => simpleIcon) ? await getSimpleIcons() : new Map();
const problems = logos.flatMap(({ file, simpleIcon }) => {
    if (simpleIcon) {
        const icon = simpleIcons.get(simpleIcon);
        if (!icon) {
            return [`${simpleIcon}: not found in Simple Icons`];
        }
        return icon.license ? [`${simpleIcon}: ${icon.license.type} in Simple Icons, not CC0`] : [];
    }
    const info = fileInfo.get(file);
    if (!info) {
        return [`${file}: not found on Commons`];
    }
    // "pd" is Commons' code for all the public domain licences
    const isFree =
        info.license.startsWith("pd") || info.license === "cc0" || info.licenseName === "Copyrighted free use";
    return isFree ? [] : [`${file}: ${info.licenseName || "no licence"}, not public domain, CC0 or free use`];
});
if (problems.length > 0) {
    console.error(`Nothing was imported:\n  ${problems.join("\n  ")}`);
    process.exit(1);
}

// Downloads a logo, from Simple Icons with the brand colour, or from Commons
async function download({ file, simpleIcon }) {
    if (simpleIcon) {
        console.log(`Downloading ${simpleIcon} from Simple Icons`);
        const svg = await (await fetchWithRetry(`${SIMPLE_ICONS}/icons/${simpleIcon}.svg`)).text();
        return svg.replace("<svg ", `<svg fill="#${simpleIcons.get(simpleIcon).hex}" `);
    }
    console.log(`Downloading ${file}`);
    return (await fetchWithRetry(fileInfo.get(file).url)).text();
}

let downloaded = 0;
for (const logo of logos) {
    const { key, file, simpleIcon, edited } = logo;
    const target = getImagePath(type, key);
    if (existsSync(target) && (!refresh || edited)) {
        continue;
    }
    // Only Commons limits how fast files may be downloaded
    if (downloaded > 0 && file) {
        await sleep(DOWNLOAD_PAUSE_MS);
    }
    const svg = await download(logo);
    // The root can have a prefix, e.g. <svg:svg> from Inkscape
    if (!/<(svg:)?svg[\s>]/.test(svg.slice(0, 2000))) {
        throw new Error(`${file ?? simpleIcon} is not an SVG file`);
    }
    writeSvg(target, svg);
    downloaded++;
}

// Logos of the type that are no longer in the manifest are removed. Only now, after the downloads, so a run that
// stops halfway leaves the logos images.json still lists.
removeStaleImages(type, logos.map(({ key }) => key));
replaceImagesOfType(type, sortByTitle(logos.map(({ key, title: logoTitle }) => ({ key, title: logoTitle, type }))));

const imageType = { type, title, ...(darkLogos ? { darkLogos } : {}) };
const imageTypes = readJson(imageTypesFile);
const index = imageTypes.findIndex((existing) => existing.type === type);
imageTypes.splice(index === -1 ? imageTypes.length : index, index === -1 ? 0 : 1, imageType);
writeJsonLines(imageTypesFile, imageTypes);

console.log(`Imported ${logos.length} logos for ${title} (${downloaded} downloaded, the rest were already there).`);
console.log("Next: make a new similarImages.json with tools/similar-images.html, then run npm run precache.");
