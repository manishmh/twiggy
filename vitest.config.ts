import path from "node:path";
import { defineConfig } from "vitest/config";

// Commerce integration tests hit a 0.25 CU serverless branch; roundtrips can
// take seconds on a cold compute, so allow generous timeouts.
export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
  test: {
    testTimeout: 120_000,
    hookTimeout: 120_000,
    setupFiles: ["./tests/setup-env.ts"],
  },
});
