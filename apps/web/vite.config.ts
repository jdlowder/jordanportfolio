import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export const localReviewProxyPath = '^/api/review-records(?:[/?]|$)';

export default defineConfig(({ command, isPreview, mode }) => ({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [react(), tailwindcss()],
  build: { sourcemap: false },
  server:
    command === 'serve' && !isPreview && mode === 'local-api'
      ? {
          proxy: {
            [localReviewProxyPath]: { target: 'http://127.0.0.1:4186', changeOrigin: false },
          },
        }
      : undefined,
}));
