import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import {
  EFFORT_HELP,
  FIGURE_RULES,
  RATES_HELP,
  baselineDerivation,
  baselineUpliftText,
  combineSaves,
  costBlockers,
  effortDerivation,
  linesBasis,
  readFigure,
  releasesInHorizonText,
  savedStepState,
  savedTimeText,
  sectionKeys,
  sectionKeysOf,
  sectionSave,
  sectionsWithFigures,
} from '../lib/economics-help';
import { costComparison, proposeEffort, proposeMaintenanceBaseline, type CostAssumptions } from '../lib/cost-assumptions';
import { ECONOMICS_LIMITS, serializeEconomics, ECONOMICS_START_INPUTS, type EconomicsPayload } from '../lib/economics-record';
import {
  initialCostAssumptions,
  takeOverPatch,
} from '../lib/cost-options';
import { formatDays } from '../lib/format';

/**
 * Economics helps a reader state their figures (owner, 11.10.2026): "give
 * more help here … and show clearly when something was saved", "proposal
 * values need explanations as well", and on the Keep card "you don't
 * understand at all what exactly is meant".
 *
 * Server-free. What only a browser shows — the combobox open, a card saying
 * "Saved · 14:05" — is in the rendered specs; here are the rules behind it and
 * the source shapes that carry them.
 */

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8');
const PAGE = 'app/(app)/project/[projectId]/tco/page.tsx';

test.describe('a figure field', () => {
  test('takes what the fields always took — Number(), finite — inside the stored record’s bounds', () => {
    expect(readFigure('850', 'rate')).toEqual({ value: 850, problem: null });
    expect(readFigure(' 820.5 ', 'rate')).toEqual({ value: 820.5, problem: null });
    expect(readFigure('0', 'rate')).toEqual({ value: 0, problem: null });
    expect(readFigure('', 'rate')).toEqual({ value: null, problem: null });
    expect(FIGURE_RULES.rate.max).toBe(ECONOMICS_LIMITS.maxRate);
    expect(FIGURE_RULES.horizon.max).toBe(ECONOMICS_LIMITS.maxHorizonYears);
    expect(FIGURE_RULES.cadence.max).toBe(ECONOMICS_LIMITS.maxReleasesPerYear);
    expect(FIGURE_RULES.days.max).toBe(ECONOMICS_LIMITS.maxDays);
    expect(FIGURE_RULES.deferral.max).toBe(ECONOMICS_LIMITS.maxReleasesDeferred);
    expect(FIGURE_RULES.budget.max).toBe(ECONOMICS_LIMITS.maxBudget);
  });

  test('says what is wrong and what is allowed — and holds no figure for it', () => {
    const neg = readFigure('-5', 'rate');
    expect(neg.value).toBeNull();
    expect(neg.problem).toMatch(/Not below 0/);
    const zero = readFigure('0', 'horizon');
    expect(zero.value).toBeNull();
    expect(zero.problem).toMatch(/More than 0/);
    expect(readFigure('0', 'cadence').value).toBeNull();
    const big = readFigure('101', 'horizon');
    expect(big.value).toBeNull();
    expect(big.problem).toMatch(/At most 100\./);
    expect(readFigure('366', 'cadence').problem).toMatch(/At most 365\./);
    expect(readFigure('10000001', 'rate').problem).toMatch(/At most 10,000,000\./);
    // The browser's own verdict on text that is no number: the value reads empty, the message does not.
    expect(readFigure('', 'rate', true)).toEqual({ value: null, problem: expect.stringMatching(/Not a figure/) });
    expect(readFigure('abc', 'days').problem).toMatch(/Not a figure/);
  });
});

test.describe('the hints', () => {
  test('orient, never propose a figure: no number in the help of a day rate', () => {
    // A rate in a hint would be a default in disguise (ADR-035) — rates differ too much by country and contract.
    for (const key of ['devRate', 'testRate'] as const) expect(RATES_HELP[key], key).not.toMatch(/\d/);
    expect(RATES_HELP.devRate).toMatch(/use what you actually pay/);
    expect(RATES_HELP.confirm).toMatch(/Until then it counts as a proposal, and no option is priced on it\./);
  });

  test('explain every effort field: the range, the halves, and what multiplies them', () => {
    expect(EFFORT_HELP.oneOff).toMatch(/Low and High are the ends of the range/);
    expect(EFFORT_HELP.testDays).toMatch(/key-user day rate/);
    expect(EFFORT_HELP.perRelease).toMatch(/once per release in your time horizon/);
    expect(EFFORT_HELP.baseline).toMatch(/once per year of your time horizon/);
    // The upgrade deferral is what the model says it is: stated, never priced (lib/cost-assumptions.ts, upgradeDelay).
    expect(EFFORT_HELP.deferral).toMatch(/It is not priced/);
    expect(EFFORT_HELP.deferral).toMatch(/Keep is only priced once you state it, or say it is not determined/);
    expect(releasesInHorizonText(2, 5)).toBe('With your figures: 2 releases a year × 5 years = 10 releases.');
    expect(releasesInHorizonText(null, 5)).toMatch(/your releases per year × the years you compare over/);
  });

  test('every figure on the page is read by the same rules and keeps the bounds of the record', () => {
    // 3.9.3: a slider for the common figures and an exact field for each; both write through one reader.
    const view = read('components/economics/EconomicsView.tsx');
    for (const rule of ['rate', 'horizon', 'cadence', 'days', 'deferral']) expect(view, rule).toContain(`'${rule}'`);
    expect(view).toContain('readFigure(');
    expect(view).toContain('ECONOMICS_LIMITS.maxLoc');
    // What a figure means stands beside it in words, never as a bare number.
    for (const words of ['Once, developer', 'Once, test', 'Yearly care', 'Per SAP upgrade', 'This is noted, not priced.']) expect(view, words).toContain(words);
    const field = read('components/ui393/Money.tsx');
    expect(field).toMatch(/inputMode="decimal"/);
  });
});

test.describe('a proposal explains itself', () => {
  test('with the factors and the rounding the proposal used, and this project’s lines', () => {
    const p = proposeEffort(668)!;
    const lines = effortDerivation(668, p);
    expect(lines.map((l) => `${l.label}: ${l.formula} = ${l.result}`)).toEqual([
      'One-off, developer days: 668 lines ÷ 1,000 × 2–5 days = 1.3–3.3 days',
      'One-off, test days: 668 lines ÷ 1,000 × 1–2.5 days = 0.67–1.7 days',
      'Per release, developer days: 668 lines ÷ 1,000 × 2.5 days = 1.7 days',
      'Per release, test days: 668 lines ÷ 1,000 × 1.8 days = 1.2 days',
    ]);
    // The result is the proposal itself, not a second computation.
    expect(lines[0].result).toBe(`${formatDays(p.oneOff.low.devDays)}–${formatDays(p.oneOff.high.devDays)} days`);
  });

  test('the baseline names its uplift for the signed score, or that there is none', () => {
    const withScore = proposeMaintenanceBaseline(668, 62)!;
    expect(baselineDerivation(668, withScore).map((l) => `${l.formula} = ${l.result}`)).toEqual([
      '668 lines ÷ 1,000 × 1.5 days × 1.38 (Clean Core Score 62) = 1.4 days',
      '668 lines ÷ 1,000 × 0.8 days × 1.38 (Clean Core Score 62) = 0.74 days',
    ]);
    expect(baselineUpliftText(withScore)).toMatch(/×1\.38 — 1 \+ \(100 − 62\) ÷ 100/);
    const none = proposeMaintenanceBaseline(8500, null)!;
    expect(baselineDerivation(8500, none)[0].formula).toBe('8,500 lines ÷ 1,000 × 1.5 days');
    expect(baselineUpliftText(none)).toMatch(/no uplift is applied/);
  });

  test('says where its lines come from', () => {
    expect(linesBasis(668, 668)).toBe('668 lines — the lines of your source');
    expect(linesBasis(5000, 668)).toBe('5,000 lines — the size you set under "Model another size"');
  });

  test('stands on the page: the factors, the lines and the uplift, under "How it is calculated"', () => {
    const view = read('components/economics/EconomicsView.tsx');
    expect(view).toContain('title="How it is calculated"');
    expect(view).toContain('data-economics-factors=""');
    expect(view).toContain('PROPOSED_DAYS_BY_KIND');
    expect(view).toContain('data-economics-baseline-formula');
    // Hotfix 3.0.22 (HF-e): each option's own proposal, never one for all.
    expect(view).toContain('effortProposalFor(');
    expect(read(PAGE)).toMatch(/loc=\{loc\}\s+sourceLoc=\{sourceLoc\}/);
  });
});

test.describe('a card shows its figures, and why it has no cost', () => {
  test('the reasons come from the comparison’s own gaps — step 2 first, with the field to go to', () => {
    const empty = costComparison(initialCostAssumptions());
    const keep = empty.costs.find((c) => c.optionId === 'do-nothing')!;
    const why = costBlockers(keep.coverage.gaps);
    expect(why.filter((b) => b.scope === 'shared').map((b) => b.field)).toEqual([
      'release-cadence',
      'currency',
      'dev-day-rate',
      'horizon-years',
      'test-day-rate',
    ]);
    expect(why.filter((b) => b.scope === 'own').map((b) => b.label)).toEqual([
      'the maintenance baseline per year',
      'the one-off effort range',
      'the effort per release',
      'the upgrade deferral',
    ]);
    // Shared before own, whatever order the gaps were sorted in.
    const firstOwn = why.findIndex((b) => b.scope === 'own');
    expect(why.slice(firstOwn).every((b) => b.scope === 'own')).toBe(true);

    // Everything in but the confirmation: the one thing it waits for, and where.
    const seed = initialCostAssumptions();
    const proposals = { effort: proposeEffort(668), baseline: proposeMaintenanceBaseline(668, 62) };
    const almost: CostAssumptions = {
      ...seed,
      currency: 'EUR',
      devDayRate: 820,
      testDayRate: 640,
      horizonYears: 5,
      releaseCadence: { perYear: 2, confirmed: false },
      options: seed.options.map((o) => ({
        ...o,
        ...takeOverPatch(o, proposals),
        upgradeDelay: o.kind === 'do-nothing' ? { state: 'stated' as const, value: { releasesDeferred: 2 } } : null,
      })),
    };
    const gaps = costComparison(almost).costs.find((c) => c.optionId === 'rebuild')!.coverage.gaps;
    expect(costBlockers(gaps)).toEqual([
      { scope: 'shared', label: 'your confirmation of the release cadence', field: 'release-cadence-confirmed' },
    ]);
    // Priced: nothing to explain.
    const done: CostAssumptions = { ...almost, releaseCadence: { perYear: 2, confirmed: true } };
    for (const c of costComparison(done).costs) expect(costBlockers(c.coverage.gaps), c.optionId).toEqual([]);
  });

});

test.describe('saved or not, per section', () => {
  const payload = (a: CostAssumptions): EconomicsPayload => ({ assumptions: a, inputs: { ...ECONOMICS_START_INPUTS } });

  test('a section is keyed by what it holds, from the text the save sends', () => {
    const seed = initialCostAssumptions();
    const before = sectionKeysOf(serializeEconomics(payload(seed)));
    expect(Object.keys(before)).toEqual(['rates', 'option:do-nothing', 'option:rebuild', 'option:standard', 'option:retire']);
    const after = sectionKeysOf(serializeEconomics(payload({ ...seed, devDayRate: 820 })));
    expect(after.rates).not.toBe(before.rates);
    expect(after['option:rebuild']).toBe(before['option:rebuild']);
    expect(sectionKeys(payload(seed))).toEqual(before);
    expect(sectionKeysOf(null)).toEqual({});
    expect(sectionKeysOf('not json')).toEqual({});
  });

  test('only a section that holds a figure is called saved on load', () => {
    const seed = initialCostAssumptions();
    expect(sectionsWithFigures(serializeEconomics(payload(seed)))).toEqual([]);
    const some: CostAssumptions = {
      ...seed,
      currency: 'EUR',
      options: seed.options.map((o) => (o.id === 'rebuild' ? { ...o, perRelease: { devDays: 1, testDays: 1 } } : o)),
    };
    expect(sectionsWithFigures(serializeEconomics(payload(some)))).toEqual(['rates', 'option:rebuild']);
  });

  test('changed is "Saving…", a failed save "Not saved" with its reason, stored "Saved" with its time', () => {
    const at = '2026-10-11T12:05:00.000Z';
    expect(sectionSave({ dirty: true, savedAt: at, save: { state: 'idle' } })).toEqual({ state: 'saving' });
    expect(sectionSave({ dirty: true, savedAt: at, save: { state: 'saving' } })).toEqual({ state: 'saving' });
    expect(sectionSave({ dirty: true, savedAt: null, save: { state: 'failed', message: 'the server answered 500' } })).toEqual({
      state: 'failed',
      message: 'the server answered 500',
    });
    expect(sectionSave({ dirty: true, savedAt: null, save: { state: 'unread' } }).state).toBe('failed');
    expect(sectionSave({ dirty: false, savedAt: at, save: { state: 'saved' } })).toEqual({ state: 'saved', at });
    // A section the failed save did not touch is still saved.
    expect(sectionSave({ dirty: false, savedAt: at, save: { state: 'failed', message: 'x' } })).toEqual({ state: 'saved', at });
    expect(sectionSave({ dirty: false, savedAt: null, save: { state: 'idle' } })).toEqual({ state: 'none' });
    expect(sectionSave({ dirty: true, savedAt: at, save: { state: 'read-only' } })).toEqual({ state: 'none' });
  });

  test('four cards read as one step, and a complete step is done only once stored', () => {
    const a = '2026-10-11T12:05:00.000Z';
    const b = '2026-10-11T12:07:00.000Z';
    expect(combineSaves([{ state: 'saved', at: a }, { state: 'saved', at: b }, { state: 'none' }])).toEqual({ state: 'saved', at: b });
    expect(combineSaves([{ state: 'saved', at: a }, { state: 'saving' }])).toEqual({ state: 'saving' });
    expect(combineSaves([{ state: 'saving' }, { state: 'failed', message: 'm' }])).toEqual({ state: 'failed', message: 'm' });
    expect(combineSaves([])).toEqual({ state: 'none' });
    expect(savedStepState(false, { state: 'saved', at: a })).toBeNull();
    expect(savedStepState(true, { state: 'saving' })).toBe('saving');
    expect(savedStepState(true, { state: 'failed', message: 'm' })).toBe('unsaved');
    expect(savedStepState(true, { state: 'saved', at: a })).toBe('done');
    expect(savedStepState(true, { state: 'none' })).toBe('done');
  });

  test('the time is the reader’s clock, with its zone named', () => {
    expect(savedTimeText('2026-10-11T12:05:00.000Z')).toBe('12:05 UTC');
    expect(savedTimeText('2026-10-11T12:05:00.000Z', 'Europe/Berlin')).toBe('14:05 GMT+2');
    expect(savedTimeText('not a date')).toBeNull();
  });

  test('the page shows it for the shared figures and the effort, politely, with a retry', () => {
    const page = read(PAGE);
    expect(page).toContain('<SaveStatus status={sectionStatus(\'rates\')} onRetry={retry} live scope="rates" />');
    expect(page).toContain('<SaveStatus status={effortSave} onRetry={retry} live scope="effort" />');
    const view = read('components/economics/EconomicsView.tsx');
    expect(view).toContain('{p.ratesSave}');
    expect(view).toContain('{p.effortSave}');
    const status = read('components/tco/SaveStatus.tsx');
    expect(status).toContain("'aria-live': 'polite' as const");
    expect(status).toContain('Not saved — {status.message}');
    expect(status).toContain('Retry');
    expect(status).toContain('Saving…');
    expect(status).toMatch(/`Saved · \$\{time\}`/);
  });
});
