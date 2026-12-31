import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Relative base so the build works on GitHub Pages under /uniwatch/.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { target: "es2022", chunkSizeWarningLimit: 700 },
  test: { include: ["updater/tests/**/*.test.ts", "src/**/*.test.ts"] },
});
