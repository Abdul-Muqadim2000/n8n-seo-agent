import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The public website's one origin (canonical links, og:url, structured data, sitemap.xml, llms.txt): handed to the code as
// VITE_SITE_ORIGIN (src/lib/siteOrigin.ts), for the browser build and the prerender's server build alike. SITE_ORIGIN still works.
const SITE_ORIGIN = (process.env.VITE_SITE_ORIGIN || process.env.SITE_ORIGIN || 'https://www.alaventra.com').replace(/\/+$/, '');
process.env.VITE_SITE_ORIGIN = SITE_ORIGIN;

// sitemap.xml, robots.txt and llms.txt are written by scripts/prerender.mjs (npm run build), with the prerendered pages.

// Dev: Vite on :5173 proxies /api to the app server (API_PROXY, default http://localhost:4000), so cookies are first-party.
export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    port: 5173,
    // the dev server is also reached from other containers (browser tests): by service name and host.docker.internal
    allowedHosts: ['localhost', 'web', 'host.docker.internal'],
    // file events do not always cross a Docker bind mount on macOS
    watch: process.env.VITE_POLL ? { usePolling: true, interval: 300 } : undefined,
    proxy: { '/api': { target: process.env.API_PROXY ?? 'http://localhost:4000', changeOrigin: false } },
  },
  build: isSsrBuild
    ? // the prerender's server build (scripts/prerender.mjs): Node runs it once at build time; packages stay external
      { outDir: 'dist-ssr', sourcemap: false, emptyOutDir: true }
    : {
        outDir: 'dist',
        // no public source maps in production builds
        sourcemap: false,
        // the prerender links each public page's stylesheets from it, then deletes it (never published)
        manifest: true,
        chunkSizeWarningLimit: 900,
        rollupOptions: {
          output: {
            // AUDIT D-8: a function, not a list. With `charts: ['recharts']` Rollup also put the small helpers recharts shares with the
            // rest of the app (clsx, the CommonJS interop) into the charts chunk, so every page, the public home included, loaded and
            // preloaded 405 KB of charts. Only the charting packages themselves go to `charts` now, and the helpers they share with the UI are
            // assigned elsewhere (Rollup would otherwise pull them into `charts` again).
            manualChunks: (id: string) => {
              const m = /[\\/]node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)/.exec(id);
              if (!m) return undefined;
              const pkg = m[1]!.replace(/\\/g, '/');
              if (['react', 'react-dom', 'react-router', 'scheduler'].includes(pkg)) return 'react';
              if (['recharts', 'victory-vendor', 'decimal.js-light', '@reduxjs/toolkit', 'react-redux', 'reselect', 'immer', 'redux', 'redux-thunk'].includes(pkg) || pkg.startsWith('d3-'))
                return 'charts';
              if (['react-hook-form', '@hookform/resolvers', 'zod'].includes(pkg)) return 'forms';
              // Rollup pulls an unassigned dependency of a manual chunk into it: the class-name helpers the whole UI uses get their own small chunk
              if (['clsx', 'tailwind-merge'].includes(pkg)) return 'ui';
              return undefined;
            },
          },
        },
      },
}));
