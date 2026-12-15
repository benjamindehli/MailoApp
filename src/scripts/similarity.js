import { getImageUrl } from "./dataHelpers.js";

// Finds logos that look alike, by comparing their colours and outline shape.
// Each logo is drawn onto a tiny canvas once, and the result is kept in memory.

const FEATURE_SIZE = 24;
const SHAPE_SIZE = 12;
const COLOR_LEVELS = 4;
const COLOR_WEIGHT = 0.7;
const SHAPE_WEIGHT = 0.3;

const imageFeaturesCache = new Map();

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

function getImageFeatures(image) {
    return imageFeaturesCache.get(getImageUrl(image)) || null;
}

export async function loadImageFeatures(images) {
    for (const image of images) {
        const url = getImageUrl(image);
        if (imageFeaturesCache.has(url)) {
            continue;
        }
        try {
            imageFeaturesCache.set(url, await computeImageFeatures(image));
        } catch {
            // Logo could not be drawn. It is then only used as a random wrong answer.
            imageFeaturesCache.set(url, null);
        }
        // Give the browser a moment between logos so the game stays responsive
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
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

// Returns the candidates that look most like the target, most similar first.
// Candidates whose features are not loaded yet are left out.
export function getMostSimilarImages(targetImage, candidates) {
    const targetFeatures = getImageFeatures(targetImage);
    if (!targetFeatures) {
        return [];
    }
    return candidates
        .map((image) => ({ image, features: getImageFeatures(image) }))
        .filter((candidate) => candidate.features)
        .map((candidate) => ({
            image: candidate.image,
            similarity: getSimilarity(targetFeatures, candidate.features)
        }))
        .sort((a, b) => b.similarity - a.similarity)
        .map((candidate) => candidate.image);
}
