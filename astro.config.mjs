import { responsiveImages } from './scripts/responsive-images.mjs';
import { defineConfig } from 'astro/config';
import { SITE_ORIGIN } from './src/lib/seo.js';
export default defineConfig({
  site: SITE_ORIGIN,
  integrations: [{ name: 'more-drama-images', hooks: { 'astro:build:done': responsiveImages } }],
  output: 'static',
  server: { host: '127.0.0.1', port: 4321 },
});
