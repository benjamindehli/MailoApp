import { test, expect } from "@playwright/test";
import { answer } from "./helpers.js";

test("a right answer gives a point and a logo for the collection", async ({ page }) => {
    await page.goto("./#/spill/fylke/gjett-navn");
    const title = await answer(page, { correct: true });

    await expect(page.locator(`#game-answers button[data-title="${title}"]`)).toHaveClass(/correct/);
    await expect(page.locator("#game-score")).toHaveText("1");
    await expect(page.locator("#game-caught")).toHaveText("1");
    await expect(page.locator("#game-announcement")).toHaveText(/^Riktig! \+\d+ XP\. Ny i samlingen!/);
});

test("three wrong answers end the game, and it can be played again", async ({ page }) => {
    await page.goto("./#/spill/fylke/gjett-navn");
    const title = await answer(page, { correct: false });
    await expect(page.locator("#game-announcement")).toHaveText(`Feil. Riktig svar: ${title}. 2 liv igjen.`);
    await expect(page.locator("#game-lives")).toHaveAttribute("aria-label", "2 liv");
    await answer(page, { correct: false });
    await answer(page, { correct: false });

    const gameOver = page.locator("#game-over");
    await expect(gameOver).toBeVisible();
    await expect(page.locator("#game-over-score")).toHaveText("0");

    await page.locator("#game-over-play-again-button").click();
    await expect(gameOver).toBeHidden();
    await expect(page.locator("#game-lives")).toHaveAttribute("aria-label", "3 liv");

    await answer(page, { correct: false });
    await answer(page, { correct: false });
    await answer(page, { correct: false });
    await page.locator("#game-over-menu-button").click();
    await expect(page.locator("#image-types-menu-screen")).toBeVisible();
});

test("in Gjett bilde the pictures are named by their place, not by the answer", async ({ page }) => {
    await page.goto("./#/spill/flagg/gjett-bilde");
    const buttons = page.locator("#game-answers button");
    await expect(buttons).toHaveCount(4);
    for (let index = 0; index < 4; index++) {
        await expect(buttons.nth(index)).toHaveAccessibleName(`Alternativ ${index + 1}`);
    }
    await answer(page, { correct: true });
    await expect(page.locator("#game-score")).toHaveText("1");
});

test("the game can be played with the keyboard", async ({ page, isMobile }) => {
    test.skip(isMobile, "Phones have no keyboard");
    await page.goto("./#/spill/fylke/gjett-navn");
    // The first answer has focus from the start, and again after each question
    await expect(page.locator("#game-answers button").first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#game-announcement")).not.toBeEmpty();
    await expect(page.locator("#game-answers .correct")).toHaveCount(0, { timeout: 5000 });
    await expect(page.locator("#game-answers button").first()).toBeFocused();
});

test("progress is kept after the app is closed", async ({ page }) => {
    await page.goto("./#/spill/fylke/gjett-navn");
    const title = await answer(page, { correct: true });

    await page.goto("./#/samling/fylke");
    await page.reload();
    const card = page.locator("#collection-grid .collection-item.collected");
    await expect(card).toHaveCount(1);
    await expect(card).toContainText(title);
});
