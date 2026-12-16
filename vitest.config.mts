import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    globals: false,
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      include: ["src/lib/**/*.ts"],
      exclude: [
        "**/__tests__/**",
        "src/lib/analyzer/types.ts",
        "src/lib/db/schema.ts",
      ],
      // Phase 2 gate: gemini at ~97% lines, scoring at 100%, and the whole
      // library above 80%. Thresholds sit just under the measured numbers so a
      // real regression fails while an unrelated edit does not.
      thresholds: {
        statements: 78,
        branches: 70,
        functions: 83,
        lines: 80,
      },
    },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
