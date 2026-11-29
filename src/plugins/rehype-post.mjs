import fs from 'node:fs';
import { visit } from 'unist-util-visit';

const sizeCache = new Map();

// a label may hold only phrasing content, so a task item's label ends at the first other element
const PHRASING = new Set(
  'a abbr b bdi bdo br cite code data del dfn em i img input ins kbd mark q s samp small span strong sub sup time u var wbr'.split(
    ' ',
  ),
);

/** @param {string} src */
function imageSize(src) {
  if (sizeCache.has(src)) return sizeCache.get(src);
  const file = `./public${decodeURI(src)}`;
  const size = fs.statSync(file, { throwIfNoEntry: false })?.isFile() ? dimensions(fs.readFileSync(file)) : null;
  sizeCache.set(src, size);
  return size;
}

/** @param {Buffer} buf */
export function dimensions(buf) {
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') {
    const chunk = buf.subarray(12, 16).toString('latin1');
    if (chunk === 'VP8X') return { w: buf.readUIntLE(24, 3) + 1, h: buf.readUIntLE(27, 3) + 1 };
    if (chunk === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    if (chunk === 'VP8L') {
      const bits = buf.readUInt32LE(21);
      return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
    }
    return null;
  }
  return buf.readUInt32BE(0) === 0x89504e47 ? { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) } : null;
}

function isCaptionedImage(node) {
  const [only] = node.children;
  return (
    node.tagName === 'p' &&
    node.children.length === 1 &&
    only.type === 'element' &&
    only.tagName === 'img' &&
    Boolean(only.properties?.title)
  );
}

export function rehypePost() {
  return (tree) => {
    visit(tree, 'element', (node, index, parent) => {
      if (!parent || index === undefined) return;

      if (node.tagName === 'img') {
        node.properties ??= {};
        node.properties.loading ??= 'lazy';
        node.properties.decoding ??= 'async';
        const src = node.properties.src;
        if (node.properties.width === undefined && typeof src === 'string' && src.startsWith('/')) {
          const size = imageSize(src);
          if (size) {
            node.properties.width = size.w;
            node.properties.height = size.h;
          }
        }
      }

      // GFM task items render a bare checkbox; the label gives it the item text as its name
      if (node.tagName === 'input' && node.properties?.type === 'checkbox' && parent.tagName !== 'label') {
        const end = parent.children.findIndex((c, i) => i > index && c.type === 'element' && !PHRASING.has(c.tagName));
        const inline = parent.children.slice(index, end === -1 ? undefined : end);
        parent.children.splice(index, inline.length, {
          type: 'element',
          tagName: 'label',
          properties: {},
          children: inline,
        });
        return index; // revisit the label so the images inside it are processed
      }

      const parentCls = [].concat(parent.properties?.className ?? []);
      if (node.tagName === 'table' && !parentCls.includes('table-scroll')) {
        parent.children[index] = {
          type: 'element',
          tagName: 'div',
          properties: { className: ['table-scroll'] },
          children: [node],
        };
        return;
      }

      if (isCaptionedImage(node)) {
        const img = node.children[0];
        const caption = String(img.properties.title);
        delete img.properties.title;
        parent.children[index] = {
          type: 'element',
          tagName: 'figure',
          properties: {},
          children: [
            img,
            { type: 'element', tagName: 'figcaption', properties: {}, children: [{ type: 'text', value: caption }] },
          ],
        };
      }
    });
  };
}
