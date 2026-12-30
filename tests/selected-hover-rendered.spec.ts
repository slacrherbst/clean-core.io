import { test, expect } from './helpers/test';

/**
 * A chosen entry stays readable under the pointer (owner, 30.12.2026: "it gets so light when you press it that you can
 * no longer read it"). The routine list drew the light hover ground under the white text of the chosen routine. Every
 * chosen control of the screen kit on every demo page, which draws the product's own views, is hovered here, and each of
 * its texts must keep a contrast of 4.5 to the ground it stands on.
 */
const PAGES = ['analyze', 'analyze?view=it', 'analyze?view=management', 'redesign', 'tco', 'design', 'design?view=it', 'design?view=management', 'transformation', 'documentation', 'documentation/requirements', 'testing', 'delivery'];
const CHOSEN = "main :is(button, a, [role='radio'], [role='tab']):is([aria-current]:not([aria-current='false']), [aria-pressed='true'], [aria-checked='true'], [aria-selected='true'])";

test('every chosen control of the demo pages stays readable while the pointer is on it', async ({ page }) => {
  test.setTimeout(600_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  const bad: string[] = [];
  let seen = 0;
  let routines = 0;
  for (const at of PAGES) {
    await page.goto(`/demo/${at}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main h1, main h2').first()).toBeVisible({ timeout: 120_000 });
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => undefined);
    const chosen = page.locator(CHOSEN);
    for (let i = 0; i < (await chosen.count()); i += 1) {
      const el = chosen.nth(i);
      if (!(await el.isVisible())) continue;
      await el.scrollIntoViewIfNeeded();
      await el.hover({ force: true, timeout: 10_000 });
      await page.waitForTimeout(250);
      const read = await el.evaluate((node) => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        const rgba = (css: string) => {
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = css;
          ctx.fillRect(0, 0, 1, 1);
          const d = ctx.getImageData(0, 0, 1, 1).data;
          return [d[0], d[1], d[2], d[3] / 255];
        };
        const over = (top: number[], under: number[]) => [0, 1, 2].map((k) => top[k] * top[3] + under[k] * (1 - top[3])).concat(1);
        const lum = (c: number[]) => {
          const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const ground = (n: Element | null): number[] => {
          const stack: number[][] = [];
          for (let e = n; e; e = e.parentElement) {
            const c = rgba(getComputedStyle(e).backgroundColor);
            if (c[3] > 0) stack.push(c);
            if (c[3] === 1) break;
          }
          return stack.reverse().reduce((under, c) => over(c, under), [255, 255, 255, 1]);
        };
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        let worst = { ratio: 21, text: '' };
        for (let t = walker.nextNode(); t; t = walker.nextNode()) {
          const p = t.parentElement!;
          const box = p.getBoundingClientRect();
          if (!t.textContent!.trim() || box.width < 2 || getComputedStyle(p).visibility === 'hidden') continue;
          const bg = ground(p);
          const [a, b] = [lum(over(rgba(getComputedStyle(p).color), bg)), lum(bg)].sort((x, y) => y - x);
          const ratio = (a + 0.05) / (b + 0.05);
          if (ratio < worst.ratio) worst = { ratio, text: t.textContent!.trim().slice(0, 40) };
        }
        return { ...worst, hovered: node.matches(':hover'), routine: Boolean(node.closest('.u3-rt')) };
      });
      if (!read.hovered) continue;
      seen += 1;
      if (read.routine) routines += 1;
      if (read.ratio < 4.5) bad.push(`/demo/${at}: "${read.text}" ${read.ratio.toFixed(2)}`);
    }
  }
  expect(bad, 'unreadable while the pointer is on it').toEqual([]);
  // Not vacuous: the routine list the owner saw, and the chosen entries of the other pages.
  expect(routines).toBeGreaterThan(0);
  expect(seen).toBeGreaterThan(20);
});
