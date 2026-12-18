import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Les pages GitHub sont servies sous /vocab-anglais/
export default defineConfig({
  base: '/vocab-anglais/',
  define: { __BUILD__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Vocabulaire anglais',
        short_name: 'Vocab',
        description: 'Révision de vocabulaire anglais (Leitner)',
        lang: 'fr',
        start_url: '/vocab-anglais/',
        scope: '/vocab-anglais/',
        display: 'standalone',
        background_color: '#f5f7fb',
        theme_color: '#2563eb',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'] },
    }),
  ],
  test: { include: ['src/**/*.test.ts'] },
});
