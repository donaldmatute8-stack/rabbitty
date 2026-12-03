import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["**/*.test.ts", "**/*.integration.test.ts"],
    setupFiles: [],
    env: {
      RESTAURANT_DATABASE_URL: "postgres://rabbitty:rabbitty_dev@localhost:5432/rabbitty_restaurant",
      CORE_DATABASE_URL: "postgres://rabbitty:rabbitty_dev@localhost:5432/rabbitty_core",
      BRANCH_ID: "b1",
      RABBIT_CHAIR_PAYMENTS: "sandbox",
      // Solo tests: el POS firma el token de reclamo del ticket.
      RABBITTY_API_SECRET: "test-only-secret-not-used-in-production",
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      exclude: ["**/node_modules/**", "**/*.d.ts", "**/dist/**"],
    },
  },
});
