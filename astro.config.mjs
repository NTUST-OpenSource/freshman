// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';
import remarkDirective from 'remark-directive';
import rehypeSlug from 'rehype-slug';
import rehypeExternalLinks from 'rehype-external-links';
import { transformerMetaHighlight } from '@shikijs/transformers';
import { readArticleMeta } from './src/lib/articles.mjs';
import { remarkCustom } from './src/plugins/remark-custom.mjs';
import { rehypePost } from './src/plugins/rehype-post.mjs';

const articleMeta = Object.fromEntries(readArticleMeta().map((a) => [a.slug, a]));
/** @param {string} url */
const articleSlugOf = (url) => url.match(/\/article\/([^/]+)\//)?.[1];

export default defineConfig({
  site: 'https://rookie.ntust.org',
  integrations: [
    sitemap({
      filter: (page) => !articleMeta[articleSlugOf(page) ?? '']?.noindex,
      serialize: (item) => {
        const updated = articleMeta[articleSlugOf(item.url) ?? '']?.updated;
        return updated ? { ...item, lastmod: new Date(updated).toISOString() } : item;
      },
    }),
  ],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkDirective, remarkCustom],
      rehypePlugins: [
        rehypeSlug,
        [rehypeExternalLinks, { target: '_blank', rel: ['noopener', 'noreferrer'] }],
        rehypePost,
      ],
    }),
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
      transformers: [
        transformerMetaHighlight(),
        {
          name: 'code-title',
          pre(node) {
            const m = this.options.meta?.__raw?.match(/title="([^"]*)"/);
            if (m) node.properties['data-title'] = m[1];
          },
        },
        {
          name: 'line-numbers',
          pre(node) {
            if (/(^|\s)showLineNumbers(\s|$)/.test(this.options.meta?.__raw ?? '')) {
              node.properties['data-line-numbers'] = '';
            }
          },
        },
      ],
    },
  },
  vite: {
    // pre-bundled, or Vite's first dev load answers 504 while it optimizes mermaid
    optimizeDeps: { include: ['mermaid'] },
    // small module scripts stay out of the HTML, so the CSP pins only the one is:inline script
    build: { assetsInlineLimit: 0 },
  },
});
