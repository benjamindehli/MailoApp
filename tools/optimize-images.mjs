// Makes the logos and category icons smaller with SVGO, without changing how they look. The app downloads all
// the logos on the first visit to work offline, so every kilobyte counts. The import scripts optimize the files
// they write, so this is for files added or edited by hand:
//
//     npm run optimize-images
//
// Afterwards: run npm run precache.

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { imageTypeIconsDir, imagesDir, optimizeSvg } from "./import-helpers.mjs";

const listSvgFiles = (dir) => readdirSync(dir).filter((name) => name.endsWith(".svg")).map((name) => join(dir, name));
const files = listSvgFiles(imagesDir).concat(listSvgFiles(imageTypeIconsDir));

let sizeBefore = 0;
let sizeAfter = 0;
for (const file of files) {
    const svg = readFileSync(file, "utf8");
    const optimized = optimizeSvg(svg);
    const size = Buffer.byteLength(svg);
    const optimizedSize = Buffer.byteLength(optimized);
    sizeBefore += size;
    sizeAfter += Math.min(size, optimizedSize);
    // Only when smaller: on an optimized file, SVGO can still rename ids, which would change the file for nothing
    if (optimizedSize < size) {
        writeFileSync(file, optimized);
    }
}

const toKb = (bytes) => `${Math.round(bytes / 1024)} KB`;
console.log(`Optimized ${files.length} files: ${toKb(sizeBefore)} → ${toKb(sizeAfter)}.`);
console.log("Next: run npm run precache.");
