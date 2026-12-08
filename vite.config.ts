import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: {
    // Resolve the package's declared ESM entry instead of depending on a
    // private minified filename that changed between Three.js releases.
    alias: [{
      find: /^three$/,
      replacement: fileURLToPath(new URL("./node_modules/three/build/three.module.js", import.meta.url)),
    }],
  },
  build: {
    minify: "terser",
    terserOptions: {
      compress: { passes: 2 },
      mangle: true,
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith("/node_modules/three/build/three.core.min.js")) return "three-core";
          if (id.includes("/node_modules/three/examples/jsm/")) return "three-extras";
          if (id.endsWith("/node_modules/three/build/three.module.js")) return "three-vendor";
        },
      },
    },
  },
});
