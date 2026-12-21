import { test, expect } from "@playwright/test";
import { openWithProgress } from "./helpers.js";

const caught = "2026-12-01T10:00:00.000Z";

test.beforeEach(async ({ page }) => {
    await openWithProgress(page, {
        collection: {
            fylke_agder: { "guess-name": caught },
            fylke_vestland: { "guess-name": caught, "guess-logo": caught }
        }
    }, "#/samling/fylke");
});

test("Samling shows the caught logos, and the filters show some of them", async ({ page }) => {
    const grid = page.locator("#collection-grid");
    await expect(grid.locator(".collected")).toHaveCount(2);
    await expect(grid.locator(".mastered")).toHaveCount(1);

    await page.locator("#collection-filters button", { hasText: "Mestret" }).click();
    await expect(grid.locator(".collection-item")).toHaveCount(1);
    await expect(grid.locator(".collection-item")).toContainText("Vestland");
});

test("a caught logo opens in a larger view, where the next one is a tap away", async ({ page }) => {
    await page.locator("#collection-grid .collected", { hasText: "Agder" }).click();
    const detail = page.locator("#collection-detail");
    await expect(detail).toBeVisible();
    await expect(detail).toContainText("Agder");

    await page.locator("#collection-detail-next").click();
    await expect(detail).toContainText("Vestland");
    await page.locator("#collection-detail-close-button").click();
    await expect(detail).toBeHidden();
});
