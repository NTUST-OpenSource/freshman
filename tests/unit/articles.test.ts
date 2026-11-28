import fs from 'node:fs';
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
