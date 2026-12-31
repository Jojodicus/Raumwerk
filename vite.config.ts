import { resolve } from "node:path";
import { defineConfig, type PreviewServer, type ViteDevServer } from "vite";
import { serve } from "./scripts/live.ts";
import { privateProject } from "./scripts/private.ts";
const path = (p: string) => resolve(import.meta.dirname, p);
// --mode private loads a project from references. Only its model folder is
// served and private builds never reach dist.
export default defineConfig(({ mode }) => {
  const local = mode === "private" ? privateProject().require() : undefined;
  // Tests share nothing, or a folder of their own.
  const { RAUMWERK_LIVE: other } = process.env,
    shared =
      other === "off"
        ? undefined
        : other || (local?.folder ?? path("references/demo"));
  return {
    root: "src",
    base: "./",
    resolve: {
      alias: local ? [{ find: "#project", replacement: local.entry }] : [],
    },
    plugins: [
      ...(shared
        ? [
            {
              // Layouts and notes as a file, for the assistant and other
              // devices. Registered after Vite's own host and origin checks.
              name: "live",
              configureServer: (server: ViteDevServer) => () => {
                server.middlewares.use("/live", serve(shared));
              },
              configurePreviewServer: (server: PreviewServer) => () => {
                server.middlewares.use("/live", serve(shared));
              },
            },
          ]
        : []),
      ...(local
        ? [
            {
              // The model lies outside the Vite root, so watch it explicitly.
              name: "private-model",
              configureServer(server: ViteDevServer) {
                server.watcher.add(local.model);
                server.watcher.on("all", (_, file) => {
                  if (!file.startsWith(local.model + "/")) return;
                  server.moduleGraph.invalidateAll();
                  server.ws.send({ type: "full-reload" });
                });
              },
            },
          ]
        : []),
    ],
    server: {
      // app/boot.ts shows errors instead.
      hmr: { overlay: false },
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
