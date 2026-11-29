import { visit } from 'unist-util-visit';
import { readArticleMeta } from '../lib/articles.mjs';
import { DEPTS } from '../lib/depts.mjs';

const CALLOUT_TYPES = {
  info: '補充',
  tip: '小撇步',
  warning: '注意',
  danger: '警告',
  fatal: '重大',
};

/** paragraph is only the carrier type; hName sets the output tag */
const el = (hName, hProperties = {}, children = []) => ({
  type: 'paragraph',
  children,
  data: { hName, hProperties },
});

const text = (value) => ({ type: 'text', value });

function takeLabel(node) {
  const first = node.children[0];
  if (first?.data?.directiveLabel) {
    node.children.shift();
    return first.children;
  }
  return null;
}

export const MAX_TABS = 6;

const isCssHexColor = (s) => /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s);

// Astro keeps this plugin alive across files, so a cache would miss an article added during dev
function readPublishedSlugs() {
  return new Set(
    readArticleMeta()
      .filter((a) => !a.draft)
      .map((a) => a.slug),
  );
}

export function remarkCustom() {
  let tabsCounter = 0;

  return (tree, file) => {
    const inLink = new WeakSet();
    const rendersAsLink = (n) =>
      n.type === 'link' || n.type === 'linkReference' || (n.type === 'leafDirective' && n.name === 'card');
    visit(tree, rendersAsLink, (link) => visit(link, 'text', (t) => void inLink.add(t)));
    visit(tree, 'text', (node, index, parent) => {
      if (!parent) return;
      const parts = splitInline(node.value, file, { wikilink: !inLink.has(node) });
      if (!parts) return;
      parent.children.splice(index, 1, ...parts);
      return index + parts.length;
    });

    visit(tree, (node) => {
      if (node.data?.hName) return;
      if (node.type === 'containerDirective') container(node);
      else if (node.type === 'leafDirective') leaf(node);
      else if (node.type === 'textDirective') inline(node);
      else if (node.type === 'code' && node.lang === 'mermaid') mermaid(node);
    });

    function container(node) {
      const attrs = node.attributes ?? {};
      const type = node.name === 'critical' ? 'fatal' : node.name;
      if (Object.hasOwn(CALLOUT_TYPES, type)) {
        const label = takeLabel(node);
        node.data = { hName: 'aside', hProperties: { className: ['callout', `callout--${type}`] } };
        node.children.unshift(el('p', { className: ['callout__title'] }, label ?? [text(CALLOUT_TYPES[type])]));
      } else if (node.name === 'spoiler') {
        const label = takeLabel(node) ?? [text('點我展開')];
        node.data = {
          hName: 'details',
          hProperties: { className: ['spoiler'], ...('open' in attrs ? { open: true } : {}) },
        };
        node.children.unshift(el('summary', { className: ['spoiler__summary'] }, label));
      } else if (node.name === 'qa') {
        const label = takeLabel(node) ?? [text('Q')];
        node.data = { hName: 'section', hProperties: { className: ['qa'] } };
        // not an h3: Astro's heading collector would add qa questions to the table of contents
        node.children.unshift(el('p', { className: ['qa__q'], role: 'heading', ariaLevel: 3 }, label));
        const meta = [attrs.by, attrs.date].filter(Boolean).join(' · ');
        if (meta) node.children.push(el('footer', { className: ['qa__meta'] }, [text(meta)]));
      } else if (node.name === 'dept') {
        const code = (attrs.for ?? '').trim();
        const dept = DEPTS.find((d) => d.code === code && d.code !== 'all');
        if (!dept) return unknown(node);
        node.data = {
          hName: 'div',
          hProperties: {
            className: ['dept-block'],
            'data-dept-only': code,
            'data-dept-label': `${dept.label}`,
          },
        };
      } else if (node.name === 'table') {
        const cls = ['table-scroll'];
        if ('vlines' in attrs) cls.push('table--vlines');
        node.data = { hName: 'div', hProperties: { className: cls } };
      } else if (node.name === 'steps') {
        const props = { className: ['steps'] };
        const color = (attrs.color ?? '').trim();
        if (isCssHexColor(color)) {
          props.style = `--steps-clr: ${color}`;
        }
        const shape = (attrs.shape ?? '').trim();
        if (shape === 'square' || shape === 'diamond') props.className.push(`steps--${shape}`);
        node.data = { hName: 'div', hProperties: props };
      } else if (node.name === 'tabs') {
        tabs(node, tabsCounter++, file);
      } else if (node.name === 'tab') {
        node.data = { hName: 'div', hProperties: { className: ['tabs__panel'] } };
      } else {
        unknown(node);
      }
    }

    function leaf(node) {
      const attrs = node.attributes ?? {};
      if (node.name === 'card') {
        const href = (attrs.href ?? '').trim();
        if (!href) return unknown(node);
        let domain = '';
        let external = false;
        try {
          const url = new URL(href);
          if (!/^https?:$/.test(url.protocol)) return unknown(node);
          domain = url.hostname;
          external = true;
        } catch {
          // a site path must stay on this site after the browser drops tabs and newlines and reads //host or /\host
          if (!href.startsWith('/') || URL.parse(href, 'https://site.invalid')?.host !== 'site.invalid')
            return unknown(node);
        }
        const title = node.children.length ? [...node.children] : [text(domain || href)];
        const img = (attrs.img ?? '').trim();
        node.data = {
          hName: 'a',
          hProperties: {
            className: ['linkcard', ...(img ? ['linkcard--with-img'] : [])],
            href,
            ...(external ? { target: '_blank', rel: ['noopener', 'noreferrer'] } : {}),
          },
        };
        node.children = [
          el('span', { className: ['linkcard__body'] }, [
            el('span', { className: ['linkcard__title'] }, title),
            ...(attrs.desc ? [el('span', { className: ['linkcard__desc'] }, [text(attrs.desc)])] : []),
            ...(domain ? [el('span', { className: ['linkcard__domain'] }, [text(domain)])] : []),
          ]),
          ...(img ? [el('img', { className: ['linkcard__img'], src: img, alt: '', loading: 'lazy' })] : []),
        ];
      } else if (node.name === 'yt') {
        const id = attrs.id;
        if (!id || !/^[\w-]{11}$/.test(id)) return unknown(node); // YouTube video ids are 11 characters
        const title = attrs.title ?? 'YouTube 影片';
        node.data = {
          hName: 'a',
          hProperties: {
            className: ['yt'],
            href: `https://www.youtube.com/watch?v=${id}`,
            target: '_blank',
            rel: ['noopener', 'noreferrer'],
            'data-yt-id': id,
          },
        };
        node.children = [
          el('img', {
            className: ['yt__thumb'],
            src: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
            alt: title,
            loading: 'lazy',
            width: 480,
            height: 360,
          }),
          el('span', { className: ['yt__play'], ariaHidden: 'true' }),
          el('span', { className: ['yt__title'] }, [text(title)]),
        ];
      } else {
        unknown(node);
      }
    }

    function inline(node) {
      if (node.name === 'kbd') {
        node.data = { hName: 'kbd', hProperties: {} };
      } else if (node.name === 'year') {
        node.data = { hName: 'span', hProperties: { className: ['year-chip'] } };
        node.children = [...node.children, text(' 學年')];
      } else {
        // prose such as a ratio written a:b parses as a text directive, so it is restored as written
        const attrStr = Object.entries(node.attributes ?? {})
          .map(([k, v]) => (v === '' ? k : `${k}="${v}"`))
          .join(' ');
        const hasLabel = node.children.length > 0;
        node.data = { hName: 'span', hProperties: {} };
        node.children = [
          text(`:${node.name}${hasLabel ? '[' : ''}`),
          ...node.children,
          ...(hasLabel ? [text(']')] : []),
          ...(attrStr ? [text(`{${attrStr}}`)] : []),
        ];
      }
    }

    function unknown(node) {
      const colons = { containerDirective: ':::', leafDirective: '::', textDirective: ':' }[node.type] ?? ':::';
      const label = `${colons}${node.name}`;
      if (process.env.NODE_ENV === 'production') {
        throw new Error(`[directive] 未定義語法 ${label}（於 ${file.path ?? '未知檔案'}）`);
      }
      node.data = { hName: 'div', hProperties: { className: ['directive-unknown'] } };
      node.children.unshift(el('p', { className: ['directive-unknown__name'] }, [text(`未定義語法 ${label}`)]));
    }
  };

  function tabs(node, n, file) {
    const groupId = `tabs-${n}`;
    const isTab = (c) => c.type === 'containerDirective' && c.name === 'tab';
    const items = node.children.filter(isTab);
    if (items.length > MAX_TABS) {
      throw new Error(`[tabs] 最多 ${MAX_TABS} 個分頁（收到 ${items.length}，於 ${file?.path ?? '未知檔案'}）`);
    }
    const others = node.children.filter((c) => !isTab(c) && !c.data?.directiveLabel);
    const inputs = [];
    const labels = [];
    const panels = [];
    items.forEach((tab, i) => {
      const label = takeLabel(tab) ?? [text(`Tab ${i + 1}`)];
      const id = `${groupId}-${i}`;
      inputs.push(
        el('input', {
          type: 'radio',
          name: groupId,
          id,
          className: ['tabs__radio'],
          ...(i === 0 ? { checked: true } : {}),
        }),
      );
      labels.push(el('label', { htmlFor: id, className: ['tabs__label'] }, label));
      tab.data = { hName: 'div', hProperties: { className: ['tabs__panel'] } };
      panels.push(tab);
    });
    node.data = { hName: 'div', hProperties: { className: ['tabs'] } };
    node.children = [
      ...others,
      ...inputs,
      el('div', { className: ['tabs__bar'] }, labels),
      el('div', { className: ['tabs__panels'] }, panels),
    ];
  }

  function mermaid(node) {
    // an hName on a code node renders an invalid nested <pre><pre>, so the node becomes a paragraph carrier
    Object.assign(node, {
      type: 'paragraph',
      children: [],
      value: undefined,
      data: {
        hName: 'pre',
        hProperties: { className: ['mermaid'], tabIndex: 0 },
        hChildren: [{ type: 'text', value: node.value }],
      },
    });
  }
}

function splitInline(value, file, opts = { wikilink: true }) {
  const re = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]|==((?:[^=\n]|=(?!=))+)==/g;
  if (!re.test(value)) return null;
  re.lastIndex = 0;
  const parts = [];
  let last = 0;
  for (const m of value.matchAll(re)) {
    if (m.index > last) parts.push(text(value.slice(last, m.index)));
    if (m[1] !== undefined) {
      if (!opts.wikilink) {
        parts.push(text(m[0]));
      } else {
        const slug = m[1].trim();
        if (!readPublishedSlugs().has(slug)) {
          throw new Error(`[wikilink] 找不到文章 "${slug}"（於 ${file.path ?? '未知檔案'}）`);
        }
        const label = m[2]?.trim() || slug;
        // a link may not hold another link, so its label only takes marks
        const children = splitInline(label, file, { wikilink: false }) ?? [text(label)];
        parts.push({ type: 'link', url: `/article/${slug}/`, children });
      }
    } else {
      parts.push({
        type: 'emphasis',
        data: { hName: 'mark' },
        children: splitInline(m[3], file, opts) ?? [text(m[3])],
      });
    }
    last = m.index + m[0].length;
  }
  if (last < value.length) parts.push(text(value.slice(last)));
  return parts;
}
