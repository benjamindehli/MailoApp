// Imports the country flags for the "Flagg" category from a copy of
// https://github.com/hampusborgos/country-flags (public domain, taken from Wikimedia Commons).
//
//     git clone --depth 1 https://github.com/hampusborgos/country-flags.git /some/folder/country-flags
//     node tools/import-flags.mjs /some/folder/country-flags
//
// Copies the flags, made smaller with SVGO, to src/data/images/flagg_<code>.svg, replaces the "flagg" entries in
// images.json, and uses the Norwegian flag as the category icon. Norwegian names come from the Unicode CLDR data
// in Node. Afterwards: make a new similarImages.json with tools/similar-images.html, then run npm run precache.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
    getImagePath, getImageTypeIconPath, getRegionName, readJson, removeStaleImages, replaceImagesOfType, sortByTitle,
    writeSvg
} from "./import-helpers.mjs";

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

const sourceDir = process.argv[2];
if (!sourceDir || !existsSync(join(sourceDir, "countries.json"))) {
    console.error("Usage: node tools/import-flags.mjs <path to a clone of hampusborgos/country-flags>");
    process.exit(1);
}

function getName(code) {
    const name = NAMES[code] ?? getRegionName(code);
    if (!name) {
        throw new Error(`No Norwegian name for ${code}. Add it to NAMES in tools/import-flags.mjs.`);
    }
    return name;
}

const codes = Object.keys(readJson(join(sourceDir, "countries.json")))
    .map((code) => code.toLowerCase())
    .filter((code) => !SAME_FLAG_AS_ANOTHER.includes(code));
const flags = sortByTitle(codes.map((code) => ({ key: code, title: getName(code), type: TYPE })));

// Replace the flags from an earlier import. The old ones that are left over are removed after the copying, so a
// run that stops halfway leaves the flags images.json still lists.
const readFlag = (code) => readFileSync(join(sourceDir, "svg", `${code}.svg`), "utf8");
flags.forEach(({ key }) => writeSvg(getImagePath(TYPE, key), readFlag(key)));
writeSvg(getImageTypeIconPath(TYPE), readFlag("no"));
removeStaleImages(TYPE, flags.map(({ key }) => key));
replaceImagesOfType(TYPE, flags);

console.log(`Imported ${flags.length} flags, left out ${SAME_FLAG_AS_ANOTHER.length} with the same flag as another.`);
console.log("Next: add the category to imageTypes.json if it is not there, make a new similarImages.json with");
console.log("tools/similar-images.html, then run npm run precache.");
