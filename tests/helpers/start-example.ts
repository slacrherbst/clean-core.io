import { expect, type Page } from '@playwright/test';

/**
 * Starts an example the way a reader does (3.9.3). My workspace of a new account offers three with a start of their own;
 * every other example is taken on "Add a program" and started by that page's one start button.
 * Expects the page to stand on either of the two. `before` runs right before the click that starts it.
 */
export async function startExampleAsReader(page: Page, name: string, before?: () => Promise<void>): Promise<void> {
  const direct = page.locator(`[data-home-first-view] [data-example-start="${name}"]`).first();
  if (await direct.isVisible().catch(() => false)) {
    await before?.();
    await direct.click({ timeout: 60000 });
    return;
  }
  const all = page.locator('[data-home-first-view] [data-home-more-examples]');
  if (await all.isVisible().catch(() => false)) await all.click({ timeout: 60000 });
  await takeExample(page, name);
  await before?.();
  await page.locator('[data-own-code-start]').click({ timeout: 60000 });
}

/** On "Add a program": the examples as the source, and one of them taken. Nothing starts yet. */
export async function takeExample(page: Page, name: string): Promise<void> {
  await expect(page.locator('[data-cc-new-project]')).toBeVisible({ timeout: 90000 });
  await page.locator('[data-start-choice="example"]').click();
  await page.locator(`[data-new-project-examples] [data-example-take="${name}"]`).click({ timeout: 60000 });
  await expect(page.locator(`[data-example-take="${name}"]`)).toHaveAttribute('data-taken', 'true', { timeout: 30000 });
  await expect(page.locator('[data-own-code-start]')).toBeEnabled({ timeout: 30000 });
}
