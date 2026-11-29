import { describe, expect, test } from 'vitest';
import { dimensions } from '../../src/plugins/rehype-post.mjs';
import { render } from './render';

function webp(chunk: string, body: number[]): Buffer {
  const buf = Buffer.alloc(30);
  buf.write('RIFF', 0, 'latin1');
  buf.write('WEBP', 8, 'latin1');
  buf.write(chunk, 12, 'latin1');
  Buffer.from(body).copy(buf, 20);
  return buf;
}

describe('dimensions', () => {
  test('reads a VP8X canvas', () => {
    const buf = webp('VP8X', []);
    buf.writeUIntLE(1399, 24, 3);
    buf.writeUIntLE(906, 27, 3);
    expect(dimensions(buf)).toEqual({ w: 1400, h: 907 });
  });

  test('reads a lossy VP8 frame', () => {
    const buf = webp('VP8 ', []);
    buf.writeUInt16LE(768, 26);
    buf.writeUInt16LE(521 | 0xc000, 28);
    expect(dimensions(buf)).toEqual({ w: 768, h: 521 });
  });

  test('reads a lossless VP8L frame', () => {
    const buf = webp('VP8L', []);
    buf.writeUInt32LE((99 << 14) | 199, 21);
    expect(dimensions(buf)).toEqual({ w: 200, h: 100 });
  });

  test('gives up on an unknown WebP chunk', () => {
    expect(dimensions(webp('ALPH', []))).toBeNull();
  });

  test('reads a PNG header', () => {
    const buf = Buffer.alloc(24);
    buf.writeUInt32BE(0x89504e47, 0);
    buf.writeUInt32BE(1200, 16);
    buf.writeUInt32BE(630, 20);
    expect(dimensions(buf)).toEqual({ w: 1200, h: 630 });
  });

  test('gives up on anything else', () => {
    expect(dimensions(Buffer.from('GIF89a........'))).toBeNull();
  });
});

describe('rehypePost', () => {
  test('site images get lazy loading and their real size', async () => {
    expect(await render('![a](/images/tools/calendar-maker.webp) ![b](/images/account/mail-forward.webp)')).toBe(
      '<p><img src="/images/tools/calendar-maker.webp" alt="a" loading="lazy" decoding="async" width="1400" height="907"> ' +
        '<img src="/images/account/mail-forward.webp" alt="b" loading="lazy" decoding="async" width="768" height="521"></p>',
    );
  });

  test('a missing file or an external image gets no size', async () => {
    const html = await render('![a](/images/none.webp) ![b](https://i.imgur.com/x.png)');
    expect(html).not.toContain('width=');
    expect(html).toContain('loading="lazy"');
  });

  test('the size lookup is cached per path', async () => {
    const twice = await render('![a](/images/none.webp)\n\n![a](/images/none.webp)');
    expect(twice.match(/loading="lazy"/g)).toHaveLength(2);
  });

  test('a titled image alone in its paragraph becomes a figure', async () => {
    expect(await render('![a](https://e.org/x.png "說明")')).toBe(
      '<figure><img src="https://e.org/x.png" alt="a" loading="lazy" decoding="async"><figcaption>說明</figcaption></figure>',
    );
  });

  test('an image inside a task item is still lazy and sized', async () => {
    const html = await render('- [ ] 看 ![a](/images/tools/calendar-maker.webp)');
    expect(html).toMatch(
      /<label><input[^>]*> 看 <img src="\/images\/tools\/calendar-maker.webp" alt="a" loading="lazy" decoding="async" width="\d+" height="\d+"><\/label>/,
    );
  });

  test.each([
    ['a code block', '- [ ] 甲\n  ```\n  x\n  ```', 'pre'],
    ['a quote', '- [ ] 甲\n  > 乙', 'blockquote'],
  ])('the label stops before %s that follows the item text', async (_, md, block) => {
    const html = await render(md);
    expect(html).toContain(`<label><input type="checkbox" disabled> 甲</label><${block}`);
  });

  test('a task item checkbox is labelled by its own text', async () => {
    expect(await render('- [x] 甲 **乙**\n- [ ] 丙\n  - 丁')).toBe(
      '<ul class="contains-task-list"><li class="task-list-item"><label><input type="checkbox" checked disabled> 甲 <strong>乙</strong></label></li><li class="task-list-item"><label><input type="checkbox" disabled> 丙</label><ul><li>丁</li></ul></li></ul>',
    );
  });

  test('a table inside a department block is wrapped too', async () => {
    expect(await render(':::dept{for="csie"}\n| a |\n| - |\n| 1 |\n:::')).toContain(
      '<div class="dept-block" data-dept-only="csie" data-dept-label="資工系"><div class="table-scroll"><table>',
    );
  });
});
