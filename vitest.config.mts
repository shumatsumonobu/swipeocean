import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// テストは、テストするファイルの隣に {名前}.test.ts で置く
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    pool: "forks",
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
