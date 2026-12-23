import { defineConfig } from "vite";

export default defineConfig({
  // Relative asset paths: the built dist/ works from any sub-path (e.g. GitHub Pages).
  base: "./",
  // three.js (~560 kB) is split off and loaded only when the orbifold view opens.
  // api.html: the documentation of the core packages.
  build: { chunkSizeWarningLimit: 700, rolldownOptions: { input: ["index.html", "api.html"] } },
  // The browser tests (tests/e2e) and the scripts that take the pictures of the docs (scripts/doku) run with Playwright, not vitest.
  test: { exclude: ["**/node_modules/**", "tests/e2e/**", "scripts/doku/**"] },
});
