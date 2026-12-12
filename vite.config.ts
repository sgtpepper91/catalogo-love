import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  build: { target: 'es2022' },
  server: {
    proxy: {
      '/media/': {
        target: mode === 'emulator' ? 'http://127.0.0.1:5055' : 'https://tienda-virtual-68d1a.web.app',
        changeOrigin: true,
      },
    },
  },
}));
