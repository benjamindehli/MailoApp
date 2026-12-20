import { test, describe, before } from "node:test";
import assert from "node:assert/strict";
import { loadTestData } from "./helpers.js";
import { imageTypes } from "../src/scripts/dataHelpers.js";
import { parseRoute, getRouteHash } from "../src/scripts/router.js";

describe("routes", () => {
    before(async () => {
        await loadTestData();
    });

    test("an empty address is the menu", () => {
        for (const hash of ["", "#", "#/"]) {
            assert.deepEqual(parseRoute(hash), { screen: "menu" });
        }
        assert.equal(getRouteHash({ screen: "menu" }), "#/");
    });

    test("every screen, category and game variant has an address that leads back to it", () => {
        const routes = [{ screen: "profile" }];
        routes.push(...imageTypes.flatMap(({ type }) => [
            { screen: "collection", type },
            { screen: "game", type, variant: "guess-name" },
            { screen: "game", type, variant: "guess-logo" }
        ]));
        for (const route of routes) {
            assert.deepEqual(parseRoute(getRouteHash(route)), route);
        }
    });

    test("uses Norwegian words in the address", () => {
        assert.equal(
            getRouteHash({ screen: "game", type: "fylke", variant: "guess-logo" }),
            "#/spill/fylke/gjett-bilde"
        );
        assert.equal(getRouteHash({ screen: "collection", type: "kommune" }), "#/samling/kommune");
        assert.equal(getRouteHash({ screen: "profile" }), "#/profil");
    });

    test("a game without a variant is Gjett navn", () => {
        assert.deepEqual(parseRoute("#/spill/fylke"), { screen: "game", type: "fylke", variant: "guess-name" });
    });

    test("allows a slash at the end", () => {
        assert.deepEqual(parseRoute("#/samling/fylke/"), { screen: "collection", type: "fylke" });
    });

    test("unknown addresses are not routes", () => {
        const invalid = [
            // Øve was removed, so old links to it lead to the menu
            "#/ove/fylke",
            "#/samling",
            "#/profil/fylke",
            "#/samling/finnes-ikke",
            "#/samling/fylke/gjett-bilde",
            "#/spill/fylke/gjett-noe",
            "#/spill/fylke/gjett-bilde/ekstra",
            "#/collection/fylke"
        ];
        for (const hash of invalid) {
            assert.equal(parseRoute(hash), null, hash);
        }
    });
});
