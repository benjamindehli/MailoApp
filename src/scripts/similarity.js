// Look-alike logos for the game. Which logos look alike is worked out ahead of time by
// tools/similar-images.html and stored in src/data/similarImages.json.

import { similarImages } from "./dataHelpers.js";

// Returns the candidates that look most like the target, most similar first.
// Candidates that are not among the target's look-alikes are left out.
export function getMostSimilarImages(targetImage, candidates) {
    const similarKeys = similarImages[targetImage.type]?.[targetImage.key] ?? [];
    const candidatesByKey = new Map(candidates.map((candidate) => [candidate.key, candidate]));
    return similarKeys.map((key) => candidatesByKey.get(key)).filter(Boolean);
}
