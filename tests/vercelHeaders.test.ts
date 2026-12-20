import { describe, expect, test } from 'bun:test';

describe('vercel security headers', () => {
  test('only content-hashed Vite outputs receive immutable caching', async () => {
    const config = await Bun.file('vercel.json').json();
    const rule = config.headers.find((rule: { headers: { value: string }[] }) =>
      rule.headers.some(({ value }) => value.includes('immutable'))
    );
    const pattern = new RegExp('^' + rule.source + '$');
    for (const path of ['campaign-DOiqGGoq.json', 'C7rIA8YQ.js', 'index-BIng8LGx.css', 'GameScene-kDDdhBxd.js'])
      expect('/assets/' + path).toMatch(pattern);
    for (const path of ['/', '/index.html', '/assets/index.js', '/assets/hd/1-0.webp', '/assets/music/theme.mp3'])
      expect(path).not.toMatch(pattern);
    for await (const path of new Bun.Glob('**/*').scan('public')) expect('/' + path).not.toMatch(pattern);
  });

  test('declares the production header set', async () => {
    const config = (await Bun.file('vercel.json').json()) as {
      headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };
    const headerNames = new Set(config.headers?.flatMap((entry) => entry.headers.map((header) => header.key)));

    expect(headerNames.has('Content-Security-Policy')).toBe(true);
    expect(headerNames.has('X-Content-Type-Options')).toBe(true);
    expect(headerNames.has('Referrer-Policy')).toBe(true);
    expect(headerNames.has('Permissions-Policy')).toBe(true);
    expect(headerNames.has('X-Frame-Options')).toBe(true);
  });
});
