import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tools/product/tests/browser",
  testIgnore: process.env.LODYA_PRIVATE_CONFORMANCE === "1" ? [] : ["**/*.private.spec.ts"],
  outputDir: "build/playwright",
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "node tools/product/tests/browser/runtime.mjs",
    url: "http://127.0.0.1:4173/api/status",
    reuseExistingServer: false,
    stdout: "pipe",
    stderr: "pipe",
    timeout: 30_000,
  },
});
