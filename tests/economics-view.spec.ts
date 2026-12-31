import { test, expect } from '@playwright/test';
import { costComparison, optionCost, proposeEffort, proposeMaintenanceBaseline, type CostAssumptions } from '../lib/cost-assumptions';
import { initialCostAssumptions, KEY_USER_COST_OPTION, withKeyUserOption } from '../lib/cost-options';
import { cheapest, costAt, crossing, currencyDoubt, effectiveAssumptions, figureNote, saysEconomics, waysOf, withNewProposals } from '../lib/economics-view';
import { withReaderOptionPatch, withReaderPatch } from '../lib/typical-assumptions';

/**
 * What Economics says (3.9.3, `lib/economics-view.ts`), server-free: every amount is `optionCost`'s, a typical figure is
 * never called the reader's, and no order of the ways is claimed that the ranges do not carry.
 */
const proposals = (loc: number | null) => ({ effort: proposeEffort(loc), baseline: loc === null ? null : proposeMaintenanceBaseline(loc, 40) });
const typical = effectiveAssumptions(initialCostAssumptions(), proposals(552));
const own = (patch: Partial<CostAssumptions>): CostAssumptions => ({ ...typical, ...withReaderPatch(typical, patch) });
const option = (a: CostAssumptions, id: string, patch: object): CostAssumptions => ({ ...a, options: a.options.map((o) => (o.id === id ? { ...o, ...withReaderOptionPatch(o, patch) } : o)) });

test('every amount in the chosen year is the one of the cost model, for typical and for own figures', () => {
  for (const a of [typical, own({ devDayRate: 1300, horizonYears: 3 }), own({ horizonYears: 7.5, releaseCadence: { perYear: 4, confirmed: true } })])
    for (const w of waysOf(a)) {
      const total = optionCost(a, w.option).total!;
      const [low, high] = costAt(w, a.horizonYears!)!;
      expect(low).toBeCloseTo(total.low, 6);
      expect(high).toBeCloseTo(total.high, 6);
    }
});

test('the cheapest way is the comparison’s, and overlapping ranges name none', () => {
  expect(cheapest(waysOf(typical), typical.horizonYears!)?.id ?? null).toBe(costComparison(typical).winner);
  // Rebuild and SAP standard at the same range: neither is the cheapest.
  const same = option(typical, 'rebuild', { oneOff: { low: { devDays: 1, testDays: 1 }, high: { devDays: 6, testDays: 6 } } });
  const near = option(same, 'standard', { oneOff: { low: { devDays: 1, testDays: 1 }, high: { devDays: 6, testDays: 6 } }, perRelease: { devDays: 1.4, testDays: 0.99 } });
  const two = waysOf(near).filter((w) => w.id === 'rebuild' || w.id === 'standard');
  expect(cheapest(two, 5)).toBeNull();
});

test('rebuilding pays off in the years where the lines cross, and the page says never when they do not', () => {
  const [best, worst] = crossing(waysOf(typical))!;
  const rebuild = (y: number) => costAt(waysOf(typical).find((w) => w.id === 'rebuild')!, y)!;
  const keep = (y: number) => costAt(waysOf(typical).find((w) => w.id === 'do-nothing')!, y)!;
  expect(rebuild(best)[0]).toBeCloseTo(keep(best)[1], 4);
  expect(rebuild(worst)[1]).toBeCloseTo(keep(worst)[0], 4);
  const never = option(typical, 'rebuild', { perRelease: { devDays: 50, testDays: 50 } });
  expect(crossing(waysOf(never))).toBeNull();
  const says = saysEconomics(never, 10);
  expect(says.facts.compare).toBe('Rebuilding costs more than keeping');
  expect(says.mark).toBeNull();
});

test('typical figures are called typical, the first own one is not, and a missing one is nobody’s', () => {
  const start = saysEconomics(typical, 10);
  expect(start).toMatchObject({ priced: true, allTypical: true });
  expect(start.facts.figures).toBe('All figures are typical ones');
  expect(figureNote(typical, 'devDayRate', true).own).toBe(false);

  const one = own({ devDayRate: 1200 });
  expect(saysEconomics(one, 10)).toMatchObject({ allTypical: false, someTypical: true });
  expect(figureNote(one, 'devDayRate', true).own).toBe(true);
  expect(figureNote(one, 'testDayRate', true).own).toBe(false);
  // The yearly care alone changed is an own figure too.
  expect(saysEconomics(option(typical, 'do-nothing', { maintenanceBaselinePerYear: { devDays: 9, testDays: 9 } }), 10).allTypical).toBe(false);
  // An invited reader sees whose they are.
  expect(saysEconomics(one, 10, 'the owner’s').facts.figures).toContain('owner’s');

  const none = saysEconomics(effectiveAssumptions(initialCostAssumptions(), proposals(null)), 10);
  expect(none.priced).toBe(false);
  expect(none.facts.figures).toBe('The days are missing');
  expect(none.lead).toContain('Some figures are still missing');
  expect(JSON.stringify(none)).not.toMatch(/undefined|NaN/);
});

test('no winner, no turning point and no limit while a way has no price', () => {
  const a = option(typical, 'rebuild', { oneOff: null });
  expect(waysOf(a).find((w) => w.id === 'rebuild')!.part).toBeNull();
  const says = saysEconomics(a, 10);
  expect(says.priced).toBe(false);
  expect(says.firm).toEqual([]);
  expect(says.mark).toBeNull();
  expect(cheapest(waysOf(a), 5)).toBeNull();
  expect(costComparison(a).winner).toBeNull();
});

test('every gap the comparison holds against a way stands on the card of that way, and on no other', () => {
  const gaps: Array<[string, object]> = [
    ...typical.options.flatMap((o): Array<[string, object]> => [[o.id, { oneOff: null }], [o.id, { perRelease: null }]]),
    ['do-nothing', { maintenanceBaselinePerYear: null }],
  ];
  expect(gaps).toHaveLength(9);
  for (const [id, patch] of gaps) {
    const a = option(typical, id, patch);
    const name = `${id}: ${Object.keys(patch)[0]}`;
    const found = costComparison(a);
    expect(found.coverage.state, name).toBe('rejected');
    expect(found.winner, name).toBeNull();
    const says = saysEconomics(a, 10);
    expect(says.cards.filter((c) => c.amount === 'Not priced yet').map((c) => c.id), name).toEqual([id]);
    expect(says.cards.find((c) => c.id === id)!.text, name).toBe('its days are not complete');
    expect(says.drivers.filter((d) => d.part === null).map((d) => d.id), name).toEqual([id]);
    // Retiring takes no part in "the cheapest that does the work".
    if (id !== 'retire') expect(says.facts.cheapest, name).toBe('No clear cheapest way that does the work');
  }
});

test('a new size changes only what is still typical', () => {
  const a = option(own({ devDayRate: 1200 }), 'rebuild', { oneOff: { low: { devDays: 7, testDays: 7 }, high: { devDays: 9, testDays: 9 } } });
  const next = withNewProposals(a, proposals(5520));
  expect(next.devDayRate).toBe(1200);
  expect(next.options.find((o) => o.id === 'rebuild')!.oneOff).toEqual({ low: { devDays: 7, testDays: 7 }, high: { devDays: 9, testDays: 9 } });
  expect(next.options.find((o) => o.id === 'retire')!.oneOff!.high.devDays).toBeGreaterThan(typical.options.find((o) => o.id === 'retire')!.oneOff!.high.devDays);
});

test('how firm: each limit is where the order really changes', () => {
  const says = saysEconomics(typical, 10);
  expect(says.firm.map((r) => r.key)).toEqual(['effort', 'care', 'years', 'standard', 'day']);
  const effort = says.firm.find((r) => r.key === 'effort')!;
  const keep = costAt(waysOf(typical).find((w) => w.id === 'do-nothing')!, 5)![0];
  const at = (scale: number) => {
    const once = typical.options.find((o) => o.id === 'rebuild')!.oneOff!;
    const a = option(typical, 'rebuild', { oneOff: { low: once.low, high: { devDays: once.high.devDays * scale, testDays: once.high.testDays * scale } } });
    return costAt(waysOf(a).find((w) => w.id === 'rebuild')!, 5)![1];
  };
  const scale = effort.limit! / effort.value;
  expect(at(scale * 0.99)).toBeLessThan(keep);
  expect(at(scale * 1.01)).toBeGreaterThan(keep);
});

test('a key-user way left empty takes no part, and one with days is priced beside the others', () => {
  const a = withKeyUserOption(typical);
  expect(waysOf(a).some((w) => w.id === KEY_USER_COST_OPTION.id)).toBe(false);
  expect(saysEconomics(a, 10).priced).toBe(true);
  const filled = option(a, KEY_USER_COST_OPTION.id, { oneOff: { low: { devDays: 0, testDays: 2 }, high: { devDays: 0, testDays: 4 } }, perRelease: { devDays: 0, testDays: 1 } });
  expect(waysOf(filled).find((w) => w.id === KEY_USER_COST_OPTION.id)!.part).not.toBeNull();
});

test('a currency with other price levels is doubted while the prices are typical', () => {
  expect(currencyDoubt(typical)).toBeNull();
  expect(currencyDoubt(own({ currency: 'JPY' }))).toBeTruthy();
});
