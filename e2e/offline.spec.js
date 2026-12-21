import { test, expect } from "@playwright/test";

test.use({ serviceWorkers: "allow" });

test("the app works without a network once it has been opened", async ({ page, context }) => {
    await page.goto("./");
    // Ready when all the files are stored, and the page is controlled when the service worker has claimed it
    await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller) {
            await new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve));
        }
    });

    await context.setOffline(true);
    await page.reload();
    await expect(page.locator("#image-types-menu-screen")).toBeVisible();
    await page.locator('.image-type-action[data-type="flagg"][data-variant="guess-name"]').click();
    const image = page.locator("#game-image");
    await expect(image).toHaveAttribute("src", /flagg_/);
    await expect.poll(() => image.evaluate((element) => element.complete && element.naturalWidth > 0)).toBe(true);
});
