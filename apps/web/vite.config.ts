import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the build runs under any folder (GitHub Pages serves /shurfa-tower/).
  base: './',
  plugins: [react(), tailwindcss()],
});
