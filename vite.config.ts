import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

// Relative Pfade, damit die App unter GitHub Pages (/<repo>/) und lokal läuft.
export default defineConfig({
  base: './',
  plugins: [
    svelte(),
    VitePWA({
      registerType: 'autoUpdate',
      // Gleicher Dateiname wie die alte App, damit installierte Versionen automatisch aktualisieren.
      filename: 'sw.js',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        id: './',
        name: 'Dienstplan-Kilometer',
        short_name: 'Dienstplan KM',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f3f6f5',
        theme_color: '#0b6b5c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,png,svg,webmanifest}'],
        // Nur von jsPDF für HTML/SVG gebraucht, die App nutzt das nicht.
        globIgnores: ['**/html2canvas-*', '**/purify.es-*', '**/index.es-*'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
      },
    }),
  ],
  build: { target: 'es2020', chunkSizeWarningLimit: 1500 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
