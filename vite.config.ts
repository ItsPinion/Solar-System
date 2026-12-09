import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const packageInfo = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };
const appRelease = `solar-system@${packageInfo.version}`;
const appCommit = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? "local";

const buildInfoPlugin: Plugin = {
  name: "build-info",
  generateBundle() {
    const commit = process.env.VERCEL_GIT_COMMIT_SHA
      ?? process.env.GITHUB_SHA
      ?? "local";
    const version = packageInfo.version;
    this.emitFile({
      type: "asset",
      fileName: "build-info.json",
      source: JSON.stringify({ commit, version }, null, 2) + "\n",
    });
  },
};

export default defineConfig({
  define: {
    __APP_RELEASE__: JSON.stringify(appRelease),
    __APP_COMMIT__: JSON.stringify(appCommit),
  },
  plugins: [buildInfoPlugin],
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
