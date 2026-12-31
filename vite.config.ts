import { defineConfig } from "vite";
export default defineConfig({
  root: "src",
  base: "./",
  server: { fs: { allow: ["src", "node_modules"] } },
  build: { outDir: "../dist", emptyOutDir: true },
});
