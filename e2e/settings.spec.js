import { test, expect } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { openWithProgress } from "./helpers.js";

async function openSettings(page) {
    await page.locator(".settings-button:visible").click();
    await expect(page.locator("#settings-dialog")).toBeVisible();
}

test("a setting is kept after the app is closed", async ({ page }) => {
    await page.goto("./");
    await openSettings(page);
    const sound = page.locator('.settings-toggle[data-effect="sound"]');
    await expect(sound).toHaveAttribute("aria-pressed", "true");
    await sound.click();
    await expect(sound).toHaveAttribute("aria-pressed", "false");

    await page.reload();
    await openSettings(page);
    await expect(sound).toHaveAttribute("aria-pressed", "false");
});

test("progress saved to a backup file can be brought back", async ({ page }, testInfo) => {
    const collection = { fylke_agder: { "guess-name": "2026-12-01T10:00:00.000Z" } };
    await openWithProgress(page, { xp: 2600, collection });
    await openSettings(page);
    const downloadPromise = page.waitForEvent("download");
    await page.locator("#settings-backup-save-button").click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^mailo-app-\d{4}-\d{2}-\d{2}\.json$/);
    const backupFile = testInfo.outputPath("backup.json");
    await download.saveAs(backupFile);
    expect(JSON.parse(await readFile(backupFile, "utf8"))).toMatchObject({ app: "mailoapp", xp: 2600 });

    // Start afresh, as on a new phone
    await page.evaluate(() => localStorage.clear());
    await page.goto("./#/profil");
    await page.reload();
    await expect(page.locator("#profile-level-number")).toHaveText("Nivå 1");

    await openSettings(page);
    await page.locator("#settings-backup-file").setInputFiles(backupFile);
    await expect(page.locator("#settings-backup-confirm-text")).toContainText("1 logo i samlingen og nivå 9");
    await page.locator("#settings-backup-restore-button").click();
    await expect(page.locator("#settings-backup-message")).toHaveText("Fremgangen er hentet inn.");
    await page.locator("#settings-close-button").click();
    await expect(page.locator("#profile-level-number")).toHaveText("Nivå 9");
    await expect(page.locator("#profile-level-title")).toHaveText("Kjenner");
    await expect(page.locator("#profile-next-title")).toHaveText("Neste tittel: Veteran på nivå 12");
});

test("a file that is not a backup is not used", async ({ page }, testInfo) => {
    await page.goto("./");
    const otherFile = testInfo.outputPath("other.json");
    await writeFile(otherFile, JSON.stringify({ hello: "world" }));
    await openSettings(page);
    await page.locator("#settings-backup-file").setInputFiles(otherFile);
    await expect(page.locator("#settings-backup-message")).toHaveText("Filen er ikke en sikkerhetskopi fra Mailo App.");
    await expect(page.locator("#settings-backup-confirm")).toBeHidden();
});

test("all progress is only deleted after the phrase is written, and the settings are kept", async ({ page }) => {
    const collection = { fylke_agder: { "guess-name": "2026-12-01T10:00:00.000Z" } };
    await openWithProgress(page, { xp: 2600, collection, settings: { sound: false } }, "#/profil");
    await expect(page.locator("#profile-level-number")).toHaveText("Nivå 9");
    await openSettings(page);

    await page.locator("#settings-reset-button").click();
    const input = page.locator("#settings-reset-input");
    const confirm = page.locator("#settings-reset-confirm-button");
    await expect(input).toBeFocused();
    await expect(confirm).toBeDisabled();
    await input.fill("Jeg vil nullstille");
    await expect(confirm).toBeDisabled();
    await input.press("Enter");
    await expect(page.locator("#profile-level-number")).toHaveText("Nivå 9");

    // Cancelling empties the field
    await page.locator("#settings-reset-cancel-button").click();
    await expect(page.locator("#settings-reset-confirm")).toBeHidden();
    await page.locator("#settings-reset-button").click();
    await expect(input).toHaveValue("");

    await input.fill("jeg vil nullstille alle data ");
    await confirm.click();
    await expect(page.locator("#settings-reset-message")).toHaveText("All fremgang er nullstilt.");
    await expect(page.locator('.settings-toggle[data-effect="sound"]')).toHaveAttribute("aria-pressed", "false");
    await page.locator("#settings-close-button").click();
    await expect(page.locator("#profile-level-number")).toHaveText("Nivå 1");

    await page.reload();
    await expect(page.locator("#profile-level-number")).toHaveText("Nivå 1");
});

test("Samling has no reset button of its own", async ({ page }) => {
    await page.goto("./#/samling/fylke");
    await expect(page.locator("#collection-title")).toHaveText("Fylkesvåpen");
    await expect(page.getByRole("button", { name: /Nullstill/ })).toHaveCount(0);
});
