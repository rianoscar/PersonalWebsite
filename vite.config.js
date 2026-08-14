import { defineConfig } from "vite";

export default defineConfig({
  // Everything under public/ is copied to dist/ verbatim. This matters because
  // script.js builds image paths as plain strings ("assets/projects/..."), which
  // no bundler can rewrite. Keeping them in public/ means those paths keep
  // resolving exactly as they do today.
  publicDir: "public",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // Build output goes to dist/build/ so that dist/assets/ stays exactly what
    // public/assets/ holds — your images, PDFs, and the 3D model, nothing else.
    assetsDir: "build",
    // Rollup warns on raw minified size, but the budget in the spec is
    // gzipped, where three sits around 133 kB against a 500 kB ceiling.
    // Raised so the warning stays a real signal instead of firing every build.
    chunkSizeWarningLimit: 700,
    // The hero scene is the only heavy chunk. Splitting it off keeps the
    // initial parse small and lets the browser drop it entirely on devices
    // that fall back to the poster.
    rollupOptions: {
      output: {
        manualChunks: {
          three: ["three"],
        },
      },
    },
  },
});
