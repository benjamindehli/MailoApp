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

import { readFileSync, writeFileSync, readdirSync, unlinkSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const TYPE = "land";
const EARTH_RADIUS_KM = 6371;
// Countries smaller than this (Malta, Singapore, many islands) are left out
const MIN_AREA_KM2 = 2500;
const TYPES = ["Sovereign country", "Country", "Sovereignty", "Disputed"];
// An island is drawn when it is this close to what is drawn already: at least MIN_GAP_KM, more for big countries
const MIN_GAP_KM = 150;
const GAP_SHARE_OF_SIZE = 0.2;
// Countries where the rule above gives the wrong shape: the largest gap allowed, in km
const MAX_GAP_KM = {
    MY: 900, // Malaysia: the part on Borneo too
    NO: 100, // Norway: the mainland, not Svalbard and Jan Mayen, which make it small
    US: 300 // USA: the 48 states, not Alaska and Hawaii, as on most maps
};
const FILL = "#e8eaed";

const rootDir = fileURLToPath(new URL("..", import.meta.url));
const imagesDir = join(rootDir, "src/data/images");
const imagesFile = join(rootDir, "src/data/images.json");

const sourceFile = process.argv[2];
if (!sourceFile || !existsSync(sourceFile)) {
    console.error("Usage: node tools/import-country-shapes.mjs <path to ne_50m_admin_0_countries.geojson>");
    process.exit(1);
}

const toRadians = (degrees) => (degrees * Math.PI) / 180;
const existingImages = JSON.parse(readFileSync(imagesFile, "utf8"));
const flagNames = new Map(existingImages.filter(({ type }) => type === "flagg").map(({ key, title }) => [key, title]));
const regionNames = new Intl.DisplayNames(["nb"], { type: "region", fallback: "none" });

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

function getRingArea(points) {
    let sum = 0;
    points.forEach(([x1, y1], index) => {
        const [x2, y2] = points[(index + 1) % points.length];
        sum += x1 * y2 - x2 * y1;
    });
    return Math.abs(sum) / 2;
}

function getBounds(points) {
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

const joinBounds = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];

function getGap(a, b) {
    const dx = Math.max(0, Math.max(a[0], b[0]) - Math.min(a[2], b[2]));
    const dy = Math.max(0, Math.max(a[1], b[1]) - Math.min(a[3], b[3]));
    return Math.hypot(dx, dy);
}

// Lambert azimuthal equal-area projection centred on the point, in km
function createProjection([centerLongitude, centerLatitude]) {
    const lambda0 = toRadians(centerLongitude);
    const phi1 = toRadians(centerLatitude);
    return ([longitude, latitude]) => {
        const lambda = toRadians(longitude) - lambda0;
        const phi = toRadians(latitude);
        const k = Math.sqrt(
            2 / (1 + Math.sin(phi1) * Math.sin(phi) + Math.cos(phi1) * Math.cos(phi) * Math.cos(lambda))
        );
        return [
            EARTH_RADIUS_KM * k * Math.cos(phi) * Math.sin(lambda),
            EARTH_RADIUS_KM * k * (Math.cos(phi1) * Math.sin(phi) - Math.sin(phi1) * Math.cos(phi) * Math.cos(lambda))
        ];
    };
}

// The main land, and the islands near it, starting with the largest polygon
function pickPolygons(polygons, code) {
    // A rough projection first, to measure the polygons
    const roughCenter = getBounds(polygons.flatMap((polygon) => polygon[0]));
    const project = createProjection([(roughCenter[0] + roughCenter[2]) / 2, (roughCenter[1] + roughCenter[3]) / 2]);
    const parts = polygons.map((polygon) => {
        const outline = polygon[0].map(project);
        return { polygon, area: getRingArea(outline), bounds: getBounds(outline) };
    });
    parts.sort((a, b) => b.area - a.area);
    const picked = [parts[0]];
    let bounds = parts[0].bounds;
    let added = true;
    while (added) {
        added = false;
        const size = Math.hypot(bounds[2] - bounds[0], bounds[3] - bounds[1]);
        const maxGap = MAX_GAP_KM[code] ?? Math.max(MIN_GAP_KM, GAP_SHARE_OF_SIZE * size);
        parts
            .filter((part) => !picked.includes(part) && getGap(bounds, part.bounds) <= maxGap)
            .forEach((part) => {
                picked.push(part);
                bounds = joinBounds(bounds, part.bounds);
                added = true;
            });
    }
    return picked.map(({ polygon }) => polygon);
}

// The silhouette as an SVG, scaled so its longest side is 100, with the north up
function createSvg(polygons) {
    const allPoints = polygons.flatMap((polygon) => polygon[0]);
    const [west, south, east, north] = getBounds(allPoints);
    const project = createProjection([(west + east) / 2, (south + north) / 2]);
    const projected = polygons.map((polygon) => polygon.map((ring) => ring.map(project)));
    const [minX, minY, maxX, maxY] = getBounds(projected.flatMap((polygon) => polygon[0]));
    const scale = 100 / Math.max(maxX - minX, maxY - minY);
    const width = (maxX - minX) * scale;
    const height = (maxY - minY) * scale;
    const round = (value) => Math.round(value * 10) / 10;
    const path = projected
        .flatMap((polygon) => polygon)
        .map((ring) => {
            const points = ring
                .map(([x, y]) => [round((x - minX) * scale), round((maxY - y) * scale)])
                .filter(([x, y], index, all) => index === 0 || x !== all[index - 1][0] || y !== all[index - 1][1]);
            return points.length < 3 ? "" : `M${points.map(([x, y]) => `${x} ${y}`).join("L")}Z`;
        })
        .join("");
    const getPolygonArea = ([outline, ...holes]) =>
        getRingArea(outline) - holes.reduce((sum, ring) => sum + getRingArea(ring), 0);
    const area = projected.reduce((sum, polygon) => sum + getPolygonArea(polygon), 0);
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${round(width)} ${round(height)}">` +
        `<path fill="${FILL}" fill-rule="evenodd" d="${path}"/></svg>\n`;
    return { svg, area };
}

function getName(code) {
    const name = flagNames.get(code) ?? regionNames.of(code.toUpperCase());
    if (!name) {
        throw new Error(`No Norwegian name for ${code}`);
    }
    return name;
}

const features = JSON.parse(readFileSync(sourceFile, "utf8")).features;
const countries = [];
const leftOut = [];
features
    .filter(({ properties }) => TYPES.includes(properties.TYPE) && /^[A-Z]{2}$/.test(properties.ISO_A2_EH))
    .forEach(({ properties, geometry }) => {
        const code = properties.ISO_A2_EH;
        const { svg, area } = createSvg(pickPolygons(getPolygons(geometry), code));
        if (area < MIN_AREA_KM2) {
            leftOut.push(properties.NAME);
            return;
        }
        countries.push({ key: code.toLowerCase(), title: getName(code.toLowerCase()), type: TYPE, svg });
    });
countries.sort((a, b) => a.title.localeCompare(b.title, "nb"));

// Replace the silhouettes from an earlier import. The old ones that are left over are removed after the writing,
// so a run that stops halfway leaves the silhouettes images.json still lists.
countries.forEach(({ key, svg }) => writeFileSync(join(imagesDir, `${TYPE}_${key}.svg`), svg));
const keys = new Set(countries.map(({ key }) => key));
readdirSync(imagesDir)
    .filter((fileName) => fileName.startsWith(`${TYPE}_`) && !keys.has(fileName.slice(TYPE.length + 1, -4)))
    .forEach((fileName) => unlinkSync(join(imagesDir, fileName)));
const norway = countries.find(({ key }) => key === "no");
writeFileSync(join(rootDir, `src/data/imageTypes/type_${TYPE}.svg`), norway.svg.replace(FILL, "#81c995"));

const entries = countries.map(({ key, title, type }) => ({ key, title, type }));
const images = existingImages.filter((image) => image.type !== TYPE).concat(entries);
writeFileSync(imagesFile, `[\n${images.map((image) => `    ${JSON.stringify(image)}`).join(",\n")}\n]\n`);

console.log(`Made ${countries.length} silhouettes. Left out as too small: ${leftOut.length}.`);
console.log("Next: add the category to imageTypes.json if it is not there, make a new similarImages.json with");
console.log("tools/similar-images.html, then run npm run precache.");
