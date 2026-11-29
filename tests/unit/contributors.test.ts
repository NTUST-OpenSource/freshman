import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const people = [
  { login: 'b', html_url: 'https://github.com/b', contributions: 5, type: 'User' },
  { login: 'dependabot[bot]', html_url: '', contributions: 99, type: 'Bot' },
  { login: 'a', html_url: 'https://github.com/a', contributions: 5, type: 'User' },
  { login: 'c', html_url: 'https://github.com/c', contributions: 9, type: 'User' },
  { login: 'ci[bot]', html_url: '', contributions: 1, type: 'User' },
];

async function load() {
  vi.resetModules();
  return (await import('../../src/lib/contributors.mjs')).getContributors;
}

let written: string | undefined;

beforeEach(() => {
  written = undefined;
  vi.spyOn(fs, 'mkdirSync').mockImplementation(() => undefined);
  vi.spyOn(fs, 'writeFileSync').mockImplementation((_, data) => {
    written = String(data);
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('getContributors', () => {
  test('drops bots, sorts by contributions then login, and caches the list', async () => {
    vi.stubEnv('GITHUB_TOKEN', 't0k');
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json(people));
    vi.stubGlobal('fetch', fetch);
    const list = await (await load())();
    expect(list).toEqual([
      { login: 'c', url: 'https://github.com/c' },
      { login: 'a', url: 'https://github.com/a' },
      { login: 'b', url: 'https://github.com/b' },
    ]);
    expect(fetch.mock.calls[0]![1]).toMatchObject({ headers: { authorization: 'Bearer t0k' } });
    expect(JSON.parse(written!)).toEqual(list);
  });

  test('asks the API once per process', async () => {
    const fetch = vi.fn(async () => Response.json([]));
    vi.stubGlobal('fetch', fetch);
    const get = await load();
    await get();
    await get();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test('sends no authorization without a token', async () => {
    vi.stubEnv('GITHUB_TOKEN', '');
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json([]));
    vi.stubGlobal('fetch', fetch);
    await (
      await load()
    )();
    expect(fetch.mock.calls[0]![1].headers).not.toHaveProperty('authorization');
  });

  test('falls back to the cached list when the API fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 503, statusText: 'Unavailable' })),
    );
    vi.spyOn(fs, 'readFileSync').mockReturnValue('[{"login":"a","url":"u"}]');
    expect(await (await load())()).toEqual([{ login: 'a', url: 'u' }]);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('GitHub API 503 Unavailable'));
  });

  test('returns null when the API fails and the cache is unreadable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('offline'))),
    );
    vi.spyOn(fs, 'readFileSync').mockReturnValue('[{"trunc');
    expect(await (await load())()).toBeNull();
  });

  test('keeps the fetched list when the cache cannot be written', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json([people[0]])),
    );
    vi.spyOn(fs, 'writeFileSync').mockImplementation(() => {
      throw new Error('read-only');
    });
    expect(await (await load())()).toEqual([{ login: 'b', url: 'https://github.com/b' }]);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('could not cache'));
  });
});
