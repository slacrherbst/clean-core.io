import { test, expect } from './helpers/test';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth';
import firebaseConfig from '../firebase-config.json';
import { TERMS_VERSION } from '../lib/constants';
import { adminGetDoc, adminSetDoc } from './helpers/admin-seed';
import { formatAmount } from '../lib/cost-assumptions';
import { economicsFigures, expectEconomicsAmounts, fillEconomics } from './helpers/economics';
import { signInViaLanding } from './helpers/sign-in';

/**
 * The Economics tool, opened (ADR-128, 3.9.3): the answer first, the picture, the four amounts, how firm they are.
 *
 * `tests/cost-assumptions.spec.ts` and `tests/economics-answer.spec.ts` run the arithmetic and the words; this signs
 * in, opens the tool for a seeded project and reads what the page says — because a model that refuses correctly while
 * the page prints a figure anyway is the defect these steps exist to remove.
 */

const EMAIL = `tco-page-${Date.now()}@cleancore-test.io`;
const SIGN_IN = `spec-${process.pid}-${Math.random().toString(36).slice(2)}-Aa1!`;
const SCORED = `tco-scored-${Date.now()}`;
const UNSCORED = `tco-unscored-${Date.now()}`;
const RUN_ID = `tco-run-${Date.now()}`;

const LOC = 420;
const SCORE = 62;
const DEV_RATE = 900;
const USER_RATE = 650;
/** Deliberately not the euro (roadmap 7.11): the unit is the one the reader names, once. */
const CURRENCY = 'CHF';

async function statedFigures(page: import('@playwright/test').Page) {
  await fillEconomics(page, '[data-cost-field="currency"]', CURRENCY);
  await fillEconomics(page, '[data-cost-field="dev-day-rate"]', String(DEV_RATE));
  await fillEconomics(page, '[data-cost-field="test-day-rate"]', String(USER_RATE));
  await fillEconomics(page, '[data-cost-field="horizon-years"]', '6');
  await fillEconomics(page, '[data-cost-field="release-cadence"]', '2');
}

const WAYS = ['do-nothing', 'rebuild', 'standard', 'retire'] as const;

test.describe.configure({ mode: 'serial' });

let uid = '';

test.beforeAll(async () => {
  const app = getApps().find((a) => a.name === '[DEFAULT]') ?? initializeApp(firebaseConfig);
  const auth = getAuth(app);
  try {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  } catch { /* already connected */ }
  const cred = await createUserWithEmailAndPassword(auth, EMAIL, SIGN_IN);
  uid = cred.user.uid;
  await adminSetDoc('users', uid, {
    firstName: 'Tco', lastName: 'Page', email: EMAIL, tier: 'pilot', status: 'approved',
    activatedAt: new Date(), transformationsUsed: 1, transformationsLimit: 5,
    termsVersionAccepted: TERMS_VERSION, mfaEnabled: false, createdAt: new Date(),
  });

  const legacyCode = Array.from({ length: LOC }, (_, i) => `WRITE: / 'line ${i}'.`).join('\n');
  for (const [id, score] of [[SCORED, SCORE], [UNSCORED, null]] as const) {
    await adminSetDoc('projects', id, {
      name: `Economics fixture ${id}`, userId: uid, createdAt: new Date(), status: 'analyzed',
      legacyCode,
      analysis: JSON.stringify({ cleanCoreScore: score ?? undefined }),
      ...(score === null ? {} : { cleanCoreScore: score }),
      activeRunId: RUN_ID,
    });
    await adminSetDoc(`projects/${id}/runs`, RUN_ID, {
      runId: RUN_ID, projectId: id, userId: uid,
      createdAt: new Date().toISOString(), status: 'completed',
      ...(score === null ? {} : { cleanCoreScore: score }),
    });
  }
});

async function openEconomics(page: import('@playwright/test').Page, projectId: string) {
  // The figures are stored with the project since 03.10.2026; every test here
  // starts from an empty stage, so what an earlier test stored is set aside.
  // A document that is not a record reads as nothing stored.
  await adminSetDoc(`projects/${projectId}/cost_assumptions`, 'current', { reset: true });
  await signInViaLanding(page, EMAIL, SIGN_IN);
  await page.goto(`/project/${projectId}/tco`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-stage-title]', { timeout: 30000 });
}

test('the answer comes first, on typical figures that say so, and in the reader’s own currency once it is named', async ({ page }) => {
  test.setTimeout(180 * 1000);
  await openEconomics(page, SCORED);
  const root = page.locator('[data-economics-page]');
  // Four amounts from the first look, and every figure behind them says it is a typical one (3.9.3).
  await expect(root).toHaveAttribute('data-economics-page', 'priced');
  await expect(root).toHaveAttribute('data-economics-typical', 'all');
  const answer = page.locator('[data-economics-answer]');
  await expect(answer).toBeInViewport();
  await expect(answer).toContainText('the program');
  await expect(page.locator('[data-u3-opening]').first()).toContainText('All figures are typical ones');
  await expect(page.locator('[data-economics-figure-state="typical"]')).toHaveCount(4);

  await statedFigures(page);
  await expect(page.locator('[data-economics-figure-state="stated"]')).toHaveCount(4);
  for (const id of WAYS) await expect(page.locator(`[data-economics-cost="${id}"]`)).toBeVisible();
  await expect(page.locator('[data-economics-cost="rebuild"]')).toContainText(CURRENCY);
  await expect(page.locator('[data-economics-cost="do-nothing"]')).toContainText('to compare with');
  await expectEconomicsAmounts(page, economicsFigures(LOC, SCORE, { currency: CURRENCY, devDayRate: DEV_RATE, testDayRate: USER_RATE, horizonYears: 6, releaseCadence: { perYear: 2, confirmed: true } }));
  const body = await page.locator('body').innerText();
  expect(body, 'no currency the reader did not name').not.toMatch(/€|EUR \d/);
  // ADR-128 (2): one money model: no payback, no ROI, no savings forecast.
  for (const gone of ['Year 1 ROI', 'Payback', 'Annual Net Savings', 'Savings from modernising']) expect(body).not.toContain(gone);
  // One line in the picture per way.
  await expect(page.locator('[data-u3-cost-line]')).toHaveCount(4);
});

test('a project nothing scored still compares, and proposes Keep\'s upkeep without an uplift', async ({ page }) => {
  test.setTimeout(180 * 1000);
  await openEconomics(page, UNSCORED);
  await expect(page.locator('[data-economics-page]')).toHaveAttribute('data-economics-page', 'priced');
  await expect(page.locator('[data-economics-rest="score"]')).toContainText('No score for this program');
  const body = await page.locator('body').innerText();
  expect(body, 'no ROI is offered').not.toContain('Year 1 ROI');
});

/**
 * Roadmap 7.4 and 7.12, on the screen: no way is called the cheapest unless even its upper figure is below every other
 * one's lower figure, and every assumption says how far it may move before the order changes. The mathematics is in
 * `tests/economics-view.spec.ts`; this reads what the page prints.
 */
test('no way is called cheapest while ranges overlap; once one leads, the page says how far each figure may move', async ({ page }) => {
  test.setTimeout(180 * 1000);
  await openEconomics(page, SCORED);
  await statedFigures(page);
  // SAP standard made as uncertain as the rebuild: nothing leads.
  await fillEconomics(page, '[data-cost-field="standard-oneoff-high-dev"]', '500');
  await expect(page.locator('[data-u3-opening]').first()).toContainText('No clear cheapest way that does the work');

  // Its days put back, and the two others made far dearer: it leads.
  await fillEconomics(page, '[data-cost-field="standard-oneoff-high-dev"]', '1');
  await fillEconomics(page, '[data-cost-field="rebuild-oneoff-high-dev"]', '500');
  await fillEconomics(page, '[data-cost-field="rebuild-oneoff-low-dev"]', '400');
  await fillEconomics(page, '[data-cost-field="do-nothing-baseline-dev"]', '40');
  await expect(page.locator('[data-u3-opening]').first()).toContainText('SAP standard is the cheapest that does the work');
  const limits = page.locator('[data-economics-limit]');
  await expect(limits).toHaveCount(5);
  for (const sentence of await limits.allInnerTexts()) expect(sentence.trim().length, 'a limit or the reason there is none').toBeGreaterThan(10);
  // The amounts and the limits on the page are those of the figures just typed, read back from the record.
  const read = async () => (await adminGetDoc(`projects/${SCORED}/cost_assumptions`, 'current'))?.assumptions ?? null;
  const days = (a: { options?: { id: string; oneOff: unknown; maintenanceBaselinePerYear: { devDays: number } | null }[] } | null, id: string) => a?.options?.find((o) => o.id === id);
  await expect.poll(async () => days(await read(), 'do-nothing')?.maintenanceBaselinePerYear?.devDays, { timeout: 15000 }).toBe(40);
  const stored = await read();
  expect(days(stored, 'rebuild')?.oneOff).toMatchObject({ low: { devDays: 400 }, high: { devDays: 500 } });
  await expectEconomicsAmounts(page, economicsFigures(LOC, SCORE, stored));
  // At least one is a distance: a page that only ever explains itself would pass the loop above.
  await expect(page.locator('[data-economics-limit="standard"]')).toContainText(new RegExp(`${CURRENCY}\\s[1-9]`));
});

/**
 * 3.5.1 (ADR-144), since 3.9.3 without a click: typical figures fill only what is missing, every one is marked, a
 * figure the reader stated is never overwritten, and the marks are stored with the figures, so they survive a reload
 * and reach the print.
 */
test('typical figures fill only what is missing, stay marked, and never touch the reader’s figure', async ({ page }) => {
  test.setTimeout(180 * 1000);
  await openEconomics(page, SCORED);
  // Looking stores nothing.
  expect((await adminGetDoc(`projects/${SCORED}/cost_assumptions`, 'current'))?.assumptions ?? null).toBeNull();
  await fillEconomics(page, '[data-cost-field="currency"]', CURRENCY);
  await fillEconomics(page, '[data-cost-field="dev-day-rate"]', '1350');
  await expect(page.locator('[data-economics-figure="devDayRate"]')).toHaveAttribute('data-economics-figure-state', 'stated');
  await expect(page.locator('[data-economics-figure="devDayRate"]')).toContainText('1,350');
  for (const field of ['testDayRate', 'horizonYears', 'releaseCadence']) {
    await expect(page.locator(`[data-economics-figure="${field}"]`)).toHaveAttribute('data-economics-figure-state', 'typical');
  }
  await expect(page.locator('[data-u3-opening]').first()).toContainText('The rest are typical figures. None was measured.');
  // The next step: the decision, then Design.
  await expect(page.locator('[data-economics-decide]')).toHaveAttribute('href', new RegExp(`/project/${SCORED}/redesign#decide$`));
  await expect(page.locator('[data-economics-design-link]')).toHaveAttribute('href', `/project/${SCORED}/design`);

  // Stored with the marks, the reader's figure as stated.
  await expect
    .poll(async () => (await adminGetDoc(`projects/${SCORED}/cost_assumptions`, 'current'))?.assumptions?.typical ?? null, { timeout: 15000 })
    .toEqual(expect.arrayContaining(['testDayRate', 'horizonYears', 'releaseCadence']));
  // Two figures were typed; the second one's save may still be on its way.
  await expect.poll(async () => (await adminGetDoc(`projects/${SCORED}/cost_assumptions`, 'current'))?.assumptions?.devDayRate, { timeout: 15000 }).toBe(1350);
  const stored = await adminGetDoc(`projects/${SCORED}/cost_assumptions`, 'current');
  expect(stored?.assumptions?.currency).toBe(CURRENCY);
  expect(stored?.assumptions?.typical).not.toContain('devDayRate');
  expect(stored?.assumptions?.options?.find((o: { id: string }) => o.id === 'rebuild')?.typical).toEqual(['effort']);

  // A reload keeps the marks; the print says which values are typical.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-economics-page="priced"]', { timeout: 60000 });
  await expect(page.locator('[data-economics-figure="devDayRate"]')).toHaveAttribute('data-economics-figure-state', 'stated');
  await expect(page.locator('[data-economics-figure="testDayRate"]')).toHaveAttribute('data-economics-figure-state', 'typical');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('[data-tco-print-typical]')).toContainText('Typical assumptions, not your own figures');
  await expect(page.locator('[data-tco-print-typical]')).not.toContainText('developer day rate');
  await page.emulateMedia({ media: 'screen' });
});

// QA 50585e6ab592: the printed estimate names the inputs it was priced with.
// `tco-cost-inputs-guard` reads the footer out of the source; this prints the
// page. The footer is `hidden print:block`, so on screen it is not there at all
// and in print it has to be — carrying the figures as entered, in the currency
// named, with the ones nobody entered named as typical assumptions (3.9.3).
test('the printed page carries the figures it was priced with, and says which are typical', async ({ page }) => {
  test.setTimeout(180 * 1000);
  await openEconomics(page, SCORED);
  await fillEconomics(page, '[data-cost-field="dev-day-rate"]', String(DEV_RATE));
  await fillEconomics(page, '[data-cost-field="currency"]', CURRENCY);
  // The key-user rate stays the typical one.

  const footer = page.locator('[data-tco-print-inputs]');
  await expect(footer, 'the footer prints only').toBeHidden();

  await page.emulateMedia({ media: 'print' });
  await expect(footer).toBeVisible();
  await expect(footer).toContainText(`developer day rate ${formatAmount(DEV_RATE, CURRENCY)}`);
  await expect(footer).toContainText(`${LOC} lines`);
  await expect(page.locator('[data-tco-print-typical]')).toContainText('key-user day rate');
  await expect(page.locator('[data-tco-print-typical]')).not.toContainText('developer day rate');
  expect(formatAmount(DEV_RATE, CURRENCY), 'the expected amount names the currency').toContain(CURRENCY);
  await page.emulateMedia({ media: 'screen' });
});

// Owner, 12.10.2026: "In Economics, also allow entering a new currency that is
// not in the list." Picked from the list's last entry, checked inline, and every
// amount then names it; a code the list has selects that entry instead.
test('a currency outside the list is entered under "Other currency…" and every amount names it', async ({ page }) => {
  test.setTimeout(180 * 1000);
  await openEconomics(page, SCORED);
  await fillEconomics(page, '[data-cost-field="dev-day-rate"]', String(DEV_RATE));
  await fillEconomics(page, '[data-cost-field="test-day-rate"]', String(USER_RATE));

  const list = page.locator('[data-cost-field="currency"]');
  await list.selectOption({ label: 'Other currency…' });
  const other = page.locator('[data-cost-field="currency-other"]');
  await expect(list).toHaveAccessibleName('Currency');
  await expect(other).toHaveAccessibleName('Three-letter code of the currency');
  // Back to a listed one: the field goes, and it is there again on the next choice.
  await list.selectOption('USD');
  await expect(other).toHaveCount(0);
  await list.selectOption({ label: 'Other currency…' });
  await expect(other).toHaveValue('');

  // Not a code: said inline, and nothing stated.
  await other.fill('k1');
  await expect(list).toHaveValue('other');
  await other.fill('k1r');
  await expect(other).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('[data-economics-currency-other]')).toContainText('exactly three letters A–Z');

  await other.fill('nok');
  await expect(list).toHaveValue('NOK');
  await expect(other).toHaveCount(0);
  await expect(page.locator('[data-economics-cost="rebuild"]')).toContainText('NOK');

  await page.emulateMedia({ media: 'print' });
  const footer = page.locator('[data-tco-print-inputs]');
  await expect(footer).toContainText(`developer day rate ${formatAmount(DEV_RATE, 'NOK')}`);
  await expect(footer).toContainText(`key-user day rate ${formatAmount(USER_RATE, 'NOK')}`);
  await page.emulateMedia({ media: 'screen' });

  // A listed code selects that entry.
  await list.selectOption({ label: 'Other currency…' });
  await other.fill('eur');
  await expect(list).toHaveValue('EUR');
  await expect(other).toHaveCount(0);
});
