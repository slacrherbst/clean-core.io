import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';

/** What the deploy uploads (`.gcloudignore`), and the headers and image route next.config.mjs sets. Server-free. */
const rules = (file: string) => readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && (!l.startsWith('#') || l.startsWith('#!include:')));

test('the upload leaves out what git leaves out and the deploy job\'s own sign-in file, and nothing the build needs', () => {
  expect(rules('.gcloudignore')).toEqual(['.gcloudignore', '.git', '.gitignore', '#!include:.gitignore', 'gha-creds-*.json']);
  expect(rules('.gitignore')).toContain('gha-creds-*.json');
});

test('the image optimiser is off, and nothing uses it', async () => {
  const config = ((await import('../next.config.mjs')) as unknown as { default: { images: unknown } }).default;
  expect(config.images).toEqual({ unoptimized: true });
});

test('pages carry an opener policy that keeps the sign-in window working; API answers carry none', async () => {
  const config = ((await import('../next.config.mjs')) as unknown as { default: { headers: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]> } }).default;
  const opener = (await config.headers()).filter((e) => e.headers.some((h) => h.key === 'Cross-Origin-Opener-Policy'));
  expect(opener).toHaveLength(1);
  expect(opener[0].headers).toEqual([{ key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' }]);
  const match = getPathMatch(opener[0].source);
  for (const page of ['/', '/login', '/dashboard', '/project/p1/analyze']) expect(match(page), page).not.toBe(false);
  for (const api of ['/api/auth/jira/callback', '/api/gemini']) expect(match(api), api).toBe(false);
});
