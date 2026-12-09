import { defineConfig } from 'vite';

// Relative base so the build works at https://<user>.github.io/<repo>/
// regardless of the repository name.
export default defineConfig({
  base: './',
  build: {
    // Three.js alone is ~500 kB minified (~135 kB gzipped); that's expected.
    chunkSizeWarningLimit: 800,
  },
});
