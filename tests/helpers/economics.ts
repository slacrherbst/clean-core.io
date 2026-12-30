import { expect, type Page } from '@playwright/test';

/**
 * Economics keeps its exact fields in the fold "Change the effort in days" (3.9.3): the days of every way and the exact
 * prices. The fields stay in the page while it is closed, so a spec that counts them counts what the page renders; these
 * helpers open the fold before a spec types into a field, the way a reader would.
 */
export async function revealEconomicsField(page: Page, selector: string) {
  const field = page.locator(selector).first();
  await field.waitFor({ state: 'attached', timeout: 30000 });
  const folds = page.locator('details').filter({ has: page.locator(selector) });
  // Clicked again while it is still closed: a click before hydration is lost.
  await expect(async () => {
    const n = await folds.count();
    for (let i = 0; i < n; i += 1) {
      const fold = folds.nth(i);
      if ((await fold.getAttribute('open')) === null) await fold.locator('summary').first().click();
    }
    await expect(field).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
}

/** Open what is around the field, fill it and leave it, as a reader does; a list is picked from. */
export async function fillEconomics(page: Page, selector: string, value: string) {
  await revealEconomicsField(page, selector);
  const field = page.locator(selector).first();
  if ((await field.evaluate((el) => el.tagName)) === 'SELECT') {
    // A code the list does not offer goes through its last entry, "Other currency…", as a reader would.
    if ((await field.locator(`option[value="${value}"]`).count()) === 0) {
      await field.selectOption('other');
      await page.locator(`${selector.replace(/"\]$/, '-other"]')}`).fill(value);
      return;
    }
    await field.selectOption(value);
  }
  else await field.fill(value);
  await field.blur();
}
