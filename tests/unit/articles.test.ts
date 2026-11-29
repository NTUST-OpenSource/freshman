import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { readArticleMeta } from '../../src/lib/articles.mjs';

describe('readArticleMeta', () => {
  const articles = readArticleMeta();

  test('every article file is listed under its own name as slug', () => {
    const files = fs.readdirSync('src/content/articles').filter((f) => f.endsWith('.md'));
    expect(articles.map((a) => a.slug).sort()).toEqual(files.map((f) => f.replace(/\.md$/, '')).sort());
  });

  test('flags come from the YAML, not from a line match', () => {
    const prototype = articles.find((a) => a.slug === 'prototype')!;
    expect(prototype.noindex).toBe(true);
    expect(articles.find((a) => a.slug === 'start')!.noindex).toBe(false);
    expect(articles.every((a) => a.updated === undefined || !Number.isNaN(new Date(a.updated).getTime()))).toBe(true);
  });
});

describe('readArticleMeta on its own files', () => {
  function dirWith(files: Record<string, string>): URL {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'articles-'));
    for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), body);
    return new URL(`file://${dir}/`);
  }

  test('reads YAML the way the content collection does', () => {
    const [meta] = readArticleMeta(dirWith({ 'a.md': '---\nslug: "x-y"\nnoindex: True\ndraft: true\n---\nbody' }));
    expect(meta).toMatchObject({ slug: 'x-y', noindex: true, draft: true });
  });

  test('a malformed frontmatter names its file', () => {
    expect(() => readArticleMeta(dirWith({ 'bad.md': '---\nslug: a: b\n---\n' }))).toThrow('bad.md');
  });
});
