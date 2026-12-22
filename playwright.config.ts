import { defineConfig, devices } from "@playwright/test";

// End-to-end tests drive a real browser against the production build (`npm run build` first).
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  retries: 0, // Sign-in is rate limited (5 tries per 15 min), so retries could lock the test user out.
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: "npm run start", url: "http://localhost:3000/login", reuseExistingServer: !process.env.CI, timeout: 60_000 },
});
