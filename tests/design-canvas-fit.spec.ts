import { test, expect, type Page } from './helpers/test';
import path from 'path';
import { seedStageProject, signInThroughForm } from './helpers/seed-project';

/**
 * The Design screens keep the page's proportions at every width.
 *
 * Owner, 02.10.2026, on a ~3400 px window (translated): "the sizes/proportions are not right here at all". The drawing
 * of that time scaled with the window: box titles near 30 px beside a 15 px page. The picture of the target is built
 * of the page's own text since 3.9.3 (DESIGN.md §2.13), so this holds on every width: its names stay between the
 * 11 px floor and 20 px, the panel stands beside it from 1100 px on, the page's first action is on screen on arrival
 * and nothing covers it, and nothing scrolls sideways.
 *
 * `DESIGNFIT_SHOTS=<dir>` writes a screenshot per width, for looking at.
 */

const MAX_LABEL_PX = 20;
const MIN_LABEL_PX = 11;
const SHOTS = process.env.DESIGNFIT_SHOTS;

const WIDTHS: [number, number][] = [
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1280, 800],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
  [3400, 1440],
];

async function noSidewaysScroll(page: Page, what: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect.soft(overflow, `sideways scroll: ${what}`).toBeLessThanOrEqual(0);
}

async function expectPictureFits(page: Page, name: string) {
  for (const [w, h] of WIDTHS) {
    await page.setViewportSize({ width: w, height: h });
    // Let the resize settle before measuring.
    await page.waitForTimeout(300);
    const m = await page.locator('#design-canvas [data-lanes]').evaluate((root) => {
      const sizes = [...root.querySelectorAll<HTMLElement>('*')]
        .filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim()))
        .map((e) => parseFloat(getComputedStyle(e).fontSize));
      const box = root.getBoundingClientRect();
      const lanes = root.querySelector('[data-lane-part]')!.closest('[role="group"]')!.getBoundingClientRect();
      const panel = root.querySelector('[data-lane-detail]')!.getBoundingClientRect();
      const cut = [...root.querySelectorAll<HTMLElement>('[data-lane-part]')].filter((e) => e.scrollWidth > e.clientWidth + 1).length;
      return { max: Math.max(...sizes), min: Math.min(...sizes), cut, inside: panel.right <= box.right + 1 && lanes.left >= box.left - 1, beside: panel.left >= lanes.right - 1, panel: panel.width };
    });
    expect.soft(m.max, `largest name at ${w} px (${name})`).toBeLessThanOrEqual(MAX_LABEL_PX);
    expect.soft(m.min, `smallest name at ${w} px (${name})`).toBeGreaterThanOrEqual(MIN_LABEL_PX);
    expect.soft(m.cut, `parts whose name is cut at ${w} px (${name})`).toBe(0);
    expect.soft(m.inside, `the picture leaves its card at ${w} px (${name})`).toBe(true);
    if (w >= 1100) {
      expect.soft(m.beside, `the panel stands beside the lanes at ${w} px (${name})`).toBe(true);
      expect.soft(m.panel, `the panel is squeezed at ${w} px (${name})`).toBeGreaterThanOrEqual(280);
    }
    await noSidewaysScroll(page, `IT at ${w} px (${name})`);
    if (SHOTS) {
      await page.locator('#design-canvas').evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await page.screenshot({ path: path.join(SHOTS, `designfit-${name}-${w}.png`) });
    }
  }
}

/** Management's one action, the way to the decision, at every width: on the first screen, and nothing covers it. */
async function expectActionFits(page: Page, name: string) {
  const action = page.locator('[data-design-opening="management"] [data-design-decide]');
  for (const [w, h] of WIDTHS) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(300);
    await page.evaluate(() => window.scrollTo(0, 0));
    const box = (await action.boundingBox())!;
    expect.soft(box.y + box.height, `the action is below the fold at ${w} px (${name})`).toBeLessThanOrEqual(h);
    expect.soft(box.x + box.width).toBeLessThanOrEqual(w);
    const onTop = await action.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return hit === el || el.contains(hit);
    });
    expect.soft(onTop, `something covers the action at ${w} px (${name})`).toBe(true);
    await noSidewaysScroll(page, `Management at ${w} px (${name})`);
  }
}

test.describe('the Design screens keep their proportions', () => {
  test('a signed-in project, from phone to a 3400 px window', async ({ page }) => {
    test.setTimeout(300_000);
    const seeded = await seedStageProject({ prefix: 'designfit', acceptTerms: true });
    await signInThroughForm(page, seeded);
    await page.goto(`/project/${seeded.projectId}/design?view=it`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#design-canvas [data-lanes]')).toBeVisible({ timeout: 120_000 });
    await expectPictureFits(page, 'project');

    await page.goto(`/project/${seeded.projectId}/design?view=management`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-design-opening="management"] [data-design-decide]')).toBeVisible({ timeout: 120_000 });
    await expectActionFits(page, 'project');
  });

  test('the demo, which draws the same screens', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/demo/design?view=it', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-demo-ready="true"]')).toBeAttached({ timeout: 60_000 });
    await expectPictureFits(page, 'demo');

    await page.goto('/demo/design?view=management', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-demo-ready="true"]')).toBeAttached({ timeout: 60_000 });
    await expectActionFits(page, 'demo');
  });
});
