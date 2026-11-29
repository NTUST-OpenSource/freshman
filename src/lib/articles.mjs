import fs from 'node:fs';
import { parseFrontmatter } from '@astrojs/markdown-remark';

const ARTICLES_DIR = new URL('../content/articles/', import.meta.url);

/** @typedef {{ slug: string, draft: boolean, noindex: boolean, updated: Date | string | undefined }} ArticleMeta */

/**
 * Article frontmatter for code that runs before content collections exist:
 * astro.config (sitemap) and the remark plugin (wikilink targets).
 * @param {URL} [dir]
 * @returns {ArticleMeta[]}
 */
export function readArticleMeta(dir = ARTICLES_DIR) {
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      let frontmatter;
      try {
        ({ frontmatter } = parseFrontmatter(fs.readFileSync(new URL(f, dir), 'utf8')));
      } catch (err) {
        // the YAML error carries a line number but not the file it came from
        throw new Error(`[articles] ${f}: ${err instanceof Error ? err.message : err}`, { cause: err });
      }
      return {
        slug: String(frontmatter.slug ?? f.replace(/\.md$/, '')),
        draft: frontmatter.draft === true,
        noindex: frontmatter.noindex === true,
        updated: frontmatter.updated,
      };
    });
}
