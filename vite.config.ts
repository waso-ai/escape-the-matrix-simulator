import { relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
/** Only these top-level entries belong to the game client; everything else is ignored by the dev watcher. */
const WATCHED = new Set(['src', 'public', 'index.html', 'vite.config.ts']);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: true,
    // The co-op WebSocket server runs separately (npm run server) — proxy it in dev.
    proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } },
    watch: {
      // Other projects, docs, build output or test scripts in this folder must not reload the game page.
      ignored: (path: string) => {
        const rel = relative(ROOT, path);
        if (!rel || rel.startsWith('..')) return false;
        return !WATCHED.has(rel.split(sep)[0]);
      },
    },
  },
});
