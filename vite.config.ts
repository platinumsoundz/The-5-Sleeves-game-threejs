import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // No modulepreload polyfill: every target that can run React 19 /
    // Three.js (and the Capacitor Android WebView) supports
    // <link rel="modulepreload"> natively.
    modulePreload: { polyfill: false },
    rollupOptions: {
      output: {
        // Stable vendor chunks: React/Three cache independently of game
        // code, so a gameplay-only update does not re-download the libs.
        // Match by path, not package name: the object form only caught
        // `react` itself and left react-dom/client (~130 kB) inside the
        // entry chunk, busting its cache on every game change. Lucide is
        // deliberately NOT forced into one chunk — that pulled icons used
        // only by lazy panels/HUDs into the initial download; Rollup now
        // splits icons with the components that use them.
        manualChunks(id) {
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
          // Addons (GLTFLoader, RoomEnvironment) cache separately from the
          // Three core: a loader-only change must not bust the core chunk,
          // and neither loads until the lazy engine chunk is fetched.
          if (/node_modules\/three\/examples\/jsm\//.test(id)) return 'three-addons';
          if (/node_modules\/three\//.test(id)) return 'three';
          return undefined;
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
});
