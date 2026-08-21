import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["apps/*/src/**/*.test.{ts,tsx}", "packages/*/src/**/*.test.{ts,tsx}"],
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      reportsDirectory: "coverage/workspaces",
      reporter: ["text", "json-summary", "html"],
      include: ["apps/*/src/**/*.{ts,tsx}", "packages/*/src/**/*.{ts,tsx}"],
      exclude: [
        "**/*.test.{ts,tsx}",
        "**/*test-fixtures.ts",
        "**/src/index.ts",
        "apps/api/src/dev.ts",
        "apps/api/src/production.ts",
        "apps/api/src/development/seed-recipes.ts",
        "apps/web/src/main.tsx",
        "packages/test-support/**",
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
