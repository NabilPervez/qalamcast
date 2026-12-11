import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Qalam Cast',
        short_name: 'Qalam Cast',
        description: 'Roots Community and Qalam Institute classes, series by series.',
        theme_color: '#16202E',
        background_color: '#16202E',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname === '/api/catalog', handler: 'NetworkFirst', options: { cacheName: 'catalog', networkTimeoutSeconds: 6, expiration: { maxEntries: 2 } } },
          { urlPattern: ({ url }) => url.origin.includes('fonts.g'), handler: 'CacheFirst', options: { cacheName: 'fonts', expiration: { maxEntries: 20, maxAgeSeconds: 31536000 } } },
          { urlPattern: ({ request, url }) => request.destination === 'image' && url.origin !== self.location.origin, handler: 'CacheFirst', options: { cacheName: 'art', expiration: { maxEntries: 60, maxAgeSeconds: 2592000 } } },
        ],
      },
    }),
  ],
})
