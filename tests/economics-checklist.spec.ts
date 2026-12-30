import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { comparisonChecklist, openRows } from '../lib/economics-checklist';
import { initialCostAssumptions } from '../lib/cost-options';
import { costComparison, proposeEffort, type CostAssumptions } from '../lib/cost-assumptions';

/**
 * Economics as one checklist (mockup s5 "What the comparison still needs",
 * audit 01.10.2026 row 7). The rows are read from the comparison's own gaps, so
 * the list and the refusal can never disagree: a row is open exactly while the
 * comparison names no winner because of it.
 */
const rowsOf = (a: CostAssumptions) => Object.fromEntries(comparisonChecklist(a).map((r) => [r.key, r]));

function complete(): CostAssumptions {
  const p = proposeEffort(2000)!;
  const base = initialCostAssumptions();
  return {
    ...base,
    currency: 'CHF',
    devDayRate: 800,
    testDayRate: 600,
    horizonYears: 5,
    releaseCadence: { perYear: 2, confirmed: true },
    options: base.options.map((o) => ({
      ...o,
      oneOff: p.oneOff,
      perRelease: p.perRelease,
      effortSource: 'proposal-confirmed' as const,
      // ADR-079: Keep (stored as `do-nothing`) is the one seeded option that carries a baseline.
      maintenanceBaselinePerYear: o.id === 'do-nothing' ? { devDays: 1, testDays: 0 } : null,
      upgradeDelay: o.id === 'do-nothing' ? { state: 'stated' as const, value: { releasesDeferred: 2 } } : null,
    })),
  };
}

test('an empty stage: every comparison row is open, nothing is done by default', () => {
  const rows = comparisonChecklist(initialCostAssumptions());
  expect(rows.map((r) => r.key)).toEqual([
    'currency', 'dev-rate', 'test-rate', 'horizon', 'cadence', 'one-off', 'per-release', 'baseline', 'upgrade-delay',
  ]);
  expect(rows.every((r) => r.status === 'open')).toBe(true);
  expect(openRows(rows)).toHaveLength(9);
});

test('a cadence nobody confirmed is a draft, not done', () => {
  const a = { ...initialCostAssumptions(), releaseCadence: { perYear: 2, confirmed: false } };
  expect(rowsOf(a).cadence).toMatchObject({ status: 'draft', detail: 'confirm it' });
});

test('one option filled in is partial, and names the ones still missing', () => {
  const p = proposeEffort(1000)!;
  const base = initialCostAssumptions();
  const a = { ...base, options: base.options.map((o) => (o.id === 'rebuild' ? { ...o, oneOff: p.oneOff } : o)) };
  expect(rowsOf(a)['one-off']).toEqual({
    key: 'one-off',
    label: 'One-time effort per option, as a range',
    status: 'partial',
    detail: 'missing for Keep, Move to SAP standard, Retire',
  });
});

test('complete figures: every row done, and the comparison agrees', () => {
  const a = complete();
  const rows = comparisonChecklist(a);
  expect(openRows(rows), JSON.stringify(rows)).toEqual([]);
  expect(costComparison(a).coverage.state).not.toBe('rejected');
});

test('any open row means the comparison refuses, and the other way round', () => {
  const full = complete();
  const variants: CostAssumptions[] = [
    { ...full, currency: '' },
    { ...full, devDayRate: null },
    { ...full, horizonYears: null },
    { ...full, releaseCadence: { perYear: 2, confirmed: false } },
    { ...full, options: full.options.map((o) => (o.id === 'rebuild' ? { ...o, perRelease: null } : o)) },
    { ...full, options: full.options.map((o) => (o.id === 'do-nothing' ? { ...o, maintenanceBaselinePerYear: null } : o)) },
    { ...full, options: full.options.map((o) => (o.id === 'do-nothing' ? { ...o, upgradeDelay: null } : o)) },
  ];
  for (const v of variants) {
    expect(openRows(comparisonChecklist(v)).length, JSON.stringify(v).slice(0, 80)).toBeGreaterThan(0);
    expect(costComparison(v).winner).toBeNull();
  }
});

test('the stage holds one field per day rate, and shows no machine string', () => {
  const view = fs.readFileSync(path.resolve(__dirname, '..', 'components/economics/EconomicsView.tsx'), 'utf8');
  expect(view.match(/'dev-day-rate'/g)).toHaveLength(1);
  expect(view.match(/'test-day-rate'/g)).toHaveLength(1);
  expect(view).not.toContain('Interactive TCO model inputs');
});
