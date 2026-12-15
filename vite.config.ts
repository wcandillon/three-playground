import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  resolve: {
    // Share a single Three.js build across the renderer and all add-ons.
    alias: [{ find: /^three$/, replacement: "three/webgpu" }],
  },
  build: { chunkSizeWarningLimit: 1000 },
});
