import fs from 'node:fs';
import { describe, expect, test } from 'vitest';
import { MAX_TABS } from '../../src/plugins/remark-custom.mjs';
import { render, renderInProduction } from './render';

describe('callouts', () => {
  test.each([
    ['info', '補充'],
    ['tip', '小撇步'],
    ['warning', '注意'],
    ['danger', '警告'],
    ['fatal', '重大'],
  ])(':::%s renders an aside titled %s', async (type, title) => {
    const html = await render(`:::${type}\nbody\n:::`);
    expect(html).toBe(
      `<aside class="callout callout--${type}"><p class="callout__title">${title}</p><p>body</p></aside>`,
    );
  });

  test.each(['constructor', 'toString', 'hasOwnProperty'])(
    ':::%s is not a callout just because Object.prototype has it',
    async (name) => {
      await expect(renderInProduction(`:::${name}\nx\n:::`)).rejects.toThrow(`未定義語法 :::${name}`);
    },
  );

  test('critical is an alias of fatal', async () => {
    expect(await render(':::critical\nx\n:::')).toContain('callout--fatal');
  });

  test('a label replaces the default title', async () => {
    expect(await render(':::tip[自訂標題]\nx\n:::')).toContain('<p class="callout__title">自訂標題</p>');
  });
});

describe('spoiler', () => {
  test('defaults the summary and stays closed', async () => {
    expect(await render(':::spoiler\nx\n:::')).toBe(
      '<details class="spoiler"><summary class="spoiler__summary">點我展開</summary><p>x</p></details>',
    );
  });

  test('takes a label and the open attribute', async () => {
    const html = await render(':::spoiler[答案]{open}\nx\n:::');
    expect(html).toContain('<details class="spoiler" open>');
    expect(html).toContain('<summary class="spoiler__summary">答案</summary>');
  });
});

describe('qa', () => {
  test('marks the question as a level 3 heading and footers the meta', async () => {
    const html = await render(':::qa[問題]{by="學長姐" date="2026-07-01"}\n回答\n:::');
    expect(html).toBe(
      '<section class="qa"><p class="qa__q" role="heading" aria-level="3">問題</p><p>回答</p>' +
        '<footer class="qa__meta">學長姐 · 2026-07-01</footer></section>',
    );
  });

  test('defaults the question and omits empty meta', async () => {
    const html = await render(':::qa\n回答\n:::');
    expect(html).toContain('<p class="qa__q" role="heading" aria-level="3">Q</p>');
    expect(html).not.toContain('qa__meta');
  });
});

describe('dept', () => {
  test('tags a known department block', async () => {
    expect(await render(':::dept{for="csie"}\nx\n:::')).toBe(
      '<div class="dept-block" data-dept-only="csie" data-dept-label="資工系"><p>x</p></div>',
    );
  });

  test.each(['ee', 'all', ''])('rejects for="%s" in production', async (code) => {
    await expect(renderInProduction(`:::dept{for="${code}"}\nx\n:::`)).rejects.toThrow('未定義語法 :::dept');
  });
});

describe('table and steps', () => {
  test('table wraps in a scroller and adds vertical lines on request', async () => {
    expect(await render(':::table\n| a |\n| - |\n| 1 |\n:::')).toMatch(/^<div class="table-scroll"><table>/);
    expect(await render(':::table{vlines}\n| a |\n| - |\n| 1 |\n:::')).toMatch(
      /^<div class="table-scroll table--vlines"><table>/,
    );
  });

  test('a markdown table outside the directive still gets wrapped', async () => {
    expect(await render('| a |\n| - |\n| 1 |')).toMatch(/^<div class="table-scroll"><table>/);
  });

  test.each(['#abc', '#abcd', '#aabbcc', '#aabbccdd'])('steps accept the color %s', async (color) => {
    expect(await render(`:::steps{color="${color}"}\n1. a\n:::`)).toContain(`style="--steps-clr: ${color}"`);
  });

  test.each(['#abcde', 'red', ''])('steps ignore the color "%s"', async (color) => {
    expect(await render(`:::steps{color="${color}"}\n1. a\n:::`)).toMatch(/^<div class="steps"><ol>/);
  });

  test.each(['square', 'diamond'])('steps take the %s shape', async (shape) => {
    expect(await render(`:::steps{shape="${shape}"}\n1. a\n:::`)).toContain(`class="steps steps--${shape}"`);
  });

  test('steps ignore an unknown shape', async () => {
    expect(await render(':::steps{shape="star"}\n1. a\n:::')).toMatch(/^<div class="steps"><ol>/);
  });
});

describe('tabs', () => {
  test('builds radios, labels and panels, the first one checked', async () => {
    const html = await render('::::tabs\n:::tab[甲]\nA\n:::\n:::tab\nB\n:::\n::::');
    expect(html).toBe(
      '<div class="tabs">' +
        '<input type="radio" name="tabs-0" id="tabs-0-0" class="tabs__radio" checked>' +
        '<input type="radio" name="tabs-0" id="tabs-0-1" class="tabs__radio">' +
        '<div class="tabs__bar"><label for="tabs-0-0" class="tabs__label">甲</label>' +
        '<label for="tabs-0-1" class="tabs__label">Tab 2</label></div>' +
        '<div class="tabs__panels"><div class="tabs__panel"><p>A</p></div>' +
        '<div class="tabs__panel"><p>B</p></div></div></div>',
    );
  });

  test('keeps stray content above the bar and numbers each group', async () => {
    const html = await render('::::tabs\nstray\n:::tab\nA\n:::\n::::\n\n::::tabs\n:::tab\nB\n:::\n::::');
    expect(html).toMatch(/^<div class="tabs"><p>stray<\/p><input/);
    expect(html).toContain('name="tabs-1"');
  });

  test('markdown.css shows the panel of every tab the plugin allows', () => {
    const css = fs.readFileSync('src/styles/markdown.css', 'utf8');
    const shown = [
      ...css.matchAll(
        /\.tabs:has\(> \.tabs__radio:nth-of-type\((\d+)\):checked\) :is\(\.tabs__label:nth-of-type\(\1\), \.tabs__panel:nth-of-type\(\1\)\)/g,
      ),
    ].map((m) => Number(m[1]));
    expect(shown).toEqual(Array.from({ length: MAX_TABS }, (_, i) => i + 1));
  });

  test('refuses more tabs than MAX_TABS', async () => {
    const seven = Array.from({ length: MAX_TABS + 1 }, (_, i) => `:::tab\n${i}\n:::`).join('\n');
    await expect(render(`::::tabs\n${seven}\n::::`)).rejects.toThrow(`最多 ${MAX_TABS} 個分頁`);
  });

  test('a lone tab renders as a plain panel', async () => {
    expect(await render(':::tab\nA\n:::')).toBe('<div class="tabs__panel"><p>A</p></div>');
  });
});

describe('card', () => {
  test('an external link shows its domain and opens a new tab', async () => {
    const html = await render('::card[臺科]{href="https://www.ntust.edu.tw/x" desc="說明" img="/images/a.webp"}');
    expect(html).toBe(
      '<a class="linkcard linkcard--with-img" href="https://www.ntust.edu.tw/x" target="_blank" rel="noopener noreferrer">' +
        '<span class="linkcard__body"><span class="linkcard__title">臺科</span>' +
        '<span class="linkcard__desc">說明</span><span class="linkcard__domain">www.ntust.edu.tw</span></span>' +
        '<img class="linkcard__img" src="/images/a.webp" alt="" loading="lazy" decoding="async"></a>',
    );
  });

  test('an internal path stays in the tab and titles itself with the path', async () => {
    expect(await render('::card{href="/article/start/"}')).toBe(
      '<a class="linkcard" href="/article/start/"><span class="linkcard__body">' +
        '<span class="linkcard__title">/article/start/</span></span></a>',
    );
  });

  test.each(['//evil.example/x', '/\\evil.example/x', '/&#9;/evil.example/x', '/&#10;/evil.example/x', '//', '///'])(
    'an href %s that a browser sends to another host is rejected',
    async (href) => {
      await expect(renderInProduction(`::card{href="${href}"}`)).rejects.toThrow('未定義語法 ::card');
    },
  );

  test('a wikilink in a card label stays literal', async () => {
    const html = await render('::card[see [[dorm]]]{href="/x"}');
    expect(html).toContain('<span class="linkcard__title">see [[dorm]]</span>');
    expect(html).not.toContain('/article/dorm/');
  });

  test('a link without a label is titled with its domain', async () => {
    expect(await render('::card{href="https://example.org/"}')).toContain(
      '<span class="linkcard__title">example.org</span>',
    );
  });

  test.each(['', 'javascript:alert(1)', 'relative/path', 'mailto:a@b.c'])(
    'rejects href="%s" in production',
    async (href) => {
      await expect(renderInProduction(`::card{href="${href}"}`)).rejects.toThrow('未定義語法 ::card');
    },
  );
});

describe('yt', () => {
  test('renders a thumbnail link that the client swaps for the player', async () => {
    expect(await render('::yt{id="dQw4w9WgXcQ" title="影片"}')).toBe(
      '<a class="yt" href="https://www.youtube.com/watch?v=dQw4w9WgXcQ" target="_blank" rel="noopener noreferrer" data-yt-id="dQw4w9WgXcQ">' +
        '<img class="yt__thumb" src="https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg" alt="影片" loading="lazy" width="480" height="360" decoding="async">' +
        '<span class="yt__play" aria-hidden="true"></span><span class="yt__title">影片</span></a>',
    );
  });

  test('defaults the title', async () => {
    expect(await render('::yt{id="dQw4w9WgXcQ"}')).toContain('<span class="yt__title">YouTube 影片</span>');
  });

  test.each(['', 'short', 'dQw4w9WgXcQ!'])('rejects id="%s" in production', async (id) => {
    await expect(renderInProduction(`::yt{id="${id}"}`)).rejects.toThrow('未定義語法 ::yt');
  });
});

describe('inline directives', () => {
  test('kbd and year', async () => {
    expect(await render('按 :kbd[Ctrl] 與 :year[115]')).toBe(
      '<p>按 <kbd>Ctrl</kbd> 與 <span class="year-chip">115 學年</span></p>',
    );
  });

  test('an unknown text directive is restored as written', async () => {
    expect(await render('比例 3:2 與 a:b[c]{d="e" f}')).toBe(
      '<p>比例 3<span>:2</span> 與 a<span>:b[c]{d="e" f}</span></p>',
    );
  });
});

describe('unknown directives', () => {
  test.each([
    [':::nope\nx\n:::', ':::nope'],
    ['::nope', '::nope'],
  ])('%s shows a debug box outside production', async (markdown, label) => {
    expect(await render(markdown)).toContain(
      `<div class="directive-unknown"><p class="directive-unknown__name">未定義語法 ${label}</p>`,
    );
  });

  test('fail the production build', async () => {
    await expect(renderInProduction(':::nope\nx\n:::')).rejects.toThrow(
      '[directive] 未定義語法 :::nope（於 /fixture.md）',
    );
  });
});

describe('mermaid', () => {
  test('a mermaid fence becomes one pre the client renders', async () => {
    expect(await render('```mermaid\ngraph LR\n  A --> B\n```')).toBe(
      '<pre class="mermaid" tabindex="0">graph LR  A --> B</pre>',
    );
  });
});

describe('wikilinks and marks', () => {
  test('a wikilink points at the article, labelled or not', async () => {
    expect(await render('[[course-select]] 與 [[dorm|宿舍]]')).toBe(
      '<p><a href="/article/course-select/">course-select</a> 與 <a href="/article/dorm/">宿舍</a></p>',
    );
  });

  test('a wikilink to a missing article fails the build', async () => {
    await expect(render('[[no-such-article]]')).rejects.toThrow('[wikilink] 找不到文章 "no-such-article"');
  });

  test('a wikilink inside link text stays literal', async () => {
    expect(await render('[see [[course-select]]](/x)')).toBe('<p><a href="/x">see [[course-select]]</a></p>');
  });

  test('a wikilink nested deeper inside link text stays literal too', async () => {
    expect(await render('[**see [[course-select]]**](/x) [ref [[dorm]]][r]\n\n[r]: /y')).toBe(
      '<p><a href="/x"><strong>see [[course-select]]</strong></a> <a href="/y">ref [[dorm]]</a></p>',
    );
  });

  test('a wikilink inside a mark inside link text stays literal', async () => {
    expect(await render('[a ==[[dorm]]==](/x)')).toBe('<p><a href="/x">a <mark>[[dorm]]</mark></a></p>');
  });

  test.each([
    ['a mark at the start of the text', '==[[dorm]]==', '<p><mark><a href="/article/dorm/">dorm</a></mark></p>'],
    ['a wikilink label', '[[dorm|==宿舍==]]', '<p><a href="/article/dorm/"><mark>宿舍</mark></a></p>'],
  ])('a wikilink and a mark nest in %s', async (_, md, html) => {
    expect(await render(md)).toBe(html);
  });

  test('a wikilink inside a leading mark is still checked', async () => {
    await expect(render('==[[no-such-article]]==')).rejects.toThrow('[wikilink] 找不到文章 "no-such-article"');
  });

  test('marks allow a single equals sign and do not run across each other', async () => {
    expect(await render('==上限=25== 和 ==b==')).toBe('<p><mark>上限=25</mark> 和 <mark>b</mark></p>');
  });

  test('custom syntax inside code stays literal', async () => {
    expect(await render('`==x== [[nope]]`')).toBe('<p><code>==x== [[nope]]</code></p>');
  });
});
