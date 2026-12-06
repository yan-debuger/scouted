import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base: './' keeps the build portable (GitHub Pages sub-path, file server, USB stick).
export default defineConfig({
  base: './',
  build: { target: 'es2022', sourcemap: true },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'SCOUTED — 60-second pro scouting combine',
        short_name: 'SCOUTED',
        description: 'Reaction, flick and tracking combine that prints your own pro scouting card. Runs fully offline.',
        theme_color: '#0b0f14',
        background_color: '#0b0f14',
        display: 'fullscreen',
        orientation: 'landscape',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // theme*.json is edited in place at an event, so it is not precached (a precached copy would never update):
        // network first, last good copy when offline.
        runtimeCaching: [{ urlPattern: /theme(-[\w-]+)?\.json$/, handler: 'NetworkFirst', options: { cacheName: 'scouted-theme', networkTimeoutSeconds: 2 } }]
      }
    })
  ]
});
