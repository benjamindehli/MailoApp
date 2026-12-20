// Imports the country flags for the "Flagg" category from a copy of
// https://github.com/hampusborgos/country-flags (public domain, taken from Wikimedia Commons).
//
//     git clone --depth 1 https://github.com/hampusborgos/country-flags.git /some/folder/country-flags
//     node tools/import-flags.mjs /some/folder/country-flags
//
// Copies the flags to src/data/images/flagg_<code>.svg, replaces the "flagg" entries in images.json,
// and uses the Norwegian flag as the category icon. Norwegian names come from the Unicode CLDR data in Node.
// Afterwards: make a new similarImages.json with tools/similar-images.html, then run npm run precache.

import { readFileSync, writeFileSync, copyFileSync, readdirSync, unlinkSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const TYPE = "flagg";

// These use exactly the same flag as the country in the comment, so in the game the same picture would
// have two right names. The country is kept, and these are left out.
const SAME_FLAG_AS_ANOTHER = [
    "bl", "gf", "gp", "mf", "mq", "nc", "pm", "re", "yt", // Frankrike
    "bv", "sj", // Norge
    "gb-nir", "sh", // Storbritannia
    "hm", // Australia
    "bq", // Nederland
    "um" // USA
];

// Names that are missing from CLDR, or that are clearer or shorter in another form
const NAMES = {
    "gb-eng": "England",
    "gb-sct": "Skottland",
    "gb-wls": "Wales",
    mm: "Myanmar",
    cd: "Den demokratiske republikken Kongo",
    ps: "Palestina",
    fm: "Mikronesia",
    hk: "Hongkong",
    mo: "Macao"
};

const rootDir = fileURLToPath(new URL("..", import.meta.url));
const imagesDir = join(rootDir, "src/data/images");
const imagesFile = join(rootDir, "src/data/images.json");

const sourceDir = process.argv[2];
if (!sourceDir || !existsSync(join(sourceDir, "countries.json"))) {
    console.error("Usage: node tools/import-flags.mjs <path to a clone of hampusborgos/country-flags>");
    process.exit(1);
}

const regionNames = new Intl.DisplayNames(["nb"], { type: "region", fallback: "none" });
function getName(code) {
    if (NAMES[code]) {
        return NAMES[code];
    }
    const name = regionNames.of(code.toUpperCase());
    if (!name) {
        throw new Error(`No Norwegian name for ${code}. Add it to NAMES in tools/import-flags.mjs.`);
    }
    return name;
}

const codes = Object.keys(JSON.parse(readFileSync(join(sourceDir, "countries.json"), "utf8")))
    .map((code) => code.toLowerCase())
    .filter((code) => !SAME_FLAG_AS_ANOTHER.includes(code));
const flags = codes
    .map((code) => ({ key: code, title: getName(code), type: TYPE }))
    .sort((a, b) => a.title.localeCompare(b.title, "nb"));

// Replace the flags from an earlier import. The old ones that are left over are removed after the copying, so a
// run that stops halfway leaves the flags images.json still lists.
flags.forEach(({ key }) => copyFileSync(join(sourceDir, "svg", `${key}.svg`), join(imagesDir, `${TYPE}_${key}.svg`)));
copyFileSync(join(sourceDir, "svg", "no.svg"), join(rootDir, `src/data/imageTypes/type_${TYPE}.svg`));
const keys = new Set(flags.map(({ key }) => key));
readdirSync(imagesDir)
    .filter((fileName) => fileName.startsWith(`${TYPE}_`) && !keys.has(fileName.slice(TYPE.length + 1, -4)))
    .forEach((fileName) => unlinkSync(join(imagesDir, fileName)));

const images = JSON.parse(readFileSync(imagesFile, "utf8")).filter((image) => image.type !== TYPE).concat(flags);
writeFileSync(imagesFile, `[\n${images.map((image) => `    ${JSON.stringify(image)}`).join(",\n")}\n]\n`);

console.log(`Imported ${flags.length} flags, left out ${SAME_FLAG_AS_ANOTHER.length} with the same flag as another.`);
console.log("Next: make a new similarImages.json with tools/similar-images.html, then run npm run precache.");
