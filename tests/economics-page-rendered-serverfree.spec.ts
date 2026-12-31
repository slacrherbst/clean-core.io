import fs from 'fs';
import path from 'path';
import { test, expect, type Page } from './helpers/test';
import { openUi, sideways } from './helpers/ui393-harness';
import { economicsFigures, expectEconomicsAmounts } from './helpers/economics';
import { buildDemoWorkspace } from '../lib/demo-workspace';
import { economicsWhereNext } from '../lib/next-step-rule';
import { economicsPlanOf } from '../lib/economics-plan';

/**
 * Economics (3.9.3, mock-up `economics.html`) rendered without a server: the demo's page as it ships, and the shared
 * view as an invited person and a program without lines get it. Typical figures price every way from the first look and
 * say that they are typical; the first figure a person changes is theirs, and one click brings the typical ones back.
 */
const SHOTS = path.resolve(__dirname, '..', 'test-results', 'economics-page');
const WIDTHS = [390, 768, 1024, 1440] as const;

const DEMO = `import { createRoot } from 'react-dom/client';
import DemoEconomics from './components/economics/DemoEconomics';
createRoot(document.getElementById('page')!).render(<DemoEconomics {...(window as any).__DATA__} />);`;
const VIEW = `import React from 'react';
import { createRoot } from 'react-dom/client';
import StageFrame from './components/StageFrame';
import EconomicsView from './components/economics/EconomicsView';
import { initialCostAssumptions } from './lib/cost-options';
import { proposeEffort, proposeMaintenanceBaseline } from './lib/cost-assumptions';
const d = (window as any).__DATA__;
function App() {
  const [a, set] = React.useState(initialCostAssumptions());
  return <StageFrame stage="tco"><EconomicsView {...d} assumptions={a} onChange={(n) => set(n.assumptions)} onReset={() => set(initialCostAssumptions())}
    proposalsFor={(l) => ({ effort: proposeEffort(l), baseline: l === null ? null : proposeMaintenanceBaseline(l, d.score) })} /></StageFrame>;
}
createRoot(document.getElementById('page')!).render(<App />);`;

const openDemo = (page: Page, width = 1440) =>
  openUi(page, { name: 'economics-demo', entry: DEMO, pathname: '/demo/tco', width, props: { title: 'Demo', programName: 'Emergency purchase approval', rail: buildDemoWorkspace().demo.rail, source: 'REPORT z.\n'.repeat(552), loc: 552, score: 40, route: 'In-App (ABAP Cloud)', missingFiles: { count: 2, lines: [363, 396] } } });
const base = {
  programName: 'Emergency purchase approval',
  loc: 552,
  sourceLoc: 552,
  missingFiles: { count: 0, lines: [] },
  score: 40,
  scoreStale: false,
  route: null,
  editable: true,
  saved: 'Stored with the project.',
  plan: economicsPlanOf(null),
  decideHref: '/project/p/redesign',
  designHref: '/project/p/design',
  chosen: null,
  whereNext: economicsWhereNext(null),
};
const openView = (page: Page, over: object, width = 1440) => openUi(page, { name: 'economics-view', entry: VIEW, pathname: '/project/p/tco', width, props: { ...base, ...over } });

test.describe('Economics, rendered', () => {
  test.beforeAll(() => fs.mkdirSync(SHOTS, { recursive: true }));

  for (const width of WIDTHS)
    test(`the demo at ${width}: every way priced with typical figures, nothing wider than the screen`, async ({ page }) => {
      await openDemo(page, width);
      await expect(page.locator('h1')).toHaveText('What does each way cost over the years?');
      await expect(page.locator('[data-economics-page]')).toHaveAttribute('data-economics-page', 'priced');
      await expect(page.locator('[data-economics-page]')).toHaveAttribute('data-economics-typical', 'all');
      await expect(page.locator('[data-economics-cost]')).toHaveCount(4);
      await expectEconomicsAmounts(page, economicsFigures(552, 40));
      await expect(page.locator('[data-economics-figure-state="typical"]')).toHaveCount(4);
      expect(await sideways(page)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: path.join(SHOTS, `demo-${width}.png`), fullPage: true });
    });

  test('a figure that is moved is the reader’s, moves every amount, and one click brings the typical ones back', async ({ page }) => {
    await openDemo(page);
    const before = await page.locator('[data-economics-cost]').allInnerTexts();
    await page.getByRole('slider', { name: /A developer day/ }).press('ArrowRight');
    await expect(page.locator('[data-economics-figure="devDayRate"]')).toHaveAttribute('data-economics-figure-state', 'stated');
    await expect(page.locator('[data-economics-figure="testDayRate"]')).toHaveAttribute('data-economics-figure-state', 'typical');
    expect(await page.locator('[data-economics-cost]').allInnerTexts()).not.toEqual(before);
    const typical = economicsFigures(552, 40);
    await expectEconomicsAmounts(page, { ...typical, devDayRate: typical.devDayRate! + 50 });
    await page.getByRole('button', { name: 'Back to the typical figures' }).click();
    await expect(page.locator('[data-economics-figure-state="typical"]')).toHaveCount(4);
    expect(await page.locator('[data-economics-cost]').allInnerTexts()).toEqual(before);
  });

  test('the days open in place, an exact figure is typed, an emptied one becomes typical again', async ({ page }) => {
    await openDemo(page);
    await page.locator('#economics-effort > summary').click();
    const rate = page.locator('[data-cost-field="dev-day-rate"]');
    await rate.fill('1234');
    await rate.blur();
    await expect(page.locator('[data-economics-figure="devDayRate"]')).toHaveAttribute('data-economics-figure-state', 'stated');
    await rate.fill('');
    await rate.blur();
    await expect(page.locator('[data-economics-figure="devDayRate"]')).toHaveAttribute('data-economics-figure-state', 'typical');
    await expect(rate).not.toHaveValue('');
    for (const d of await page.locator('details').all()) await d.evaluate((e: HTMLDetailsElement) => (e.open = true));
    await page.screenshot({ path: path.join(SHOTS, 'open-1440.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: path.join(SHOTS, 'open-390.png'), fullPage: true });
  });

  test('an invited reader sees every figure and can move none', async ({ page }) => {
    await openView(page, { editable: false });
    await expect(page.locator('[data-economics-cost]')).toHaveCount(4);
    await expect(page.getByRole('slider', { name: /A developer day/ })).toBeDisabled();
    await expect(page.locator('[data-cost-field="dev-day-rate"]')).toBeDisabled();
    await expect(page.locator('[data-economics-reset]')).toHaveCount(0);
  });

  test('an upgrade that keeping holds back: open until it is stated, said in words, never priced', async ({ page }) => {
    await openView(page, {});
    const later = page.locator('.u3-card').filter({ has: page.getByRole('heading', { name: 'A later SAP upgrade' }) });
    const open = 'If the old program holds back your next upgrade, keeping it costs more than shown.';
    await expect(later).toContainText(open);
    const amounts = await page.locator('[data-economics-cost]').allInnerTexts();
    await page.locator('#economics-effort > summary').click();
    const field = page.getByLabel('Keep, SAP upgrades held back');
    await expect(field).toHaveValue('');
    await expect(page.locator('[data-cost-option="do-nothing"]')).toContainText('This is noted, not priced.');
    await field.fill('2');
    await field.blur();
    await expect(later).toContainText('The old program holds back 2 SAP upgrades, by your own figure. Keeping it costs more than shown.');
    expect(await page.locator('[data-economics-cost]').allInnerTexts()).toEqual(amounts);
    // Emptied, it is not determined again.
    await field.fill('');
    await field.blur();
    await expect(later).toContainText(open);
    await expect(field).toHaveValue('');
  });

  test('a program without lines shows no amount and says what would give one', async ({ page }) => {
    await openView(page, { loc: null, sourceLoc: null, score: null }, 390);
    await expect(page.locator('[data-economics-page]')).toHaveAttribute('data-economics-page', 'needs-figures');
    await expect(page.locator('[data-u3-honest]').first()).toContainText('No amount yet');
    await expect(page.locator('body')).not.toContainText(/undefined|NaN/);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: path.join(SHOTS, 'no-lines-390.png'), fullPage: true });
  });
});
