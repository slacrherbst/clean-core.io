import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from './helpers/test';
import { DEMO_END_ROUTE, DEMO_GUIDE, DEMO_STEPS, demoShareHref, demoStepHref, guidePlaceOf, hrefOfOldFragment, withGuidePlace } from '../lib/demo-guide';
import { demoGuideFacts } from '../lib/demo-guide-facts';

/**
 * The guide through the public demo (3.9.3, ADR-154): seven steps over the product's own pages, a bar at the foot that
 * covers nothing, the place in the address and nothing in the browser's storage, and one answer to everything that
 * needs an account. The first half is pure; the second opens the pages.
 */
const ROOT = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test.describe('the addresses', () => {
  test('seven steps, in the order of the tool bar, each on a page of the demo', () => {
    expect(DEMO_STEPS).toBe(7);
    const order = ['/demo/analyze', '/demo/redesign', '/demo/transformation', '/demo/delivery'];
    expect([...new Set(DEMO_GUIDE.map((s) => s.path))]).toEqual(order);
    for (const s of DEMO_GUIDE) {
      const own = `app/(app)${s.path}/page.tsx`;
      expect(fs.existsSync(path.join(ROOT, own)) || fs.existsSync(path.join(ROOT, 'app/(app)/demo/[stage]/page.tsx')), s.path).toBe(true);
    }
  });

  test('the place is read from the address and written into it, beside the view and the fragment', () => {
    expect(guidePlaceOf('?view=it&step=4')).toEqual({ step: 4, running: true });
    expect(guidePlaceOf('?at=4')).toEqual({ step: 4, running: false });
    for (const wrong of ['', '?step=0', '?step=8', '?step=x', '?step=99']) expect(guidePlaceOf(wrong), wrong).toBeNull();
    expect(withGuidePlace('/demo/analyze?view=it&step=4#the-score', { step: 4, running: false })).toBe('/demo/analyze?view=it&at=4#the-score');
    expect(withGuidePlace('/demo/tco?at=2', null)).toBe('/demo/tco');
    expect(demoStepHref(4)).toBe('/demo/analyze?view=it&step=4');
    expect(demoShareHref(6)).toBe('https://clean-core.io/demo?step=6');
  });

  test('every link of the demo before 3.9.3 leads to what shows the same now', () => {
    for (let n = 1; n <= 10; n++) expect(hrefOfOldFragment(`#step=${n}`), `#step=${n}`).toMatch(/^\/demo\//);
    expect(hrefOfOldFragment('#step=4&lens=it')).toBe(demoStepHref(3));
    expect(hrefOfOldFragment('#step=end')).toBe(DEMO_END_ROUTE);
    expect(hrefOfOldFragment('#the-score')).toBeNull();
  });

  test('a copied step that stands on another page than Analyze is redirected by the server, step for step', () => {
    const pairs = /\.\.\.(\[\[.*?\]\])\.map\(\(\[step, page\]\)/.exec(read('next.config.mjs'))![1];
    const rules = JSON.parse(pairs.replace(/'/g, '"')) as [string, string][];
    const elsewhere = DEMO_GUIDE.map((s, i) => ({ s, n: i + 1 })).filter(({ s }) => s.path !== '/demo/analyze');
    expect(rules.map(([step, page]) => [step, `/demo/${page}`])).toEqual(elsewhere.map(({ s, n }) => [String(n), s.path]));
  });

  test('what a step says of the example comes from its run', () => {
    const facts = demoGuideFacts();
    expect(DEMO_GUIDE[0].text(facts)).toContain(`${facts.lines} lines`);
    expect(DEMO_GUIDE[3].text(facts)).toContain(`${facts.score} of 100`);
    expect(read('lib/demo-guide.ts')).not.toMatch(/\b(552|553|38) (lines|of 100)/);
  });
});

test('no part of the demo writes to the browser', () => {
  const files = ['lib/demo-guide.ts', 'components/ui393/TourBar.tsx'];
  const walk = (rel: string) => {
    for (const e of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
      if (e.isDirectory()) walk(`${rel}/${e.name}`);
      else if (/\.tsx?$/.test(e.name)) files.push(`${rel}/${e.name}`);
    }
  };
  walk('components/demo');
  walk('app/(app)/demo');
  expect(files.length).toBeGreaterThan(10);
  for (const f of files) expect(read(f), f).not.toMatch(/\b(localStorage|sessionStorage|document\.cookie|indexedDB)\b/);
});

/* ------------------------------------------------------------------ rendered */

const stored = (page: Page) => page.evaluate(() => [...Object.keys(window.localStorage), ...Object.keys(window.sessionStorage)]);
const bar = (page: Page, n?: number) => page.locator(n ? `[data-demo-guide="${n}"]` : '[data-demo-guide]');

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`${width} px: the whole walk, nothing covered, nothing stored, and the end`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width, height });
    // Every address the walk passes: a step just opened was once taken back to the one before.
    const steps: number[] = [];
    page.on('framenavigated', (frame) => {
      const at = Number(new URL(frame.url()).searchParams.get('step') ?? 0);
      if (frame === page.mainFrame() && at) steps.push(at);
    });
    await page.goto('/demo', { waitUntil: 'load' });
    for (let n = 1; n <= DEMO_STEPS; n++) {
      await expect(bar(page, n)).toBeVisible({ timeout: 90_000 });
      await expect(bar(page)).toHaveCount(1);
      await expect(bar(page)).toContainText(DEMO_GUIDE[n - 1].title);
      // What the step shows stands between the pinned head and the bar.
      await expect
        .poll(
          () =>
            page.evaluate((selector) => {
              const el = document.querySelector(selector);
              const foot = document.querySelector('[data-demo-guide]')?.getBoundingClientRect().top ?? 0;
              const pin = document.querySelector('[data-stage-head-pin]')?.getBoundingClientRect().bottom ?? 0;
              if (!el) return 'missing';
              const r = el.getBoundingClientRect();
              // All of it, where it fits between the two; a taller one from its start, over at least half of that room.
              // The guide leaves 14 px of it free under the head.
              const room = foot - pin - 14;
              const seen = r.height <= room ? r.bottom <= foot : foot - r.top >= room / 2;
              return r.height > 0 && r.top >= pin && seen ? 'seen' : `${Math.round(r.top)} to ${Math.round(r.bottom)}, head ${Math.round(pin)}, bar ${Math.round(foot)}`;
            }, DEMO_GUIDE[n - 1].target),
          { timeout: 60_000, message: `step ${n} shows its target` },
        )
        .toBe('seen');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `step ${n} is wider than the window`).toBeLessThanOrEqual(0);
      await bar(page).locator('[data-demo-guide-next]').click();
    }
    await expect(page).toHaveURL(new RegExp(`${DEMO_END_ROUTE}$`));
    await expect(page.locator('[data-demo-end-signup]')).toHaveAttribute('href', /auth=signup&next=/);
    await expect(bar(page)).toHaveCount(0);
    expect(steps.length).toBeGreaterThanOrEqual(DEMO_STEPS - 1);
    expect(steps, 'the walk went back by itself').toEqual([...steps].sort((x, y) => x - y));
    expect(await stored(page)).toEqual([]);
  });
}

test('the last line of a page stands above the bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/demo?step=1', { waitUntil: 'load' });
  await expect(bar(page, 1)).toBeVisible({ timeout: 90_000 });
  // The room under the page is the bar's measured height, set once the page is alive.
  await expect
    .poll(() =>
      page.evaluate(() => {
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' });
        const foot = document.querySelector('footer')!.getBoundingClientRect().bottom;
        return document.querySelector('[data-demo-guide]')!.getBoundingClientRect().top - foot;
      }), { timeout: 60_000 })
    .toBeGreaterThanOrEqual(0);
});

test('left and resumed: the place stays in the address across the tools', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/demo/analyze?view=it&step=4', { waitUntil: 'load' });
  await expect(bar(page, 4)).toBeVisible({ timeout: 90_000 });
  await page.locator('[data-demo-guide-leave]').click();
  await expect(bar(page)).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get('at')).toBe('4');
  await page.locator('a[data-workspace-tool="tco"]').first().click();
  await page.waitForURL(/\/demo\/tco\?.*at=4/, { timeout: 90_000 });
  await page.locator('[data-demo-guide-open="4"]').click();
  await expect(bar(page, 4)).toBeVisible({ timeout: 90_000 });
  expect(new URL(page.url()).pathname).toBe('/demo/analyze');
  expect(await stored(page)).toEqual([]);
});

test('an old link and a copied step open where they point', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/demo#step=6', { waitUntil: 'load' });
  await page.waitForURL(/\/demo\/analyze\?view=it&step=4/, { timeout: 90_000 });
  await page.goto('/demo?step=5', { waitUntil: 'load' });
  expect(new URL(page.url()).pathname).toBe('/demo/redesign');
  await expect(bar(page, 5)).toBeVisible({ timeout: 90_000 });
});

test('"Copy link" copies the address of the step on screen, and Back goes one step back', async ({ page, context }) => {
  test.setTimeout(240_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/demo?step=5', { waitUntil: 'load' });
  for (const n of [5, 4]) {
    await expect(bar(page, n)).toBeVisible({ timeout: 90_000 });
    await expect.poll(() => new URL(page.url()).searchParams.get('step')).toBe(String(n));
    await page.locator('[data-demo-guide-copy]').click();
    await expect(page.locator('[data-demo-guide-copy]')).toHaveText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`https://clean-core.io/demo?step=${n}`);
    if (n === 5) await page.locator('[data-demo-guide-back]').click();
  }
});

test('what needs an account carries a lock and gets one answer', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/demo/transformation', { waitUntil: 'load' });
  await expect(page.locator('[data-demo-ready="true"]')).toBeAttached({ timeout: 90_000 });
  const locked = page.locator('[data-u3-held]:visible').first();
  await expect(locked.locator('.u3-lock')).toBeVisible();
  await locked.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Sign in to do this');
  await expect(dialog.getByRole('link').first()).toHaveAttribute('href', /auth=sign(up|in)&next=%2Fdashboard/);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('a phone: the map never paints over the bar', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/demo?step=2', { waitUntil: 'load' });
  const logo = page.locator('[data-analyze-map] .bjs-powered-by').first();
  await expect(logo).toBeAttached({ timeout: 90_000 });
  await expect(bar(page, 2)).toBeVisible();
  // The library's own logo is brought behind the bar; what the reader meets there is the bar.
  const top = await logo.evaluate((el) => {
    const foot = document.querySelector('[data-demo-guide]')!.getBoundingClientRect();
    window.scrollBy({ top: el.getBoundingClientRect().top - foot.top - 40, behavior: 'instant' });
    const r = el.getBoundingClientRect();
    return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('[data-demo-guide]');
  });
  expect(top).toBe(true);
});
