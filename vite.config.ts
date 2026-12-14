import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { cutoutModel, MODEL_DIR } from './cutout-model.plugin';

// Relative base + hash routing: the build works from any folder,
// including a GitHub Pages project path.
export default defineConfig(({ mode }) => ({
  base: './',
  // `--mode preview`: a build for a hosted preview page (no service worker, sample data).
  build: mode === 'preview' ? { outDir: 'dist-preview' } : {},
  // The preview ships neither the cutout model nor font files (it uses Google Fonts).
  resolve: mode === 'preview' ? {
    alias: [
      { find: '@imgly/background-removal', replacement: fileURLToPath(new URL('./preview/no-model.ts', import.meta.url)) },
      { find: /^@fontsource\/.*\.css$/, replacement: fileURLToPath(new URL('./preview/no-fonts.css', import.meta.url)) },
    ],
  } : {},
  plugins: [
    react(),
    mode !== 'preview' && cutoutModel(),
    VitePWA({
      disable: mode === 'preview',
      registerType: 'autoUpdate',
      includeAssets: ['placeholder-*.jpg', 'icon-*.png'],
      manifest: {
        name: 'Worn',
        short_name: 'Worn',
        description: 'Your wardrobe, refined. A personal outfit diary.',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#EEEBE5',
        theme_color: '#EEEBE5',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,jpg,woff2}'],
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
        // The cutout model (~90 MB) is downloaded on first use, then kept for offline use.
        globIgnores: [`${MODEL_DIR}/**`],
        runtimeCaching: [
          {
            urlPattern: new RegExp(`/${MODEL_DIR}/`),
            handler: 'CacheFirst',
            options: { cacheName: 'cutout-model', expiration: { maxEntries: 80 } },
          },
        ],
      },
    }),
  ],
  test: { environment: 'node' },
}));
