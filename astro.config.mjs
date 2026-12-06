import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import { getNexusSiteOrigin } from './src/lib/site-origin.ts';

export default defineConfig({
  site: getNexusSiteOrigin(),
  output: 'static',
  trailingSlash: 'always',
  vite: {
    plugins: [tailwindcss()],
  },
});
