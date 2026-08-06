import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/*/test/**/*.test.ts",
      "adapters/*/test/**/*.test.ts",
      "services/*/test/**/*.test.ts",
    ],
    environment: "node",
    globals: false,
    setupFiles: ["./vitest.setup.ts"],
  },
});
