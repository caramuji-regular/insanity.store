import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` gera a versão normal (pasta dist com assets).
// `npm run build:single` gera um único index.html (útil para prévias/compartilhamento).
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  base: './',
  build: mode === 'single' ? { assetsInlineLimit: 100000000, outDir: 'dist-single' } : {},
}));
