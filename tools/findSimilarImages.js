// Finds logos that look alike, by comparing their colours and outline shape, and makes the list in
// src/data/similarImages.json that the game uses for look-alike answers. Used by similar-images.html,
// since it needs a browser to draw the logos.

import { getImageUrl, filterByType } from "../src/scripts/dataHelpers.js";
import { GAME_SIMILAR_POOL_SIZE } from "../src/scripts/gameLogic.js";

const FEATURE_SIZE = 24;
const SHAPE_SIZE = 12;
const COLOR_LEVELS = 4;
const COLOR_WEIGHT = 0.7;
const SHAPE_WEIGHT = 0.3;

function drawImageContained(context, imageElement, size) {
    const width = imageElement.naturalWidth || size;
    const height = imageElement.naturalHeight || size;
    const scale = Math.min(size / width, size / height);
    const drawWidth = width * scale;
    const drawHeight = height * scale;
    context.clearRect(0, 0, size, size);
    context.drawImage(imageElement, (size - drawWidth) / 2, (size - drawHeight) / 2, drawWidth, drawHeight);
    return context.getImageData(0, 0, size, size).data;
}

function computeColorHistogram(pixels) {
    const histogram = new Float32Array(COLOR_LEVELS * COLOR_LEVELS * COLOR_LEVELS);
    let total = 0;
    for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] < 128) {
            continue;
        }
        const r = Math.floor((pixels[i] * COLOR_LEVELS) / 256);
        const g = Math.floor((pixels[i + 1] * COLOR_LEVELS) / 256);
        const b = Math.floor((pixels[i + 2] * COLOR_LEVELS) / 256);
        histogram[(r * COLOR_LEVELS + g) * COLOR_LEVELS + b]++;
        total++;
    }
    if (total > 0) {
        for (let i = 0; i < histogram.length; i++) {
            histogram[i] /= total;
        }
    }
    return histogram;
}

function computeShapeMask(pixels) {
    const mask = new Float32Array(SHAPE_SIZE * SHAPE_SIZE);
    for (let i = 0; i < mask.length; i++) {
        mask[i] = pixels[i * 4 + 3] / 255;
    }
    return mask;
}

async function computeImageFeatures(image) {
    const imageElement = new Image();
    imageElement.src = getImageUrl(image);
    await imageElement.decode();

    const canvas = document.createElement("canvas");
    canvas.width = FEATURE_SIZE;
    canvas.height = FEATURE_SIZE;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const colorPixels = drawImageContained(context, imageElement, FEATURE_SIZE);
    const colorHistogram = computeColorHistogram(colorPixels);

    canvas.width = SHAPE_SIZE;
    canvas.height = SHAPE_SIZE;
    const shapePixels = drawImageContained(context, imageElement, SHAPE_SIZE);
    const shapeMask = computeShapeMask(shapePixels);

    return { colorHistogram, shapeMask };
}

function getSimilarity(featuresA, featuresB) {
    let colorSimilarity = 0;
    for (let i = 0; i < featuresA.colorHistogram.length; i++) {
        colorSimilarity += Math.min(featuresA.colorHistogram[i], featuresB.colorHistogram[i]);
    }
    let shapeDifference = 0;
    for (let i = 0; i < featuresA.shapeMask.length; i++) {
        shapeDifference += Math.abs(featuresA.shapeMask[i] - featuresB.shapeMask[i]);
    }
    const shapeSimilarity = 1 - shapeDifference / featuresA.shapeMask.length;
    return COLOR_WEIGHT * colorSimilarity + SHAPE_WEIGHT * shapeSimilarity;
}

// Returns { [type]: { [key]: [keys of the most similar logos in the same category, most similar first] } }
// onProgress(done, total) is called after each logo is drawn.
export async function findSimilarImages(images, imageTypes, onProgress = () => {}) {
    const featuresByImage = new Map();
    for (const image of images) {
        try {
            featuresByImage.set(image, await computeImageFeatures(image));
        } catch {
            // Logo could not be drawn. It then gets no look-alikes, and is only used as a random wrong answer.
            featuresByImage.set(image, null);
        }
        onProgress(featuresByImage.size, images.length);
    }

    const result = {};
    for (const { type } of imageTypes) {
        result[type] = {};
        const imagesOfType = filterByType(images, type).filter((image) => featuresByImage.get(image));
        for (const image of imagesOfType) {
            const features = featuresByImage.get(image);
            result[type][image.key] = imagesOfType
                .filter((other) => other !== image)
                .map((other) => ({ key: other.key, similarity: getSimilarity(features, featuresByImage.get(other)) }))
                .sort((a, b) => b.similarity - a.similarity)
                .slice(0, GAME_SIMILAR_POOL_SIZE)
                .map((other) => other.key);
        }
    }
    return result;
}

// One line per logo, so changes are easy to read in a diff
export function formatSimilarImages(similarImages) {
    const types = Object.entries(similarImages).map(([type, byKey]) => {
        const lines = Object.entries(byKey).map(
            ([key, keys]) => `        ${JSON.stringify(key)}: ${JSON.stringify(keys)}`
        );
        return `    ${JSON.stringify(type)}: {\n${lines.join(",\n")}\n    }`;
    });
    return `{\n${types.join(",\n")}\n}\n`;
}
