import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "tools/product/tests/integration/*.test.mts",
      "apps/*/src/**/*.test.{ts,tsx}",
      "packages/*/src/**/*.test.{ts,tsx}",
    ],
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      reportsDirectory: "coverage/workspaces",
      reporter: ["text", "json-summary", "html"],
      include: ["apps/*/src/**/*.{ts,tsx}", "packages/*/src/**/*.{ts,tsx}"],
      exclude: [
        "**/*.test.{ts,tsx}",
        "**/src/index.ts",
        "apps/backend/src/production.ts",
        "apps/frontend/src/app/main.ts",
        "apps/frontend/src/vite-env.d.ts",
      ],
      thresholds: {
        statements: 92,
        lines: 92,
        functions: 92,
        branches: 87,
      },
    },
  },
});
