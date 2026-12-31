import { defineConfig } from "vitest/config";
import { privateProject } from "./scripts/private.ts";
export default defineConfig(({ mode }) => {
  if (mode !== "private") return { test: { include: ["tests/*.test.ts"] } };
  const local = privateProject().require();
  return {
    resolve: { alias: [{ find: "#project", replacement: local.entry }] },
    test: {
      include: [`references/${local.name}/**/*.test.ts`],
      passWithNoTests: true,
    },
  };
});
