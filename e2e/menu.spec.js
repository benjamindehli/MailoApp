import { test, expect } from "@playwright/test";
import { openWithProgress } from "./helpers.js";

test("the menu has both games for every category", async ({ page }) => {
    await page.goto("./");
    const imageTypes = await page.evaluate(async () => (await fetch("src/data/imageTypes.json")).json());
    for (const { type } of imageTypes) {
        await expect(page.locator(`.image-type[data-type="${type}"] .image-type-action`)).toHaveCount(2);
    }
});

test("the next goal is the closest achievement, and opens it in Profil", async ({ page }) => {
    await page.goto("./");
    const nextGoal = page.locator("#next-achievement");
    await expect(nextGoal).toHaveAccessibleName("Neste mål: Første fangst. Samle din første logo. 0 av 1.");

    // 9 of 10 in a row is closer than anything else
    await openWithProgress(page, { scores: { fylke: { "guess-name": { highScore: 9, longestStreak: 9 } } } });
    await expect(page.locator("#next-achievement-title")).toHaveText("På rulle");
    await expect(page.locator("#next-achievement-progress")).toHaveText("9 / 10");

    await nextGoal.click();
    await expect(page.locator("#profile-screen")).toBeVisible();
    await expect(page.locator("#profile-tab-achievements")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator('.profile-achievement[data-id="streak-10"]')).toBeInViewport();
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
