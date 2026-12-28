import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname),
      // Garde-fou de Next, sans objet hors de son bundler.
      "server-only": path.resolve(import.meta.dirname, "tests/server-only.ts"),
    },
  },
  // tsconfig garde le JSX pour Next ; ici il faut le compiler.
  oxc: { jsx: { runtime: "automatic" } },
  test: { include: ["tests/**/*.test.ts"], globalSetup: ["tests/database.ts"], setupFiles: ["tests/use-test-database.ts"], fileParallelism: false, testTimeout: 60_000, hookTimeout: 60_000 },
});
