// Shared steps for the browser tests

import { expect } from "@playwright/test";

// Starts the app with saved progress, as if the player had played before. Only the parts given are set, the rest
// gets the defaults (see normalizeStoredData in src/scripts/storage.js).
export async function openWithProgress(page, data, hash = "#/") {
    await page.goto("./");
    await page.evaluate((stored) => localStorage.setItem("mailoapp", JSON.stringify({ version: 1, ...stored })), data);
    await page.goto(`./${hash}`);
    await page.reload();
}

// The right answer to the question shown: the name in "Gjett bilde", or the name of the picture in "Gjett navn"
async function getRightTitle(page) {
    const questionTitle = await page.locator("#game-question-title").textContent();
    if (await page.locator("#game-screen.guess-logo").count()) {
        return questionTitle;
    }
    const src = await page.locator("#game-image").getAttribute("src");
    return page.evaluate(async (imageSrc) => {
        const images = await (await fetch("src/data/images.json")).json();
        return images.find(({ type, key }) => imageSrc.endsWith(`/${type}_${key}.svg`)).title;
    }, src);
}

async function waitForQuestion(page) {
    await expect(page.locator("#game-answers button")).toHaveCount(4);
    await expect(page.locator("#game-answers .correct")).toHaveCount(0);
}

// Answers the question, right or wrong, and returns the right answer
export async function answer(page, { correct }) {
    await waitForQuestion(page);
    const rightTitle = await getRightTitle(page);
    const buttons = page.locator("#game-answers button");
    const titles = await buttons.evaluateAll((elements) => elements.map((element) => element.dataset.title));
    const index = titles.findIndex((title) => (title === rightTitle) === correct);
    await buttons.nth(index).click();
    return rightTitle;
}
