import { expect, type Page } from '@playwright/test';
import { optionCost, proposeEffort, proposeMaintenanceBaseline, type CostAssumptions } from '../../lib/cost-assumptions';
import { initialCostAssumptions } from '../../lib/cost-options';
import { effectiveAssumptions, saysEconomics } from '../../lib/economics-view';
import { formatMoney, formatMoneyRangeOutward, roundSignificant } from '../../lib/format';

/** The typical figures for a program of this size and score, with what a reader stated on top. */
export function economicsFigures(loc: number, score: number | null, stated: Partial<CostAssumptions> = {}): CostAssumptions {
  return { ...effectiveAssumptions(initialCostAssumptions(), { effort: proposeEffort(loc), baseline: proposeMaintenanceBaseline(loc, score) }), ...stated };
}

/** Every amount on the page is the cost model's own total for these figures, and every limit is the one they give. */
export async function expectEconomicsAmounts(page: Page, a: CostAssumptions): Promise<void> {
  const amounts: string[] = [];
  for (const o of a.options.filter((x) => x.kind !== 'keyuser')) {
    const total = optionCost(a, o).total!;
    const amount = total.high - total.low < 1 ? `About ${formatMoney(roundSignificant(total.low, 0), a.currency)}` : formatMoneyRangeOutward(total, a.currency)!;
    expect(amount, o.id).toMatch(/[1-9]/);
    amounts.push(amount);
    await expect(page.locator(`[data-economics-cost="${o.id}"]`), `the amount of ${o.id}`).toContainText(amount);
  }
  // The picture says the same amounts for the same year.
  const picture = (await page.locator('.u3-money svg[role="img"]').first().getAttribute('aria-label')) ?? '';
  for (const amount of amounts) expect(picture.toLowerCase(), 'the picture').toContain(amount.toLowerCase());
  const firm = saysEconomics(a, Math.max(10, Math.ceil(a.horizonYears ?? 0))).firm;
  for (const r of firm) await expect(page.locator(`[data-economics-limit="${r.key}"]`), `the limit of ${r.key}`).toContainText(`${r.strong} ${r.rest}`);
  await expect(page.locator('[data-economics-limit]')).toHaveCount(firm.length);
}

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
