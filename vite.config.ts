import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_');
  const kelurahanName = env.VITE_KELURAHAN_NAME?.trim() || 'Kelurahan Meruya Utara';
  const pageTitle = `Layanan Warga — ${kelurahanName}`;

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'html-dynamic-title',
        transformIndexHtml(html) {
          return html.replace(/__APP_TITLE__/g, escapeHtml(pageTitle));
        },
      },
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('@supabase/')) return 'vendor-supabase';
            if (id.includes('browser-image-compression')) return 'vendor-compression';
            if (id.includes('qrcode.react')) return 'vendor-qr';
            if (id.includes('react-router') || id.includes('react-dom') || id.includes('/react/')) {
              return 'vendor-react';
            }
          },
        },
      },
    },
  };
});
