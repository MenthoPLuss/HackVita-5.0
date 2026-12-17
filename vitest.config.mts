import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";
import fs from "node:fs";

function glslSourcePlugin() {
  return {
    name: "glsl-source",
    transform(_code: string, id: string) {
      if (/\.(frag|vert|glsl)(\?.*)?$/.test(id)) {
        const filePath = id.split("?")[0];
        const raw = fs.readFileSync(filePath, "utf8");
        return {
          code: `export default ${JSON.stringify(raw)};`,
          map: null,
        };
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [glslSourcePlugin(), react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      "server-only": path.resolve(import.meta.dirname, "./tests/mocks/server-only.ts"),
    },
  },
});
