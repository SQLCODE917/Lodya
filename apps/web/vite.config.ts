import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const apiPort = process.env.LODYA_PORT ?? "8001";
const webPort = Number(process.env.LODYA_WEB_PORT ?? "5173");

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: webPort,
    strictPort: true,
    proxy: {
      "/api": `http://127.0.0.1:${apiPort}`,
    },
  },
  build: {
    outDir: "dist/browser",
    emptyOutDir: false,
  },
});
