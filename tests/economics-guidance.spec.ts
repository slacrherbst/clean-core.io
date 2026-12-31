import { test, expect, type Page } from './helpers/test';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth';
import firebaseConfig from '../firebase-config.json';
import { TERMS_VERSION } from '../lib/constants';
import { adminSetDoc } from './helpers/admin-seed';
import { fillEconomics } from './helpers/economics';
import { signInViaLanding } from './helpers/sign-in';
import {
  costComparison,
  proposeEffort,
  proposeMaintenanceBaseline,
  PROPOSED_MAINTENANCE_PER_1000_LINES,
  type CostAssumptions,
} from '../lib/cost-assumptions';
import {
  baselineProvenance,
  initialCostAssumptions,
  pendingProposals,
  takeOverPatch,
  type OptionProposals,
} from '../lib/cost-options';
import { formatDays, formatMoney, formatPercentValue, formatRatio, roundDays } from '../lib/format';

/**
 * Economics as a guided flow (owner, 03.10.2026): "the user doesn't find their
 * way here. You first have to find 'Take over the proposal, as my figure'.
 * Everything is unnecessarily complex, with very unnecessary figures like
 * 0.065999999."
 *
 *   1. No number on the stage carries more than two decimals — text or input.
 *   2. The answer is above the fold, on typical figures nobody has to take over first (3.9.3).
 *   3. A figure typed over becomes the reader's own; the rest stays marked as typical.
 *   4. Nothing scrolls sideways on a phone.
 *
 * 668 lines on purpose: 0.668 × 5 days came out as 3.3400000000000003 in the
 * effort inputs before the proposal was rounded where it is made.
 */

const STAMP = Date.now();
const EMAIL = `econ-guide-${STAMP}@cleancore-test.io`;
const SIGN_IN = `spec-${process.pid}-${Math.random().toString(36).slice(2)}-Aa1!`;
const PROJECT = `econ-guide-${STAMP}`;
const RUN_ID = `econ-guide-run-${STAMP}`;
const LOC = 668;
const RAW_FLOAT = /\d+\.\d{3,}/;

test.describe('the formatting rules', () => {
  test('money, days, percentages and ratios have a stated precision', () => {
    expect(formatMoney(12345.678, 'EUR')).toBe('EUR 12,346');
    expect(formatMoney(820.456, 'EUR')).toBe('EUR 820.46');
    expect(formatMoney(820, '')).toBeNull();
    expect(formatDays(3.3400000000000003)).toBe('3.3');
    expect(formatDays(0.06599999)).toBe('0.07');
    expect(formatPercentValue(85.66)).toBe('86%');
    expect(formatPercentValue(85.66, 1)).toBe('85.7%');
    expect(formatPercentValue(-0.2)).toBe('0%');
    expect(formatRatio(0.1499999)).toBe('0.15');
    expect(roundDays(0.668 * 5)).toBe(3.3);
  });

  test('the proposal is rounded where it is made, so an input never shows a float', () => {
    for (const loc of [33, 420, 668, 8500, 12345]) {
      const p = proposeEffort(loc)!;
      const all = [p.oneOff.low, p.oneOff.high, p.perRelease].flatMap((d) => [d.devDays, d.testDays]);
      for (const v of all) expect(String(v), `${loc} lines`).not.toMatch(RAW_FLOAT);
    }
  });
});

/**
 * The maintenance-baseline proposal for Keep and Do nothing (owner decision
 * 03.10.2026, ADR-035 addendum): derived from the lines and the signed run's
 * score, labelled a proposal, and never in the model until taken over.
 */
test.describe('the maintenance-baseline proposal', () => {
  test('is the lines times fixed factors, raised for the signed score, and rounded where it is made', () => {
    const f = PROPOSED_MAINTENANCE_PER_1000_LINES;
    const withScore = proposeMaintenanceBaseline(668, 62)!;
    expect(withScore.uplift).toBeCloseTo(1.38, 10);
    expect(withScore.perYear).toEqual({
      devDays: roundDays(0.668 * f.devPerYear * 1.38),
      testDays: roundDays(0.668 * f.testPerYear * 1.38),
    });
    expect(withScore.perYear).toEqual({ devDays: 1.4, testDays: 0.74 });
    expect(withScore.sentence).toMatch(/Clean Core Score of 62/);

    // No score, or a figure that is not one: no uplift, and the sentence says so.
    for (const score of [null, undefined, -1, 101, NaN]) {
      const p = proposeMaintenanceBaseline(8500, score)!;
      expect(p.score, String(score)).toBeNull();
      expect(p.uplift).toBe(1);
      expect(p.perYear).toEqual({ devDays: 12.8, testDays: 6.8 });
      expect(p.sentence).toMatch(/no Clean Core Score/);
    }
    for (const loc of [null, undefined, 0, -5, NaN]) expect(proposeMaintenanceBaseline(loc, 62)).toBeNull();

    for (const loc of [33, 420, 668, 8500, 12345]) {
      for (const score of [0, 7, 33, 62, 99, 100, null]) {
        const { devDays, testDays } = proposeMaintenanceBaseline(loc, score)!.perYear;
        for (const v of [devDays, testDays]) expect(String(v), `${loc} lines, score ${score}`).not.toMatch(RAW_FLOAT);
      }
    }
  });

  test('is offered for Keep only (Do nothing is Keep, ADR-079), and is not in the model before it is taken over', () => {
    const proposals: OptionProposals = { effort: proposeEffort(668), baseline: proposeMaintenanceBaseline(668, 62) };
    const seed = initialCostAssumptions();
    const states = Object.fromEntries(seed.options.map((o) => [o.id, baselineProvenance(o, proposals.baseline)]));
    expect(states).toEqual({ 'do-nothing': 'proposal', rebuild: null, standard: null, retire: null });
    expect(baselineProvenance(seed.options[0], null), 'no line count, nothing to propose').toBe('not-entered');

    // A complete set of figures — except the baselines, which only the proposal offers.
    const base: CostAssumptions = {
      ...seed,
      currency: 'EUR',
      devDayRate: 820,
      testDayRate: 640,
      horizonYears: 5,
      releaseCadence: { perYear: 2, confirmed: true },
      options: seed.options.map((o) => ({
        ...o,
        ...takeOverPatch({ ...o, kind: 'standard' }, { ...proposals, baseline: null }),
        upgradeDelay: o.kind === 'do-nothing' ? { state: 'stated' as const, value: { releasesDeferred: 2 } } : null,
      })),
    };
    for (const o of base.options) expect(o.maintenanceBaselinePerYear, o.id).toBeNull();
    const before = costComparison(base);
    for (const id of ['do-nothing']) {
      const cost = before.costs.find((c) => c.optionId === id)!;
      expect(cost.total, `${id} is not priced on a proposal nobody took over`).toBeNull();
      expect(cost.coverage.gaps.map((g) => g.code)).toContain('option-baseline-missing');
    }
    expect(before.winner).toBeNull();
    expect(pendingProposals(base.options, proposals).map((o) => o.id)).toEqual(['do-nothing']);

    // Taken over: the figure lands in the option, its provenance says so, and only now is it priced.
    const after: CostAssumptions = {
      ...base,
      options: base.options.map((o) => ({ ...o, ...takeOverPatch(o, proposals) })),
    };
    for (const id of ['do-nothing']) {
      const o = after.options.find((x) => x.id === id)!;
      expect(o.maintenanceBaselinePerYear).toEqual({ devDays: 1.4, testDays: 0.74 });
      expect(o.baselineSource).toBe('proposal-confirmed');
      expect(baselineProvenance(o, proposals.baseline)).toBe('from-proposal');
      // The effort the reader already had is not touched by the baseline's take-over.
      expect(o.effortSource).toBe('proposal-confirmed');
      expect(costComparison(after).costs.find((c) => c.optionId === id)!.total).not.toBeNull();
    }
    expect(after.options.find((o) => o.id === 'standard')!.maintenanceBaselinePerYear).toBeNull();
    expect(pendingProposals(after.options, proposals)).toEqual([]);

    // A figure typed over a taken-over one is the reader's own.
    const typed = { ...after.options[0], maintenanceBaselinePerYear: { devDays: 3, testDays: 1 }, baselineSource: 'stated' as const };
    expect(baselineProvenance(typed, proposals.baseline)).toBe('stated');
  });
});

test.describe('the stage, answer first (ADR-128)', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    const app = getApps().find((a) => a.name === '[DEFAULT]') ?? initializeApp(firebaseConfig);
    const auth = getAuth(app);
    try {
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    } catch { /* already connected */ }
    const cred = await createUserWithEmailAndPassword(auth, EMAIL, SIGN_IN);
    ownerUid = cred.user.uid;
    await adminSetDoc('users', cred.user.uid, {
      firstName: 'Econ', lastName: 'Guide', email: EMAIL, tier: 'pilot', status: 'approved',
      activatedAt: new Date(), transformationsUsed: 1, transformationsLimit: 5,
      termsVersionAccepted: TERMS_VERSION, mfaEnabled: false, createdAt: new Date(),
    });
  });

  // One fresh project per test: the figures are stored with the project since
  // 03.10.2026, so a project shared by the tests would carry one test's
  // figures into the next.
  let ownerUid = '';
  let opened = 0;
  async function seedFresh(): Promise<string> {
    const id = `${PROJECT}-${++opened}`;
    const runId = `${RUN_ID}-${opened}`;
    const legacyCode = Array.from({ length: LOC }, (_, i) => `WRITE: / 'line ${i}'.`).join('\n');
    await adminSetDoc('projects', id, {
      name: 'Economics guidance fixture', userId: ownerUid, createdAt: new Date(), status: 'analyzed',
      legacyCode, analysis: JSON.stringify({ cleanCoreScore: 62 }), cleanCoreScore: 62, activeRunId: runId,
    });
    await adminSetDoc(`projects/${id}/runs`, runId, {
      runId, projectId: id, userId: ownerUid,
      createdAt: new Date().toISOString(), status: 'completed', cleanCoreScore: 62,
    });
    return id;
  }

  async function open(page: Page, width: number, height: number) {
    const project = await seedFresh();
    await page.setViewportSize({ width, height });
    await signInViaLanding(page, EMAIL, SIGN_IN);
    await page.goto(`/project/${project}/tco`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-economics-page]', { timeout: 60000 });
  }

  /** Every number the stage shows, as text and as the value of an input. */
  async function rawNumbers(page: Page): Promise<string[]> {
    return page.locator('[data-economics]').evaluate((root, pattern) => {
      const re = new RegExp(pattern, 'g');
      // Folded parts are in the page (hidden), so textContent checks what is one action deeper too.
      // One text node at a time: `textContent` runs adjacent table cells together ("2.5" and "01" read as "2.501").
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes: string[] = [];
      for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n.textContent ?? '');
      const text = (root as HTMLElement).innerText + ' ' + nodes.join(' ');
      const values = Array.from(root.querySelectorAll('input')).map((i) => (i as HTMLInputElement).value);
      // Each hit with the words around it, so a failure says where the float stands.
      const hits = [...text.matchAll(re)].map((m) => `${m[0]} in "${text.slice(Math.max(0, (m.index ?? 0) - 60), (m.index ?? 0) + 40)}"`);
      return [...hits, ...values.filter((v) => new RegExp(pattern).test(v)).map((v) => `${v} in an input`)];
    }, RAW_FLOAT.source);
  }

  async function fillRates(page: Page) {
    await fillEconomics(page, '[data-cost-field="currency"]', 'EUR');
    await fillEconomics(page, '[data-cost-field="dev-day-rate"]', '820');
    await fillEconomics(page, '[data-cost-field="test-day-rate"]', '640');
    await fillEconomics(page, '[data-cost-field="horizon-years"]', '5');
    await fillEconomics(page, '[data-cost-field="release-cadence"]', '2');
  }

  test('the answer is above the fold on typical figures, and the figures are one action away', async ({ page }) => {
    test.setTimeout(180 * 1000);
    await open(page, 1440, 900);
    // The page opens on the answer, not on a form: nothing has to be taken over first (3.9.3).
    await expect(page.locator('[data-economics-answer]')).toBeInViewport();
    await expect(page.locator('[data-economics-page]')).toHaveAttribute('data-economics-page', 'priced');
    await expect(page.locator('[data-economics-page]')).toHaveAttribute('data-economics-typical', 'all');
    await page.getByRole('button', { name: 'See the cost over time' }).click();
    await expect(page.locator('[data-economics-figure="devDayRate"]')).toBeInViewport();
    await expect(page.locator('[data-economics-cost]').first()).toBeInViewport();
    expect(await rawNumbers(page), 'a raw float on the stage').toEqual([]);
  });

  test('the proposed days stand in their fields; typing over one makes it the reader’s own, and only that one', async ({ page }) => {
    test.setTimeout(180 * 1000);
    await open(page, 1440, 900);
    await expect(page.locator('[data-cost-option]')).toHaveCount(4);
    // The proposal, rounded: 668 lines x 3 days per 1,000 (SAP standard's own high factor) = 2.004, shown as 2;
    // Rebuild's 0.668 x 5 = 3.3400000000000003 shows as 3.3 (hotfix 3.0.22, HF-e).
    const baseline = proposeMaintenanceBaseline(LOC, 62)!;
    const care = page.locator('[data-cost-field="do-nothing-baseline-dev"]');
    await expect(care).toHaveValue(String(baseline.perYear.devDays));
    await expect(page.locator('[data-cost-field="standard-oneoff-high-dev"]')).toHaveValue('2');
    const high = page.locator('[data-cost-field="rebuild-oneoff-high-dev"]');
    await expect(high).toHaveValue('3.3');
    // Whose each figure is: none is marked as the reader's before one is typed.
    const own = () => page.locator('[data-cost-option] input[data-own]').evaluateAll((els) => els.map((e) => e.getAttribute('data-cost-field')));
    expect(await own()).toEqual([]);
    // Yearly care belongs to the old program only.
    await expect(page.locator('[data-cost-field$="-baseline-dev"]')).toHaveCount(1);

    await fillEconomics(page, '[data-cost-field="rebuild-oneoff-high-dev"]', '4');
    await expect(high).toHaveValue('4');
    // The effort of this way is the reader's now; the days of every other way and the yearly care stay proposals.
    await expect(high).toHaveAttribute('data-own', '');
    for (const field of await own()) expect(field).toMatch(/^rebuild-/);
    await expect(page.locator('[data-economics-page]')).toHaveAttribute('data-economics-typical', 'some');
    await expect(care).toHaveValue(String(baseline.perYear.devDays));
    // Emptied, it goes back to the proposal, never to nothing.
    await fillEconomics(page, '[data-cost-field="rebuild-oneoff-high-dev"]', '');
    await expect(high).toHaveValue('3.3');
    expect(await rawNumbers(page), 'a raw float on the stage').toEqual([]);
  });

  test('a scenario of the reader’s own shows no raw float, folded parts included', async ({ page }) => {
    test.setTimeout(180 * 1000);
    await open(page, 1440, 900);
    await fillRates(page);
    await fillEconomics(page, '[data-cost-field="do-nothing-upgrade-delay"]', '2');
    await expect(page.locator('[data-economics-page]')).toHaveAttribute('data-economics-page', 'priced');
    await expect(page.locator('[data-economics-cost="rebuild"]')).toContainText('EUR');
    // ADR-128 (2): no demonstration forecast, no budget to type.
    await expect(page.getByText('Annual Net Savings')).toHaveCount(0);
    await page.locator('[data-economics-page] details').evaluateAll((els) => els.forEach((d) => { (d as HTMLDetailsElement).open = true; }));
    expect(await rawNumbers(page), 'a raw float on the stage').toEqual([]);
  });

  test('nothing scrolls sideways at 390 px', async ({ page }) => {
    test.setTimeout(180 * 1000);
    await open(page, 390, 844);
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow(), 'as it opens').toBeLessThanOrEqual(0);
    await fillRates(page);
    await page.locator('[data-economics-page] details').evaluateAll((els) => els.forEach((d) => { (d as HTMLDetailsElement).open = true; }));
    expect(await overflow(), 'every fold open').toBeLessThanOrEqual(0);
    expect(await rawNumbers(page)).toEqual([]);
  });
});

test.describe('the demo stage', () => {
  test('the same page, no raw float, nothing sideways on a phone', async ({ page }) => {
    test.setTimeout(180 * 1000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/demo/tco', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-demo-ready="true"]')).toBeAttached({ timeout: 60000 });
    const economics = page.locator('[data-demo-economics] [data-economics-page]');
    await expect(economics).toHaveAttribute('data-economics-page', 'priced');
    await expect(economics).toHaveAttribute('data-economics-typical', 'all');
    await fillEconomics(page, '[data-cost-field="dev-day-rate"]', '815');
    await fillEconomics(page, '[data-cost-field="do-nothing-upgrade-delay"]', '2');
    await expect(economics).toHaveAttribute('data-economics-typical', 'some');
    const text = await page.locator('[data-demo-economics]').innerText();
    expect(text.match(RAW_FLOAT) ?? []).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});
