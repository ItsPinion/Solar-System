import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: {
    // Three.js ships a pre-minified ESM build. Using it avoids asking the
    // bundler to re-minify the full monolithic development module.
    alias: [{
      find: /^three$/,
      replacement: fileURLToPath(new URL("./node_modules/three/build/three.module.min.js", import.meta.url)),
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
          if (id.endsWith("/node_modules/three/build/three.module.min.js")) return "three-vendor";
        },
      },
    },
  },
});
