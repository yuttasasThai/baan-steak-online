import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {PWA_FALLBACK_ICONS} from './src/assets/pwaFallbackIcons';

function ensurePwaIconsPlugin(): Plugin {
  const syncIcons = () => {
    const publicDir = path.resolve('public');
    if (!fs.existsSync(publicDir)) {
      fs.mkdirSync(publicDir, {recursive: true});
    }
    for (const [fileName, base64] of Object.entries(PWA_FALLBACK_ICONS)) {
      const target = path.join(publicDir, fileName);
      let needsWrite = !fs.existsSync(target);
      if (!needsWrite) {
        try {
          const stat = fs.statSync(target);
          if (stat.size < 500) needsWrite = true;
        } catch {
          needsWrite = true;
        }
      }
      if (needsWrite) {
        fs.writeFileSync(target, Buffer.from(base64, 'base64'));
      }
    }
  };

  return {
    name: 'ensure-pwa-icons',
    configResolved() {
      syncIcons();
    },
    buildStart() {
      syncIcons();
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      ensurePwaIconsPlugin(),
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'favicon-32x32.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          lang: 'th',
          name: 'บ้าน สเต็กออนไลน์',
          short_name: 'บ้านสเต็ก',
          description: 'ร้านบ้าน สเต็กออนไลน์ สเต็กอร่อย สะอาด ส่งถึงบ้าน อ.ชุมแพ โทร 085-045-1606',
          theme_color: '#1c1917',
          background_color: '#000000',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png?v=23010',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png?v=23010',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png?v=23010',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: ['**/assets/aistudio/**', '**/*.zip'],
          maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
          ignoreURLParametersMatching: [/^v$/],
          navigateFallbackDenylist: [/^\/api\//, /\.zip$/],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve('.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
