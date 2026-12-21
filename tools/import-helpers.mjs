// Shared parts of the import scripts: where the data is, and how images.json and the image files are updated.

import { readFileSync, writeFileSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { optimize } from "svgo";

export const rootDir = fileURLToPath(new URL("..", import.meta.url));
export const imagesDir = join(rootDir, "src/data/images");
export const imageTypesFile = join(rootDir, "src/data/imageTypes.json");
export const imageTypeIconsDir = join(rootDir, "src/data/imageTypes");
const imagesFile = join(rootDir, "src/data/images.json");

export function getImagePath(type, key) {
    return join(imagesDir, `${type}_${key}.svg`);
}

export function getImageTypeIconPath(type) {
    return join(imageTypeIconsDir, `type_${type}.svg`);
}

export function readJson(file) {
    return JSON.parse(readFileSync(file, "utf8"));
}

export function readImages() {
    return readJson(imagesFile);
}

// Writes a JSON list with one entry on each line, as images.json and imageTypes.json are written
export function writeJsonLines(file, entries) {
    writeFileSync(file, `[\n${entries.map((entry) => `    ${JSON.stringify(entry)}`).join(",\n")}\n]\n`);
}

const collator = new Intl.Collator("nb");
export function sortByTitle(entries) {
    return entries.sort((a, b) => collator.compare(a.title, b.title));
}

// Puts the new entries of a type in images.json in place of the old ones, after the other types
export function replaceImagesOfType(type, entries, images = readImages()) {
    writeJsonLines(imagesFile, images.filter((image) => image.type !== type).concat(entries));
}

// Deletes the image files of a type that are not among the keys. Call it after the new files are written, so a run
// that stops halfway leaves the files images.json still lists.
export function removeStaleImages(type, keys) {
    const keySet = new Set(keys);
    readdirSync(imagesDir)
        .filter((fileName) => fileName.startsWith(`${type}_`) && !keySet.has(fileName.slice(type.length + 1, -4)))
        .forEach((fileName) => unlinkSync(join(imagesDir, fileName)));
}

// The Norwegian name of a country or region from the Unicode CLDR data in Node, e.g. "se" → "Sverige"
const regionNames = new Intl.DisplayNames(["nb"], { type: "region", fallback: "none" });
export function getRegionName(code) {
    return regionNames.of(code.toUpperCase());
}

// Makes an SVG file smaller without changing how it looks: removes editor data, comments and unused definitions,
// and writes the shapes more briefly. The images are only shown, never edited, so nothing is kept for editing.
// convertTransform is left out: it merges transforms with rounding that made some road signs 4% too big.
export function optimizeSvg(svg) {
    return optimize(svg, {
        multipass: true,
        plugins: [{ name: "preset-default", params: { overrides: { convertTransform: false } } }]
    }).data;
}

export function writeSvg(file, svg) {
    writeFileSync(file, optimizeSvg(svg));
}
