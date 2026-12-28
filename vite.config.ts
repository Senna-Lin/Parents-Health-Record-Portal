import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({ command }) => {
  if (command === 'build' && process.env.GITHUB_ACTIONS === 'true'
      && !process.env.VITE_FATHER_SPREADSHEET_ID?.trim()) {
    throw new Error('Pages requires VITE_FATHER_SPREADSHEET_ID');
  }
  return {
    // The legacy Pages workflow also supplies an unused second ID.
    envPrefix: 'VITE_FATHER_SPREADSHEET_ID',
    base: '/Parents-Health-Record-Portal/',
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
