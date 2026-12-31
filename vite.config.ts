import { resolve } from "node:path";
import { defineConfig } from "vite";
import { privateProject } from "./scripts/private.ts";
const path = (p: string) => resolve(import.meta.dirname, p);
// --mode private loads a project from references. Only its model folder is
// served and private builds never reach dist.
export default defineConfig(({ mode }) => {
  const local = mode === "private" ? privateProject().require() : undefined;
  return {
    root: "src",
    base: "./",
    resolve: {
      alias: local ? [{ find: "#project", replacement: local.entry }] : [],
    },
    server: {
      fs: {
        allow: [
          path("src"),
          path("node_modules"),
          ...(local ? [local.model] : []),
        ],
      },
    },
    build: { outDir: local?.outDir ?? path("dist"), emptyOutDir: true },
  };
});
