import type { Page } from '@playwright/test';

/**
 * Opens the fold(s) of the screen kit (`components/ui393/Fold.tsx`, a `<details>`) that hold an element, as a reader does
 * by clicking their lines. Since 3.9.3 (ADR-153) Analyze says its answers first and keeps the lists behind them folded:
 * a spec about such a list opens it, then reads it. Waits for the element to be in the document.
 */
export async function openFold(page: Page, selector: string, timeout = 60_000): Promise<void> {
  const held = page.locator(selector).first();
  await held.waitFor({ state: 'attached', timeout });
  await held.evaluate((el) => {
    for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true;
  });
}
