// Makes the fylke silhouettes for the "Fylkesomriss" category from Kartverket's borders of the fylker (2024),
// as GeoJSON from https://github.com/robhop/fylker-og-kommuner (CC BY 4.0, credited in Innstillinger):
//
//     curl -o /some/folder/Fylker-M.geojson \
//         https://raw.githubusercontent.com/robhop/fylker-og-kommuner/main/Fylker-M.geojson
//     node tools/import-fylke-shapes.mjs /some/folder/Fylker-M.geojson
//
// Each fylke is drawn on its own, in an equal-area projection centred on it, the same way as the countries in
// "Land" (see shape-helpers.mjs). All its islands are drawn, except the tiniest, which would only be specks.
//
// Writes src/data/images/fylkesomriss_<key>.svg, replaces the "fylkesomriss" entries in images.json, and uses
// Vestland as the category icon. The keys and names are the ones the coats of arms in "Fylkesvåpen" have, so a fylke
// is called the same in both. Afterwards: make a new similarImages.json with tools/similar-images.html, then run
// npm run precache.

import { existsSync } from "node:fs";
import {
    getImagePath, getImageTypeIconPath, readImages, readJson, removeStaleImages, replaceImagesOfType, sortByTitle,
    writeSvg
} from "./import-helpers.mjs";
import { createProjection, createSvg, getBounds, getRingArea } from "./shape-helpers.mjs";

const TYPE = "fylkesomriss";
const FILL = "#e8eaed";
// Islands smaller than this share of the fylke's area are left out
const MIN_ISLAND_SHARE = 0.0005;

const sourceFile = process.argv[2];
if (!sourceFile || !existsSync(sourceFile)) {
    console.error("Usage: node tools/import-fylke-shapes.mjs <path to Fylker-M.geojson>");
    process.exit(1);
}

const existingImages = readImages();
const coatsOfArms = existingImages.filter(({ type }) => type === "fylke");

// "Trøndelag - Trööndelage" is "Trøndelag" in Fylkesvåpen: the Norwegian name is the part before the Sami and Kven
function findCoatOfArms(fylkesnavn) {
    const name = fylkesnavn.split(" - ")[0];
    const coatOfArms = coatsOfArms.find(({ title }) => title === name);
    if (!coatOfArms) {
        throw new Error(`${fylkesnavn} is not in Fylkesvåpen`);
    }
    return coatOfArms;
}

// The polygons without the tiniest islands, measured in an equal-area projection centred on the fylke
function withoutTinyIslands(polygons) {
    const [west, south, east, north] = getBounds(polygons.flatMap((polygon) => polygon[0]));
    const project = createProjection([(west + east) / 2, (south + north) / 2]);
    const areas = polygons.map((polygon) => getRingArea(polygon[0].map(project)));
    const total = areas.reduce((sum, area) => sum + area, 0);
    return polygons.filter((polygon, index) => areas[index] >= MIN_ISLAND_SHARE * total);
}

const fylker = readJson(sourceFile).features.map(({ properties, geometry }) => {
    const { key, title } = findCoatOfArms(properties.fylkesnavn);
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
    const { svg } = createSvg(withoutTinyIslands(polygons), FILL);
    return { key, title, type: TYPE, svg };
});
sortByTitle(fylker);
if (fylker.length !== coatsOfArms.length) {
    throw new Error(`${fylker.length} fylker in the file, but ${coatsOfArms.length} in Fylkesvåpen`);
}

// Replace the silhouettes from an earlier import. The old ones that are left over are removed after the writing,
// so a run that stops halfway leaves the silhouettes images.json still lists.
fylker.forEach(({ key, svg }) => writeSvg(getImagePath(TYPE, key), svg));
removeStaleImages(TYPE, fylker.map(({ key }) => key));
const vestland = fylker.find(({ key }) => key === "vestland");
writeSvg(getImageTypeIconPath(TYPE), vestland.svg.replace(FILL, "#81c995"));

replaceImagesOfType(TYPE, fylker.map(({ key, title, type }) => ({ key, title, type })), existingImages);

console.log(`Made ${fylker.length} silhouettes.`);
console.log("Next: add the category to imageTypes.json if it is not there, make a new similarImages.json with");
console.log("tools/similar-images.html, then run npm run precache.");
