import { test, describe, before } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { loadTestData, rootDir, createTestImages } from "./helpers.js";
import {
    images,
    imageTypes,
    sortByTitle,
    shuffle,
    getImageUrl,
    getImageTypeUrl,
    filterByType,
    similarImages
} from "../src/scripts/dataHelpers.js";
import { getMostSimilarImages } from "../src/scripts/similarity.js";
import { GAME_SIMILAR_POOL_SIZE } from "../src/scripts/gameLogic.js";

describe("helpers", () => {
    test("sortByTitle sorts in Norwegian order and leaves the original array as it was", () => {
        const titles = ["Åsnes", "Zeta", "Ørland", "Bø", "Ærø", "Alta"];
        const original = titles.map((title) => ({ title }));
        const sorted = sortByTitle(original);
        assert.deepEqual(
            sorted.map((item) => item.title),
            ["Alta", "Bø", "Zeta", "Ærø", "Ørland", "Åsnes"]
        );
        assert.deepEqual(
            original.map((item) => item.title),
            titles
        );
    });

    test("shuffle returns all the items in a new array", () => {
        const items = createTestImages(20);
        const shuffled = shuffle(items);
        assert.notEqual(shuffled, items);
        assert.deepEqual(new Set(shuffled), new Set(items));
        assert.equal(shuffled.length, items.length);
    });

    test("shuffle puts every item in every position about equally often", () => {
        const counts = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
        const runs = 20000;
        for (let i = 0; i < runs; i++) {
            shuffle([0, 1, 2, 3]).forEach((item, position) => counts[item][position]++);
        }
        for (const row of counts) {
            for (const count of row) {
                // Expected 5000 each. A biased shuffle (like sort with Math.random) is far outside this.
                assert.ok(Math.abs(count - runs / 4) < 400, `count ${count} is too far from ${runs / 4}`);
            }
        }
    });

    test("image files are svg unless another file extension is given", () => {
        assert.equal(getImageUrl({ type: "fylke", key: "agder" }), "src/data/images/fylke_agder.svg");
        assert.equal(
            getImageUrl({ type: "politisk-parti", key: "x", fileExtension: "png" }),
            "src/data/images/politisk-parti_x.png"
        );
    });
});

describe("logo data", () => {
    before(async () => {
        await loadTestData();
    });

    test("every logo has a key, a title and a known category", () => {
        const types = new Set(imageTypes.map((imageType) => imageType.type));
        for (const image of images) {
            assert.ok(image.key && image.title, JSON.stringify(image));
            assert.ok(types.has(image.type), `${image.key} has unknown type ${image.type}`);
        }
    });

    test("every logo and category icon has an image file", () => {
        const urls = images.map(getImageUrl).concat(imageTypes.map(getImageTypeUrl));
        const missing = urls.filter((url) => !existsSync(new URL(url, rootDir)));
        assert.deepEqual(missing, []);
    });

    test("keys are unique, since the collection is saved by category and key", () => {
        const ids = images.map((image) => `${image.type}_${image.key}`);
        assert.equal(new Set(ids).size, ids.length);
    });

    test("titles are unique within a category, since answers in the game are told apart by title", () => {
        for (const { type } of imageTypes) {
            const titles = filterByType(images, type).map((image) => image.title);
            assert.equal(new Set(titles).size, titles.length, type);
        }
    });

    test("every category has a name for its pictures, for the buttons and the collection", () => {
        for (const imageType of imageTypes) {
            assert.match(imageType.imageName ?? "", /^[a-zæøå]+$/, imageType.type);
        }
    });

    test("every category has enough logos for a full set of answers in the game", () => {
        for (const { type } of imageTypes) {
            assert.ok(filterByType(images, type).length >= 4, type);
        }
    });
});

describe("look-alike data (made by tools/similar-images.html)", () => {
    before(async () => {
        await loadTestData();
    });

    const rerun = "Open tools/similar-images.html to make a new src/data/similarImages.json";

    test("has look-alikes for every logo, and no logos that are gone", () => {
        for (const { type } of imageTypes) {
            const keys = filterByType(images, type).map((image) => image.key);
            assert.deepEqual(Object.keys(similarImages[type] ?? {}).sort(), [...keys].sort(), `${type}. ${rerun}`);
        }
        assert.deepEqual(Object.keys(similarImages).sort(), imageTypes.map(({ type }) => type).sort(), rerun);
    });

    test("look-alikes are other logos in the same category", () => {
        for (const { type } of imageTypes) {
            const keys = new Set(filterByType(images, type).map((image) => image.key));
            for (const [key, similarKeys] of Object.entries(similarImages[type])) {
                assert.equal(similarKeys.length, Math.min(GAME_SIMILAR_POOL_SIZE, keys.size - 1), `${type}/${key}`);
                assert.equal(new Set(similarKeys).size, similarKeys.length, `${type}/${key} has duplicates`);
                for (const similarKey of similarKeys) {
                    assert.ok(keys.has(similarKey) && similarKey !== key, `${type}/${key}: ${similarKey}. ${rerun}`);
                }
            }
        }
    });

    test("getMostSimilarImages gives the look-alikes in order, among the given candidates", () => {
        const target = images.find((image) => image.type === "fylke");
        const similarKeys = similarImages.fylke[target.key];
        const candidates = filterByType(images, "fylke").filter((image) => image !== target);
        assert.deepEqual(
            getMostSimilarImages(target, candidates).map((image) => image.key),
            similarKeys
        );
        const withoutFirst = candidates.filter((image) => image.key !== similarKeys[0]);
        assert.deepEqual(
            getMostSimilarImages(target, withoutFirst).map((image) => image.key),
            similarKeys.slice(1)
        );
    });
});
