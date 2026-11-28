import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import fs from 'node:fs';
import { pickWifiHost } from './wifi-host.js';

const keyPath = path.resolve(import.meta.dirname, 'certs/key.pem');
const certPath = path.resolve(import.meta.dirname, 'certs/cert.pem');

const hasCertificates =
  fs.existsSync(keyPath) &&
  fs.existsSync(certPath);

export default defineConfig({
  plugins: [react(), tailwindcss()],

  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },

  server: {
    host: pickWifiHost(),
    port: 5173,
    strictPort: true,

    https: hasCertificates
      ? {
          key: fs.readFileSync(keyPath),
          cert: fs.readFileSync(certPath),
        }
      : undefined,

    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
    },
  },
});
