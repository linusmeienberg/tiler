import { defineConfig, devices } from "@playwright/test";

/**
 * The pictures of the documentation (docs/bilder): scripts/doku drives tiler through the worked examples, as the
 * browser tests do, and takes the screenshots on the way. After a change to the interface: `npm run doku-bilder`.
 * A dev server of its own on port 5197.
 */
const viewport = { width: 1400, height: 820 };
export default defineConfig({
  testDir: "scripts/doku",
  timeout: 60_000,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:5197/", viewport },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport, deviceScaleFactor: 1 } }],
  webServer: {
    command: "npx vite --port 5197 --strictPort",
    url: "http://localhost:5197/",
    reuseExistingServer: !process.env.CI,
  },
});
