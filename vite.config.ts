import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const output_dir = 'webrine/bastion';
const vendor_pattern = /\/node_modules\/(?!(?:cookie|set-cookie-parser|react-router-dom)\/)([^/]+)\//;
const runtime_pattern = /^\0(?:commonjsHelpers|vite\/preload-helper)\.js$/;
const entry_pattern = /^main\.tsx$/;
const bundle_pattern = /^(?:app\.tsx$|context\/)/;
const source_pattern = /^(?!\.\.\/|node_modules\/|\0)(.+)\.(?:[jt]sx?|json)$/;

const chunk_name = (id: string) => {
  const vendor = id.match(vendor_pattern);
  if (vendor) return `vendor.${vendor[1].replace('@', '')}`;
  if (runtime_pattern.test(id)) return 'runtime';
  if (id.includes('virtual:pwa-register')) return 'ondemand.pwa_register';
  const source_path = path.relative(import.meta.dirname, id.split('?')[0]).replaceAll(path.sep, '/');
  const source = source_path.match(source_pattern);
  if (!source || entry_pattern.test(source_path)) return;
  return `${bundle_pattern.test(source_path) ? 'bundle' : 'ondemand'}.${source[1].replaceAll('/', '.')}`;
};

export default defineConfig(({ mode }) => ({
  define: {
    __XEBRINE_BUILD_ID__: JSON.stringify(mode === 'stage' ? `stage-${Date.now()}` : 'production')
  },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: '.',
      filename: 'sw.ts',
      manifestFilename: 'xebrine.webmanifest',
      registerType: 'prompt',
      includeAssets: [
        'i/xebrine/icon/xebrine_192_transparent.png',
        'i/xebrine/icon/xebrine_512_transparent.png'
      ],
      manifest: {
        name: 'Xebrine',
        id: 'com.exerinity.xebrine',
        short_name: 'Xebrine',
        description: 'Music Player',
        theme_color: '#4a29c2',
        background_color: '#000000',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: 'i/xebrine/icon/xebrine_192_transparent.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'i/xebrine/icon/xebrine_512_transparent.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'i/xebrine/icon/xebrine_512_transparent.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ],
        shortcuts: [
          { name: 'Search', url: '/search' },
          { name: 'Playlists', url: '/playlists' },
          { name: 'Artists', url: '/artists' },
          { name: 'Albums', url: '/albums' },
          { name: 'Radio', url: '/radio' },
          { name: 'Shuffle all music', url: '/intent/shuffleall' },
          { name: 'Play all music', url: '/intent/playall' }
        ]
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,png,woff2,json,wasm}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        manifestTransforms: [
          async (entries) => ({
            manifest: entries.map((entry) =>
              entry.url === 'index.html' ? { ...entry, url: '/' } : entry
            ),
            warnings: []
          })
        ],
        rollupFormat: 'iife'
      }
    })
  ],
  server: {
    proxy: {
      '/i/services': { target: 'http://127.0.0.1:8787', changeOrigin: false, ws: true }
    }
  },
  build: {
    assetsDir: output_dir,
    cssCodeSplit: false,
    cssMinify: false,
    rollupOptions: {
      output: {
        hashCharacters: 'hex',
        entryFileNames: `${output_dir}/bundle.main.[hash:15].js`,
        chunkFileNames: `${output_dir}/[name].[hash:15].js`,
        assetFileNames: ({ names }) =>
          `${output_dir}/${names[0]?.endsWith('.css') ? 'bundle.main' : '[name]'}.[hash:15][extname]`,
        onlyExplicitManualChunks: true,
        manualChunks: chunk_name
      }
    }
  },
  worker: {
    format: 'es',
    rollupOptions: {
      output: {
        hashCharacters: 'hex',
        entryFileNames: ({ name, facadeModuleId }) =>
          `${output_dir}/${chunk_name(facadeModuleId ?? '') ?? name}.[hash:15].js`,
        chunkFileNames: `${output_dir}/[name].[hash:15].js`,
        assetFileNames: `${output_dir}/[name].[hash:15][extname]`
      }
    }
  }
}));
