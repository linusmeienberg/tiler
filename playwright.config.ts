import { defineConfig, devices } from "@playwright/test";

/**
 * The browser tests (tests/e2e): core use cases of every view, driven as a user would (clicks, keys, files), checked by
 * what they make. A dev server of their own on port 5198, so that one on 5199 for working by hand is not disturbed.
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5198/",
    viewport: { width: 1500, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1500, height: 900 } } }],
  webServer: {
    command: "npx vite --port 5198 --strictPort",
    url: "http://localhost:5198/",
    reuseExistingServer: !process.env.CI,
  },
});
