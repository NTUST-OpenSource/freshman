import fs from 'node:fs';
import { parseFrontmatter } from '@astrojs/markdown-remark';

const ARTICLES_DIR = new URL('../content/articles/', import.meta.url);

/** @typedef {{ slug: string, draft: boolean, noindex: boolean, updated: Date | string | undefined }} ArticleMeta */

/**
 * Article frontmatter for code that runs before content collections exist:
 * astro.config (sitemap) and the remark plugin (wikilink targets).
 * @returns {ArticleMeta[]}
 */
export function readArticleMeta() {
  return fs
    .readdirSync(ARTICLES_DIR)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const { frontmatter } = parseFrontmatter(fs.readFileSync(new URL(f, ARTICLES_DIR), 'utf8'));
      return {
        slug: String(frontmatter.slug ?? f.replace(/\.md$/, '')),
        draft: frontmatter.draft === true,
        noindex: frontmatter.noindex === true,
        updated: frontmatter.updated,
      };
    });
}
