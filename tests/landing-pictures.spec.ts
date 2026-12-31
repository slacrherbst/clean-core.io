import fs from 'fs';
import path from 'path';
import { test, expect } from './helpers/test';
import { ALL_SHOTS, CARD_SHOTS, HERO_SHOTS, PHONE_MEDIA, SHOT_SIZES } from '../lib/landing-shots';
import { checkShots } from '../scripts/landing-shots';

/**
 * The pictures of the product on the landing page (owner decision 30.12.2026, ADR-155; in place of the drawn hero map
 * of ADR-122). In July six step pictures stood on the page long after the screens had changed. So:
 *
 *   1. the files are the ones the capture script wrote from the demo, in the sizes the page reserves, and a new version
 *      whose screens changed needs new ones;
 *   2. nothing moves while they load, and only the first one loads with the page;
 *   3. every picture says in words what is to be seen, opens larger by click and by keyboard, and closes with Escape.
 */

test('the pictures are whole, and as current as the screens they show', async () => {
  expect(await checkShots(), 'take them again: npm run shots').toEqual([]);
});

test('page speed: a picture of the first screen stays small', () => {
  const kb = (f: string) => fs.statSync(path.resolve(__dirname, '../public/screens', f)).size / 1024;
  expect(kb(`${HERO_SHOTS[0].id}.webp`), 'the first picture at 1x').toBeLessThan(40);
  expect(kb(`${HERO_SHOTS[0].id}@2x.webp`), 'the first picture at 2x').toBeLessThan(90);
  expect(kb(`${HERO_SHOTS[0].id}-phone@2x.webp`), 'the first picture on a phone').toBeLessThan(90);
  for (const s of Object.values(CARD_SHOTS)) expect(kb(`${s.id}@2x.webp`), `${s.id} at 2x`).toBeLessThan(80);
});

test('an alt text says what is to be seen, and names no figure of the example', () => {
  for (const s of ALL_SHOTS) {
    expect(s.alt.length, s.id).toBeGreaterThan(50);
    // Figures come from the engine and move with it; a typed one would stay behind.
    expect(s.alt, s.id).not.toMatch(/\d/);
    expect(s.alt, s.id).not.toMatch(/^(screenshot|picture|image) of/i);
  }
});

test('one picture loads at once, the others when they come near', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'load', timeout: 200_000 });
  const pictures = await page.locator('main [data-landing-shot] img').evaluateAll((els) =>
    (els as HTMLImageElement[]).map((el) => ({
      id: el.closest('[data-landing-shot]')!.getAttribute('data-landing-shot'),
      size: el.closest('[data-landing-shot]')!.getAttribute('data-size') as 'card' | 'hero',
      loading: el.loading,
      width: Number(el.getAttribute('width')),
      height: Number(el.getAttribute('height')),
      alt: el.alt,
    })),
  );
  expect(pictures.map((p) => p.id)).toEqual(ALL_SHOTS.map((s) => s.id));
  // Each says which: without the attribute a browser fetches it at once.
  expect(pictures.map((p) => `${p.id} ${p.loading}`)).toEqual(ALL_SHOTS.map((s) => `${s.id} ${s.id === HERO_SHOTS[0].id ? 'eager' : 'lazy'}`));
  for (const p of pictures) {
    expect({ width: p.width, height: p.height }, p.id!).toEqual({ ...SHOT_SIZES[p.size] });
    expect(p.alt).toBe(ALL_SHOTS.find((s) => s.id === p.id)!.alt);
  }
});

test('a picture opens larger by keyboard, and Escape leads back to it', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/', { waitUntil: 'load', timeout: 200_000 });
  const open = page.locator('[data-landing-shot="decide"]');
  await open.scrollIntoViewIfNeeded();
  await open.focus();
  const dialog = page.getByRole('dialog');
  await expect(async () => {
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 60_000 });
  await expect(dialog.locator('img')).toHaveJSProperty('complete', true);
  expect(await dialog.locator('img').evaluate((el) => (el as HTMLImageElement).currentSrc)).toContain('/screens/decide-large');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
});

// Owner, 31.12.2026: the pictures made no sense on a phone. The first one was cut to half a step, the enlarged ones ran
// out of the window. A phone gets pictures taken at its own width, and every width shows its picture whole.
test('the page and the pictures agree on what a phone is', () => {
  const css = fs.readFileSync(path.resolve(__dirname, '../components/landing/landing-393.css'), 'utf8');
  expect(css).toContain(`@media ${PHONE_MEDIA}`);
  expect(SHOT_SIZES.phone.width / SHOT_SIZES.phone.height).toBeCloseTo(9 / 10, 5);
});

for (const width of [360, 390, 600, 768, 1440]) {
  test(`every picture is shown whole, at ${width}px`, async ({ page }) => {
    test.setTimeout(240_000);
    const phone = width <= 560;
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/', { waitUntil: 'load', timeout: 200_000 });
    for (const shot of ALL_SHOTS) {
      const open = page.locator(`[data-landing-shot="${shot.id}"]`);
      if (shot.size === 'hero') {
        await expect(async () => {
          await page.locator('.lp-tabs').getByRole('button', { name: shot.name }).click();
          await expect(open).toBeVisible({ timeout: 1_000 });
        }).toPass({ timeout: 60_000 });
      }
      await open.scrollIntoViewIfNeeded();
      const img = open.locator('img');
      await expect(img).toHaveJSProperty('complete', true);
      const seen = await img.evaluate((el) => {
        const i = el as HTMLImageElement;
        const box = i.getBoundingClientRect();
        const frame = i.closest('button')!.getBoundingClientRect();
        return { src: i.currentSrc, picture: i.naturalWidth / i.naturalHeight, box: box.width / box.height, over: Math.max(box.right - frame.right, box.bottom - frame.bottom) };
      });
      expect(seen.src.includes('-phone'), `${shot.id}: ${seen.src}`).toBe(phone);
      expect(Math.abs(seen.picture / seen.box - 1), `${shot.id} is cropped by its frame`).toBeLessThan(0.02);
      expect(seen.over, `${shot.id} runs out of its frame`).toBeLessThanOrEqual(1);
      if (!phone) continue;
      await open.click();
      const big = page.getByRole('dialog').locator('img');
      await expect(big).toHaveJSProperty('complete', true);
      const large = await big.evaluate((el) => ({ src: (el as HTMLImageElement).currentSrc, beside: el.closest('.lp-bigbody')!.scrollWidth - el.closest('.lp-bigbody')!.clientWidth }));
      expect(large.src).toContain(`/screens/${shot.id}-phone-large`);
      expect(large.beside, `${shot.id} enlarged needs scrolling sideways`).toBe(0);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });
}

for (const width of [1440, 390]) {
  test(`no layout shift while the page and its pictures load, at ${width}px`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number; __shifts: string[] };
      w.__cls = 0;
      w.__shifts = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Array<PerformanceEntry & { value: number; hadRecentInput: boolean; sources?: Array<{ node?: Node }> }>) {
          if (entry.hadRecentInput) continue;
          w.__cls += entry.value;
          for (const s of entry.sources ?? []) w.__shifts.push((s.node as Element | undefined)?.outerHTML?.slice(0, 120) ?? '?');
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    // A first visit fetches the page's font and swaps it in (`display: swap`,
    // app/layout.tsx) — a sub-pixel reflow of all text that belongs to the font,
    // not to the hero. Warm the cache once, then measure the visit.
    await page.goto('/', { waitUntil: 'load', timeout: 150_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.reload({ waitUntil: 'load', timeout: 150_000 });
    // The first picture is there and the header has settled.
    await expect(page.locator(`[data-landing-shot="${HERO_SHOTS[0].id}"] img`)).toHaveJSProperty('complete', true);
    await page.locator('header [data-header-start]').waitFor({ state: 'visible', timeout: 30_000 });
    const { cls, shifts } = await page.evaluate(() => {
      const w = window as unknown as { __cls: number; __shifts: string[] };
      return { cls: w.__cls, shifts: w.__shifts };
    });
    expect(cls, `layout shifted:\n${shifts.join('\n')}`).toBe(0);
  });
}

// Owner, 13.11.2026: the landing speaks to the reader about *their* code — "What
// happens to your code?", never "our code" — in the page, its FAQ (and with it the
// FAQPage JSON-LD and /llms-full.txt), its data module and the words on its pictures.
test('the landing says "your code", never "our code"', () => {
  for (const rel of ['app/page.tsx', 'lib/landing-faq.ts', 'lib/landing-35.ts', 'lib/landing-shots.ts']) {
    const text = fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8');
    expect(text.match(/\bour code\b/gi) ?? [], rel).toEqual([]);
  }
});
