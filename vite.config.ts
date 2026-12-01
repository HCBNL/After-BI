import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

/*
 * Which build this is. Vercel gives each deploy its commit; a local build uses
 * the time. Compiled into the app AND written to /version.json, so an open tab
 * can tell when the site has moved on without it — see src/lib/freshness.ts.
 */
const BUILD_ID = (process.env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 12) || `local-${Date.now().toString(36)}`;

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'build-id',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) });
      },
    },
  ],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  resolve: {
    alias: {
      '@': path.resolve(rootDir, './src'),
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        /*
         * Only React gets a hand-placed chunk. Everything else is left to the
         * bundler, and that is a fix rather than a simplification.
         *
         * jsPDF used to be forced into a chunk named "pdf". It is reached only
         * through `await import(...)`, so it should never have been on the
         * critical path — but naming the chunk pulled it into the static graph,
         * the bundler parked the shared dynamic-import helper inside it, and
         * every visitor to the marketing page then downloaded 430 KB of PDF
         * engine before the first paint. Left alone, the same code becomes an
         * async chunk that is fetched the first time somebody actually saves a
         * report card.
         *
         * React is different: it is genuinely needed by the first byte of every
         * page, and giving it a stable name means it stays in the browser cache
         * across deploys instead of being re-downloaded whenever app code
         * changes.
         */
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return;
          if (/[\\/]node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/.test(id)) return 'react';
          // Firebase is on the critical path (auth resolves before anything
          // renders) and it changes only when the SDK is upgraded, so a stable
          // name keeps it in the browser cache across app deploys.
          if (/[\\/]node_modules[\\/]@?firebase/.test(id)) return 'firebase';
          // lucide-react is deliberately NOT forced into one chunk: doing so
          // made every visitor download every icon the whole app uses (~40 KB)
          // before first paint. Left alone, each page ships only its own icons.
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
  },
});
