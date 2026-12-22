// Shared parts of the scripts that draw silhouettes from map borders (import-country-shapes.mjs and
// import-fylke-shapes.mjs): an equal-area projection, which parts of an area to draw, and the SVG.

const EARTH_RADIUS_KM = 6371;
// An island is drawn when it is this close to what is drawn already: at least MIN_GAP_KM, more for big areas
const MIN_GAP_KM = 150;
const GAP_SHARE_OF_SIZE = 0.2;

const toRadians = (degrees) => (degrees * Math.PI) / 180;

export function getRingArea(points) {
    let sum = 0;
    points.forEach(([x1, y1], index) => {
        const [x2, y2] = points[(index + 1) % points.length];
        sum += x1 * y2 - x2 * y1;
    });
    return Math.abs(sum) / 2;
}

export function getBounds(points) {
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
export function createProjection([centerLongitude, centerLatitude]) {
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

// The main land, and the islands near it, starting with the largest polygon. An island is drawn when it is this
// close to what is drawn already: maxGapKm if given, otherwise at least MIN_GAP_KM, more for big areas.
export function pickPolygons(polygons, maxGapKm) {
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
        const maxGap = maxGapKm ?? Math.max(MIN_GAP_KM, GAP_SHARE_OF_SIZE * size);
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

// The silhouette as an SVG, scaled so its longest side is 100, with the north up. Returns the SVG and the area
// in km².
export function createSvg(polygons, fill) {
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
        `<path fill="${fill}" fill-rule="evenodd" d="${path}"/></svg>\n`;
    return { svg, area };
}
