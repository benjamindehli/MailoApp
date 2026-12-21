// The browser tests in e2e/, which play the app like a player would. Run with: npm run test:e2e
// The app is served by tools/serve.mjs, started and stopped by Playwright.
import { defineConfig, devices } from "@playwright/test";

const PORT = 8080;
const isCi = Boolean(process.env.CI);

export default defineConfig({
    testDir: "e2e",
    fullyParallel: true,
    // A test.only left in by mistake fails the run in CI, instead of skipping the other tests
    forbidOnly: isCi,
    retries: isCi ? 1 : 0,
    reporter: isCi ? [["list"], ["html", { open: "never" }]] : "list",
    use: {
        baseURL: `http://127.0.0.1:${PORT}/`,
        trace: "retain-on-failure",
        // The service worker reloads the app when a new version is installed, which would disturb the tests.
        // The offline test turns it on.
        serviceWorkers: "block"
    },
    projects: [
        { name: "phone", use: { ...devices["Pixel 7"] } },
        { name: "desktop", use: { ...devices["Desktop Chrome"] } }
    ],
    webServer: {
        command: `node tools/serve.mjs ${PORT}`,
        url: `http://127.0.0.1:${PORT}/`,
        reuseExistingServer: !isCi
    }
});
