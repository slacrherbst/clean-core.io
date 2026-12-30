import { test, expect } from './helpers/test';

/**
 * ADR-127 in a browser, on the public demo (`/demo/documentation`, no account): the one page in the order of the Word
 * file, Figure 1 with its steps, a step open in place, the search, the SAP names, no view switch and no input beyond
 * those two, and the length budget: 6,867 px measured on 30.12.2026. Needs the dev or production server
 * (playwright.config.ts).
 */

test.describe('Documentation v2 on the demo', () => {
  test('desktop: the opening, the contents, Figure 1, a step in place — one page, no switch, nothing to fill in', async ({ page }) => {
    test.setTimeout(180 * 1000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/demo/documentation', { waitUntil: 'domcontentloaded' });
    const onePage = page.locator('[data-documentation-view]');
    await expect(onePage).toBeVisible({ timeout: 90000 });
    // Alive, so a click is heard.
    await expect(page.locator('[data-demo-ready="true"]').first()).toBeAttached({ timeout: 90000 });

    await expect(page.locator('[data-stage-head-end] [role="radiogroup"]')).toHaveCount(0);

    // The opening says what is in it; chapter 1 answers in short.
    await expect(page.locator('[data-doc-opening]')).toBeVisible();
    await expect(page.locator('[data-doc-answer-facts]')).toBeVisible();

    // The opening stands in the first screen, and the short answer begins there.
    const at = async (sel: string) => (await page.locator(sel).boundingBox())!;
    const opening = await at('[data-doc-opening]');
    expect(opening.y + opening.height, 'the opening fits the first screen').toBeLessThanOrEqual(600);
    expect((await at('[data-doc-chapter="short"]')).y, 'chapter 1 begins in the first screen').toBeLessThanOrEqual(900);

    // Chapters in the order of the contents.
    const order = await page.locator('[data-doc-chapter]').evaluateAll((els) => els.map((e) => e.getAttribute('data-doc-chapter')));
    expect(order).toEqual(['short', 'process', 'rules', 'stops', 'changes', 'roles', 'questions', 'appendix']);

    // Figure 1: a step on the figure opens it in the list, and closes there again.
    const step = page.locator('[data-doc-figure-step]').first();
    await expect(step).toBeVisible();
    await step.click();
    const first = page.locator('[data-doc-step="1"]');
    await expect(first).toHaveJSProperty('open', true);
    await first.locator('summary').click();
    await expect(first).toHaveJSProperty('open', false);

    // The technical names stay away until they are asked for.
    await expect(page.getByText('ZMM_PO_APPR', { exact: true }).first()).toBeHidden();
    await page.locator('[data-doc-names]').check();
    await expect(page.locator('#doc-changes').getByText('ZMM_PO_APPR', { exact: true }).first()).toBeVisible();

    // No input, no map editor, no dead end.
    await expect(onePage.locator('input:not([data-doc-find]):not([data-doc-names]), textarea, select')).toHaveCount(0);
    await expect(page.locator('[data-process-map-canvas], [data-raci-edit]')).toHaveCount(0);
    await expect(page.getByText('Nothing more to write')).toHaveCount(0);

    // L3: the page body's length at 1440 px, logged for the release record.
    const height = (await onePage.boundingBox())!.height;
    console.log(`[documentation-v2] demo page body at 1440 px: ${Math.round(height)} px`);
    expect(height, 'the page body grew past the mock-up').toBeLessThanOrEqual(7800);

    // Every format needs an account: the click says so, and no file is made.
    const downloads: string[] = [];
    page.on('download', (d) => downloads.push(d.suggestedFilename()));
    const exports = page.locator('[data-documentation-exports]');
    for (const format of ['docx', 'html', 'print', 'md', 'bpmn']) {
      await exports.locator(`[data-format="${format}"]`).click();
      const make = exports.locator('[data-cc-button="primary"]');
      await expect(make, format).toHaveAttribute('data-u3-held', '');
      await make.click();
      await expect(page.getByRole('dialog'), format).toContainText('Sign in to do this');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    expect(downloads, 'the demo made a file').toEqual([]);
  });

  test('phone: the steps read as a list, no sideways scroll', async ({ page }) => {
    test.setTimeout(180 * 1000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/demo/documentation', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-documentation-view]')).toBeVisible({ timeout: 90000 });
    await expect(page.locator('[data-doc-figure-phone]')).toBeVisible();
    await expect(page.locator('[data-doc-step]').first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
