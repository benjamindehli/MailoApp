// Makes the country silhouettes for the "Land" category from Natural Earth's country borders (public domain):
//
//     curl -o /some/folder/countries.geojson https://raw.githubusercontent.com/nvkelso/\
//     natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson
//     node tools/import-country-shapes.mjs /some/folder/countries.geojson
//
// Each country is drawn on its own, in an equal-area projection centred on it, so the shapes look natural also
// far north. Only the main land and the islands near it are drawn: far-away parts such as Hawaii or French
// Guiana would make the country a speck. Very small countries are left out, since their silhouettes are dots.
//
// Writes src/data/images/land_<code>.svg, replaces the "land" entries in images.json, and uses Norway as the
// category icon. The names are the ones the flags have, so a country is called the same in both categories,
// with names from the Unicode CLDR data in Node for the rest. Afterwards: make a new similarImages.json with
// tools/similar-images.html, then run npm run precache.

import { existsSync } from "node:fs";
import {
    getImagePath, getImageTypeIconPath, getRegionName, readImages, readJson, removeStaleImages, replaceImagesOfType,
    sortByTitle, writeSvg
} from "./import-helpers.mjs";
import { pickPolygons, createSvg } from "./shape-helpers.mjs";

const TYPE = "land";
// Countries smaller than this (Malta, Singapore, many islands) are left out
const MIN_AREA_KM2 = 2500;
const TYPES = ["Sovereign country", "Country", "Sovereignty", "Disputed"];
// Countries where the usual rule for islands (see pickPolygons) gives the wrong shape: the largest gap allowed, in km
const MAX_GAP_KM = {
    MY: 900, // Malaysia: the part on Borneo too
    NO: 100, // Norway: the mainland, not Svalbard and Jan Mayen, which make it small
    US: 300 // USA: the 48 states, not Alaska and Hawaii, as on most maps
};
const FILL = "#e8eaed";

const sourceFile = process.argv[2];
if (!sourceFile || !existsSync(sourceFile)) {
    console.error("Usage: node tools/import-country-shapes.mjs <path to ne_50m_admin_0_countries.geojson>");
    process.exit(1);
}

const existingImages = readImages();
const flagNames = new Map(existingImages.filter(({ type }) => type === "flagg").map(({ key, title }) => [key, title]));

// The polygons of a country, each a list of rings (the outline, then any holes) of [longitude, latitude]. A
// country across the date line (Russia, Fiji) gets longitudes over 180 instead of negative ones.
function getPolygons(geometry) {
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    const longitudes = polygons.flatMap((polygon) => polygon[0].map(([longitude]) => longitude));
    if (Math.max(...longitudes) > 170 && Math.min(...longitudes) < -170) {
        const shift = ([longitude, latitude]) => [longitude < 0 ? longitude + 360 : longitude, latitude];
        return polygons.map((polygon) => polygon.map((ring) => ring.map(shift)));
    }
    return polygons;
}

function getName(code) {
    const name = flagNames.get(code) ?? getRegionName(code);
    if (!name) {
        throw new Error(`No Norwegian name for ${code}`);
    }
    return name;
}

const features = readJson(sourceFile).features;
const countries = [];
const leftOut = [];
features
    .filter(({ properties }) => TYPES.includes(properties.TYPE) && /^[A-Z]{2}$/.test(properties.ISO_A2_EH))
    .forEach(({ properties, geometry }) => {
        const code = properties.ISO_A2_EH;
        const { svg, area } = createSvg(pickPolygons(getPolygons(geometry), MAX_GAP_KM[code]), FILL);
        if (area < MIN_AREA_KM2) {
            leftOut.push(properties.NAME);
            return;
        }
        countries.push({ key: code.toLowerCase(), title: getName(code.toLowerCase()), type: TYPE, svg });
    });
sortByTitle(countries);

// Replace the silhouettes from an earlier import. The old ones that are left over are removed after the writing,
// so a run that stops halfway leaves the silhouettes images.json still lists.
countries.forEach(({ key, svg }) => writeSvg(getImagePath(TYPE, key), svg));
removeStaleImages(TYPE, countries.map(({ key }) => key));
const norway = countries.find(({ key }) => key === "no");
writeSvg(getImageTypeIconPath(TYPE), norway.svg.replace(FILL, "#81c995"));

replaceImagesOfType(TYPE, countries.map(({ key, title, type }) => ({ key, title, type })), existingImages);

console.log(`Made ${countries.length} silhouettes. Left out as too small: ${leftOut.length}.`);
console.log("Next: add the category to imageTypes.json if it is not there, make a new similarImages.json with");
console.log("tools/similar-images.html, then run npm run precache.");
