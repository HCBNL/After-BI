import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

/*
 * FounderBell is staff only: nothing on it is meant to be found by search
 * engines. robots.txt says so; firestore.rules is what actually keeps a
 * stranger out.
 */
function robots(): Plugin {
  return {
    name: 'robots',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: '# FounderBell is for Contoric staff only.\nUser-agent: *\nDisallow: /\n',
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), robots()],
  resolve: {
    alias: {
      '@': path.resolve(rootDir, './src'),
    },
  },
  define: {
    __MEMORY__: JSON.stringify(mode === 'memory'),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        /*
         * React and Firebase get stable chunk names, so they stay in the
         * browser cache across deploys. Everything else (the PDF writer, the
         * Excel reader) is split by the bundler and fetched only when the
         * screen that needs it opens.
         */
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return;
          if (/[\\/]node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/.test(id)) return 'react';
          if (/[\\/]node_modules[\\/]@?firebase/.test(id)) return 'firebase';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
  },
}));
