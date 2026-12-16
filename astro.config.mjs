import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import rehypeRaw from 'rehype-raw';
import rehypeMedia from './src/lib/rehype-media.mjs';
import { CATEGORIES } from './src/data/categories.ts';

export default defineConfig({
  site: 'https://mprvmnts.com',
  trailingSlash: 'ignore',
  integrations: [sitemap()],
  markdown: {
    processor: unified({
      // rehype-raw turns the raw HTML in posts (galleries, embeds) into elements first.
      rehypePlugins: [rehypeRaw, [rehypeMedia, { defaults: Object.fromEntries(CATEGORIES.map((c) => [c.slug, c.template])) }]],
    }),
  },
});
