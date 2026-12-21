import { test, expect } from "@playwright/test";

test("the menu has both games for every category", async ({ page }) => {
    await page.goto("./");
    const imageTypes = await page.evaluate(async () => (await fetch("src/data/imageTypes.json")).json());
    for (const { type } of imageTypes) {
        await expect(page.locator(`.image-type[data-type="${type}"] .image-type-action`)).toHaveCount(2);
    }
});

test("each screen has its own address, and back goes back", async ({ page }) => {
    await page.goto("./");
    await page.locator('.image-type-action[data-type="fylke"][data-variant="guess-name"]').click();
    await expect(page).toHaveURL(/#\/spill\/fylke\/gjett-navn$/);
    await expect(page.locator("#game-screen")).toBeVisible();

    await page.goBack();
    await expect(page.locator("#image-types-menu-screen")).toBeVisible();
    await expect(page.locator("#game-screen")).toBeHidden();

    await page.goto("./#/samling/flagg");
    await expect(page.locator("#collection-title")).toHaveText("Flagg");
});

test("an unknown address shows the menu", async ({ page }) => {
    await page.goto("./#/spill/finnes-ikke/gjett-navn");
    await expect(page.locator("#image-types-menu-screen")).toBeVisible();
});
