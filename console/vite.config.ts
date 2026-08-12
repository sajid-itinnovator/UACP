import { defineConfig } from 'vite';
import { resolve } from 'path';
import { readFile, writeFile } from 'node:fs/promises';

export default defineConfig({
  root: '.',
  publicDir: false, // disable the publicDir feature since we are handling HTML copy ourselves
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'src/main.ts'),
      },
      output: {
        entryFileNames: 'assets/main.js',
        chunkFileNames: 'assets/chunk-[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      },
    },
  },
  server: {
    port: 3005,
    proxy: {
      '/api/registry': { target: 'http://localhost:3000', changeOrigin: true, rewrite: (path) => path.replace(/^\/api\/registry/, '') },
      '/api/policy': { target: 'http://localhost:3001', changeOrigin: true, rewrite: (path) => path.replace(/^\/api\/policy/, '') },
      '/api/evidence': { target: 'http://localhost:3002', changeOrigin: true, rewrite: (path) => path.replace(/^\/api\/evidence/, '') },
      '/api/gateway': { target: 'http://localhost:3003', changeOrigin: true, rewrite: (path) => path.replace(/^\/api\/gateway/, '') },
      '/api/telemetry': { target: 'http://localhost:3004', changeOrigin: true, rewrite: (path) => path.replace(/^\/api\/telemetry/, '') },
      '/api/litellm': { target: 'http://localhost:3006', changeOrigin: true, rewrite: (path) => path.replace(/^\/api\/litellm/, '') },
      '/api/model-gateway': { target: 'http://localhost:3007', changeOrigin: true, rewrite: (path) => path.replace(/^\/api\/model-gateway/, '') },
    },
  },
  plugins: [
    {
      name: 'copy-and-transform-html',
      writeBundle: async () => {
        const html = await readFile(resolve(__dirname, 'public/index.html'), 'utf-8');
        const transformedHtml = html.replace(
          '<script type="module" src="/src/main.ts"></script>',
          '<script type="module" src="/assets/main.js"></script>'
        );
        await writeFile(resolve(__dirname, 'dist/index.html'), transformedHtml, 'utf-8');
      }
    }
  ]
});