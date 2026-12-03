import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');

export default defineConfig({
  root: here,
  publicDir: path.join(here, 'public'),
  plugins: [react()],
  build: {
    outDir: path.join(here, 'dist'),
    emptyOutDir: true,
    cssCodeSplit: false,
    cssMinify: false,
    rollupOptions: {
      output: {
        hashCharacters: 'hex',
        entryFileNames: 'i/xebrine/scripts/[name]_[hash].js',
        chunkFileNames: 'i/xebrine/modules/xe_[name]_[hash].js',
        assetFileNames(assetInfo) {
          const name = assetInfo.names?.[0] ?? '';
          if (name.endsWith('.css')) return 'i/xebrine/css/remote_[hash][extname]';
          const stem = name.replace(/\.[^./]+$/, '') || 'asset';
          return `assets/${stem}_[hash][extname]`;
        },
        manualChunks(id) {
          if (id.includes('node_modules')) return 'req';
        }
      }
    }
  },
  server: {
    port: 5174,
    strictPort: true,
    fs: {
      allow: [repoRoot]
    },
    proxy: {
      '/i/services': { target: 'http://127.0.0.1:8787', changeOrigin: false, ws: true }
    }
  }
});