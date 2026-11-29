import fs from 'node:fs';
import { describe, expect, test } from 'vitest';

const css = fs.readFileSync('src/styles/tokens.css', 'utf8');
const tokens: Record<string, string> = Object.fromEntries(
  [...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
);

function resolve(name: string): string {
  const value = tokens[name];
  const ref = value?.match(/^var\((--[\w-]+)\)$/);
  return ref ? resolve(ref[1]) : value;
}

// OKLCH to linear sRGB, from https://bottosson.github.io/posts/oklab/
function luminance(name: string): number {
  const m = resolve(name)?.match(/^oklch\(([\d.]+)%\s+([\d.]+)\s+([\d.]+)\)$/);
  if (!m) throw new Error(`${name} is not an oklch() token`);
  const [L, C, h] = [Number(m[1]) / 100, Number(m[2]), (Number(m[3]) * Math.PI) / 180];
  const [a, b] = [C * Math.cos(h), C * Math.sin(h)];
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const md = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const [r, g, bl] = [
    4.0767416621 * l - 3.3077115913 * md + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * md - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * md + 1.707614701 * s,
  ].map((c) => Math.min(1, Math.max(0, c)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
}

function contrast(fg: string, bg: string): number {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// axe only measures text it finds on the built pages, which none of these pairs are
describe('token contrast', () => {
  test.each([
    ['--line-strong', '--paper', 3],
    ['--line-strong', '--surface', 3],
    ['--clr-warning-ink', '--paper', 4.5],
    ['--mrt-y', '--paper', 4.5],
    ['--mrt-y', '--surface', 4.5],
  ])('%s on %s is at least %d:1', (fg, bg, min) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(min);
  });
});
