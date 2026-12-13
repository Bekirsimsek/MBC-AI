import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { API_ORIGIN, waitForApi } from './dev/waitForApi.ts';

export default defineConfig(async ({ command, mode }) => {
  if (command === 'serve' && mode === 'fullstack') {
    console.log('Sunucunun 3001 portunda hazır olması bekleniyor…');
    await waitForApi();
  }
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: { '/api': API_ORIGIN },
    },
  };
});
