import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve('dist');
const pages = new Map(
  fs
    .readdirSync(DIST, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.html'))
    .map((file) => [file.split(path.sep).join('/'), fs.readFileSync(path.join(DIST, file), 'utf8')]),
);
const problems = [];

const headers = fs.readFileSync('public/_headers', 'utf8');
const allowed = new Set([...headers.matchAll(/'sha256-([^']+)'/g)].map((m) => m[1]));
const used = new Set();
for (const [file, html] of pages) {
  for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (!body || /\ssrc=/.test(attrs) || /type="application\/(?:ld\+)?json"/.test(attrs)) continue;
    const hash = crypto.createHash('sha256').update(body).digest('base64');
    used.add(hash);
    if (!allowed.has(hash)) problems.push(`${file}: inline script sha256-${hash} is missing from the CSP in public/_headers`);
  }
}
for (const hash of allowed) {
  if (!used.has(hash)) problems.push(`public/_headers: sha256-${hash} matches no inline script`);
}

const redirected = new Set(
  fs
    .readFileSync('public/_redirects', 'utf8')
    .split('\n')
    .map((line) => line.trim().split(/\s+/)[0])
    .filter((from) => from?.startsWith('/')),
);

function pageFor(pathname) {
  const rel = decodeURI(pathname).replace(/^\//, '');
  for (const candidate of [rel, `${rel}index.html`, `${rel}/index.html`]) {
    if (pages.has(candidate)) return candidate;
  }
  return fs.existsSync(path.join(DIST, rel)) && fs.statSync(path.join(DIST, rel)).isFile() ? rel : null;
}

const ids = new Map();
function hasId(file, id) {
  if (!ids.has(file)) ids.set(file, new Set([...pages.get(file).matchAll(/\sid="([^"]*)"/g)].map((m) => m[1])));
  return ids.get(file).has(id);
}

for (const [file, html] of pages) {
  const base = new URL(`/${file.replace(/index\.html$/, '')}`, 'https://site.invalid');
  for (const [, attr, value] of html.matchAll(/\s(href|src)="([^"]*)"/g)) {
    if (!value.startsWith('/') && !value.startsWith('#')) continue;
    if (value.startsWith('//')) continue;
    let url, target, id;
    try {
      url = new URL(value.replaceAll('&amp;', '&'), base);
      target = pageFor(url.pathname);
      id = decodeURIComponent(url.hash.slice(1));
    } catch {
      problems.push(`${file}: ${attr}="${value}" is not a valid URL`);
      continue;
    }
    if (!target) {
      if (!redirected.has(url.pathname)) problems.push(`${file}: ${attr}="${value}" points at nothing in dist`);
      continue;
    }
    if (id && target.endsWith('.html') && !hasId(target, id)) {
      problems.push(`${file}: ${attr}="${value}" targets #${id}, which ${target} does not have`);
    }
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`dist checks passed: ${pages.size} pages, ${used.size} inline script hash(es)`);
