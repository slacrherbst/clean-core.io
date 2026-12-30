import { test, expect, type Page } from './helpers/test';
import { seedStageProject, signInThroughForm } from './helpers/seed-project';
import { adminGetDoc, adminMergeDoc } from './helpers/admin-seed';

/**
 * The controls of the architecture picture on Design's IT view, and the one confirmation.
 *
 * Owner, 02.10.2026 (translated): "the buttons in design don't work properly, ... make sure everything can be navigated
 * cleanly". The zoomed drawing with its full screen is gone since 3.9.3 (DESIGN.md §2.13): the parts of the target are
 * buttons in lanes at the size of the page's text, so there is nothing to zoom. What has to work is held here: every
 * part is reached by pointer and by keyboard, nothing lies over it, the panel names the part picked, and the parts it
 * uses lead on from there.
 *
 *   "when I press confirm target in design, a small dialog box has to open so that I confirm it, otherwise it is easy
 *   to click by mistake"
 *
 * The decision asks first (ADR-145). Cancel and Escape write nothing; only the box's own button records.
 *
 * `DESIGNCTL_SHOTS=<dir>` writes screenshots of the picture and the question at 1440 and 390 px.
 */

const SHOTS = process.env.DESIGNCTL_SHOTS;

const DESIGN_JSON = JSON.stringify({
  projectName: 'Canvas controls fixture',
  architectureOverview: {
    approachDescription: 'Side-by-side CAP service that reads sales orders through released APIs.',
    nodeFramework: 'SAP CAP (Cloud Application Programming model)',
    runtimePlatform: 'SAP BTP (Business Technology Platform)',
  },
  nodeAppBlueprint: { projectStructure: [{ path: 'srv/service.cds', purpose: 'Service' }], apiEndpoints: [] },
  cloudServices: [],
  dataSync: { patternName: 'Released API calls', description: 'Synchronous calls through the destination service.' },
  securityHardening: [],
  roadmap: [],
});

async function openDesign(page: Page, prefix: string, view: 'it' | 'management' = 'it') {
  const seeded = await seedStageProject({ prefix, acceptTerms: true, rich: true });
  await adminMergeDoc('projects', seeded.projectId, { solutionDesign: DESIGN_JSON });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInThroughForm(page, seeded);
  await page.goto(`/project/${seeded.projectId}/design?view=${view}`, { waitUntil: 'domcontentloaded' });
  if (view === 'it') {
    await expect(page.locator('#design-canvas [data-lanes]')).toBeVisible({ timeout: 120_000 });
  } else {
    // ADR-145: Management shows the decided option; the decision itself is recorded on the Decide page.
    await expect(page.locator('[data-design-opening="management"]')).toBeVisible({ timeout: 120_000 });
  }
  return seeded;
}


test('every part of the picture is picked by pointer and keyboard, says what it is, and leads to the parts it uses', async ({ page }) => {
  test.setTimeout(300_000);
  await openDesign(page, 'dctl-lanes');
  const picture = page.locator('#design-canvas [data-lanes]');
  const parts = picture.locator('[data-lane-part]');
  const detail = picture.locator('[data-lane-detail]');
  const count = await parts.count();
  expect(count, 'the picture draws hardly any part').toBeGreaterThan(4);

  for (const width of [1440, 1920, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (let i = 0; i < count; i++) {
      const part = parts.nth(i);
      await part.scrollIntoViewIfNeeded();
      const hit = await part.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return Boolean(top && (top === el || el.contains(top)));
      });
      expect(hit, `part ${i} is covered at ${width}`).toBe(true);
      await part.click();
      await expect(part).toHaveAttribute('aria-pressed', 'true');
      await expect(picture.locator('[data-lane-part][aria-pressed="true"]')).toHaveCount(1);
      await expect(detail).toHaveAttribute('data-lane-detail', (await part.getAttribute('data-lane-part'))!);
      await expect(detail).toContainText('Artefact');
      await expect(detail).toContainText('Open');
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `page scrolls sideways at ${width}`).toBeLessThanOrEqual(0);
    if (SHOTS) await picture.screenshot({ path: `${SHOTS}/design-ctl-lanes-${width}.png` });
  }

  // Keyboard alone, and on from the panel to a part it uses.
  await page.setViewportSize({ width: 1440, height: 900 });
  await parts.first().focus();
  await page.keyboard.press('Tab');
  await expect(parts.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(parts.nth(1)).toHaveAttribute('aria-pressed', 'true');
  const next = detail.locator('.u3-lane-go button').first();
  const name = (await next.innerText()).trim();
  await next.click();
  await expect(detail.locator('h3')).toHaveText(name);

  // The other tools of the view: the document is written again from its fold, the contract opens in its own.
  await page.locator('#design-document > summary').click();
  await expect(page.locator('[data-design-regenerate]')).toBeVisible();
  const contract = page.locator('[data-design-contract]');
  await contract.locator('summary').click();
  await expect(contract).toHaveJSProperty('open', true);
  await expect(contract).toContainText('Rejected: ');
});

test('the one confirmation asks first: Cancel and Escape write nothing, its own button records the decision (ADR-145)', async ({ page }) => {
  test.setTimeout(300_000);
  const seeded = await openDesign(page, 'dctl-confirm', 'management');
  // Design no longer confirms a target: the route is recorded with the decision on the Decide page.
  await expect(page.locator('[data-design-confirm]')).toHaveCount(0);
  await page.goto(`/project/${seeded.projectId}/redesign`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-decide-state="choosing"]')).toBeVisible({ timeout: 120_000 });
  const opener = page.locator('[data-decide-record]');
  const box = page.locator('[data-cc-message-box]');
  // The rich fixture's contract carries a blocking limit: a Rebuild on its route cannot be confirmed, and the button
  // says so before a click instead of offering one the server refuses (decision-blocked).
  await page.locator('[data-decide-option="rebuild"]').click();
  await expect(page.locator('[data-decide-bar-summary]')).toContainText('A limit of the architecture contract blocks a Rebuild on this route', { timeout: 120_000 });
  await expect(opener).toBeDisabled();
  // Retire, with its reason, is recordable.
  await page.locator('[data-decide-option="retire"]').click();
  await page.locator('[data-decide-reason] textarea').fill('The plant that ran it closed; nobody needs the report.');
  await expect(opener).toBeEnabled({ timeout: 120_000 });

  // Small, named, and it lists what is recorded.
  await opener.click();
  await expect(box).toBeVisible();
  await expect(box.getByRole('heading', { name: 'Record: Retire?' })).toBeVisible();
  await expect(box).toContainText('A self-declaration by the signed-in account, not an organisational mandate.');
  await expect(box.locator('[data-decide-dialog-lines]')).toContainText('Retire: nothing is built');
  expect((await box.boundingBox())!.width).toBeLessThanOrEqual(520);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/decide-confirm-1440.png` });

  // Cancel: nothing written, nothing changed.
  await box.getByRole('button', { name: 'Cancel' }).click();
  await expect(box).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect((await adminGetDoc('projects', seeded.projectId))?.approvedByArchitect ?? false).toBe(false);

  // Escape: the same.
  await opener.click();
  await expect(box).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  expect((await adminGetDoc('projects', seeded.projectId))?.approvedByArchitect ?? false).toBe(false);

  // At phone width it is the same small box, inside the screen.
  await page.setViewportSize({ width: 390, height: 844 });
  await opener.scrollIntoViewIfNeeded();
  await opener.click();
  await expect(box).toBeVisible();
  const phone = (await box.boundingBox())!;
  expect(phone.x).toBeGreaterThanOrEqual(0);
  expect(phone.x + phone.width).toBeLessThanOrEqual(390);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/decide-confirm-390.png` });
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 900 });

  // Only the box's own button records, through the one command.
  await opener.click();
  await box.getByRole('button', { name: 'Record the decision', exact: true }).click();
  await expect(page.locator('[data-decide-state="decided"][data-decide-result-option="retire"]')).toBeVisible({ timeout: 60_000 });
  await expect(box).toHaveCount(0);
  const stored = await adminGetDoc('projects', seeded.projectId);
  expect(stored?.approvedByArchitect).toBe(true);
  expect(stored?.targetArchitecture).toBe('retire');
  expect(stored?.architectJustifiedOverride).toBe('The plant that ran it closed; nobody needs the report.');
  expect((stored?.decision as { status?: string } | undefined)?.status).toBe('confirmed');
});
