import { resolve } from "node:path";
import { defineConfig, type ViteDevServer } from "vite";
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
    plugins: local
      ? [
          {
            // The model lies outside the Vite root, so watch it explicitly.
            name: "private-model",
            configureServer(server: ViteDevServer) {
              server.watcher.add(local.model);
              server.watcher.on("change", (file) => {
                if (!file.startsWith(local.model + "/")) return;
                server.moduleGraph.invalidateAll();
                server.ws.send({ type: "full-reload" });
              });
            },
          },
        ]
      : [],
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
