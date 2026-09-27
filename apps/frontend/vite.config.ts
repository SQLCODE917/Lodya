import { defineConfig } from "vite";

export default defineConfig({
  css: {
    modules: {
      generateScopedName: "lodya_[local]",
    },
  },
  build: {
    outDir: "../../build/frontend",
    emptyOutDir: true,
  },
});
