import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import config from '../../astro.config.mjs';

const { remarkPlugins, rehypePlugins } = (
  config.markdown!.processor as {
    options: { remarkPlugins: never[]; rehypePlugins: never[] };
  }
).options;

const processor = await createMarkdownProcessor({ remarkPlugins, rehypePlugins, syntaxHighlight: false });

export async function render(markdown: string): Promise<string> {
  const { code } = await processor.render(markdown, { fileURL: new URL('file:///fixture.md') });
  return code.replace(/\n/g, '');
}

export async function renderInProduction(markdown: string): Promise<string> {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    return await render(markdown);
  } finally {
    process.env.NODE_ENV = previous;
  }
}
