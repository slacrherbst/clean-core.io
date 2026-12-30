/**
 * What the Economics page says about a set of assumptions (3.9.3): the ways with their cost in any year, the sentences,
 * the drivers and the limits. Pure, so the product and the demo say the same and `tests/economics-view.spec.ts` can
 * check it without a page.
 *
 * It prices nothing itself. Every amount comes from `optionCost` (`lib/cost-assumptions.ts`); a year other than the one
 * compared over is the same sum with more or fewer years in it, because prices of a day do not change over time.
 *
 * Typical figures at once (3.9.3, replaces "no amount until the reader asks", ADR-144): what nobody stated is filled
 * with a typical value and marked as one. Nothing of it is stored until the reader changes a figure or keeps them.
 */
import {
  COMPARISON_KIND,
  optionCost,
  optionLeftOpen,
  type CostAssumptions,
  type CostOption,
  type EffortDays,
  type OptionKind,
} from './cost-assumptions';
import { formatDays, formatMoney, formatMoneyRangeOutward, formatNumber, roundSignificant } from './format';
import { SHARED_FIGURES, TYPICAL_SHARED, typicalPatch, usesTypical, type TypicalProposals } from './typical-assumptions';

export type Range = readonly [number, number];
export type WayKey = 'keep' | 'rebuild' | 'standard' | 'retire' | 'extra';

export interface WayCost {
  id: string;
  kind: OptionKind;
  colour: WayKey;
  title: string;
  /** `null` while the way has no price: something it needs is missing. */
  part: { once: Range; upgradesPerYear: number; carePerYear: number } | null;
  option: CostOption;
}

/** The figures the page calculates with: what is stated, and a typical value for what is not. */
export function effectiveAssumptions(a: CostAssumptions, proposals: TypicalProposals): CostAssumptions {
  return { ...a, ...typicalPatch(a, proposals) };
}

/** The same, with every part still typical taken from new proposals: another line count, for example. */
export function withNewProposals(a: CostAssumptions, proposals: TypicalProposals): CostAssumptions {
  const emptied: CostAssumptions = {
    ...a,
    options: a.options.map((o) => {
      const typical = o.typical ?? [];
      const next: CostOption = { ...o };
      if (typical.includes('effort')) Object.assign(next, { oneOff: null, perRelease: null });
      if (typical.includes('baseline')) next.maintenanceBaselinePerYear = null;
      return next;
    }),
  };
  return effectiveAssumptions(emptied, proposals);
}

const COLOUR: Readonly<Record<OptionKind, WayKey>> = {
  'do-nothing': 'keep',
  keep: 'extra',
  rebuild: 'rebuild',
  standard: 'standard',
  retire: 'retire',
  keyuser: 'extra',
};

export function waysOf(a: CostAssumptions): WayCost[] {
  const years = a.horizonYears ?? 0;
  return a.options
    .filter((o) => !optionLeftOpen(o))
    .map((option) => {
      const c = optionCost(a, option);
      return {
        id: option.id,
        kind: option.kind,
        colour: COLOUR[option.kind],
        title: option.label || option.id,
        option,
        part:
          c.oneOff && c.runningTotal !== null && c.baselineTotal !== null && years > 0
            ? { once: [c.oneOff.low, c.oneOff.high], upgradesPerYear: c.runningTotal / years, carePerYear: c.baselineTotal / years }
            : null,
      };
    });
}

export const costAt = (w: WayCost, year: number): Range | null =>
  w.part ? [w.part.once[0] + year * (w.part.upgradesPerYear + w.part.carePerYear), w.part.once[1] + year * (w.part.upgradesPerYear + w.part.carePerYear)] : null;

export const keepOf = (ways: readonly WayCost[]) => ways.find((w) => w.kind === COMPARISON_KIND) ?? null;
export const wayOf = (ways: readonly WayCost[], kind: OptionKind) => ways.find((w) => w.kind === kind) ?? null;

/** The years in which rebuilding costs as much as keeping, [at best, at worst]; `null` when it never catches up. */
export function crossing(ways: readonly WayCost[]): Range | null {
  const k = keepOf(ways)?.part;
  const r = wayOf(ways, 'rebuild')?.part;
  if (!k || !r) return null;
  const saved = k.upgradesPerYear + k.carePerYear - r.upgradesPerYear - r.carePerYear;
  // What keeping costs once stands on the other side of the balance.
  return saved > 1e-9 ? [(r.once[0] - k.once[1]) / saved, (r.once[1] - k.once[0]) / saved] : null;
}

/** The one way whose upper figure is below every other one's lower figure, or `null`. */
export function cheapest(ways: readonly WayCost[], year: number): WayCost | null {
  const priced = ways.map((w) => ({ w, c: costAt(w, year) }));
  if (priced.length < 2 || priced.some((p) => !p.c)) return null;
  return priced.find((p) => priced.every((q) => q === p || (p.c as Range)[1] < (q.c as Range)[0]))?.w ?? null;
}

const yearsText = (n: number) => `${formatNumber(n, { maximumFractionDigits: 1 })} ${n === 1 ? 'year' : 'years'}`;
const reached = (y: number) => (y <= 0 ? 'at once' : `in year ${formatNumber(Math.max(1, Math.ceil(y - 1e-9)))}`);
const about = (v: number, cur: string) => `about ${formatMoney(roundSignificant(v, 0), cur)}`;
const SHORT: Partial<Record<OptionKind, string>> = { standard: 'SAP standard' };
export const shortTitle = (w: Pick<WayCost, 'kind' | 'title'>) => SHORT[w.kind] ?? w.title;

export function amountText(r: Range | null, cur: string): string {
  if (!r) return 'Not priced yet';
  if (r[1] <= 0) return 'Nothing';
  if (r[1] - r[0] < 1) return about(r[0], cur).replace(/^a/, 'A');
  return formatMoneyRangeOutward({ low: r[0], high: r[1] }, cur) ?? 'Not priced yet';
}
const inText = (s: string) => s.replace(/^About /, 'about ').replace(/^Nothing$/, 'nothing');

export interface YearCard {
  id: string;
  title: string;
  colour: WayKey;
  amount: string;
  text: string;
}
export interface FirmRow {
  key: 'effort' | 'care' | 'years' | 'standard' | 'day' | 'size';
  title: string;
  now: string;
  strong: string;
  rest: string;
  value: number;
  limit: number | null;
}
export interface EconomicsSaying {
  /** Every way has a price. */
  priced: boolean;
  /** `true` while nothing on the page was stated by a person. */
  allTypical: boolean;
  someTypical: boolean;
  lead: string;
  headline: string;
  facts: { keep: string; compare: string; pay: string; cheapest: string; cheapestText: string; figures: string; figuresText: string };
  cards: YearCard[];
  drivers: Array<{ id: string; title: string; amount: string; text: string; part: { low: number; high: number; upgrades: number; care: number } | null }>;
  driverNote: string | null;
  firm: FirmRow[];
  /** The tinted years in the chart, when rebuilding overtakes keeping inside it. */
  mark: Range | null;
  describe: string;
}

const days = (e: EffortDays | null | undefined) => (e ? e.devDays + e.testDays : 0);

export function saysEconomics(a: CostAssumptions, span: number, owner: 'your' | 'the owner’s' = 'your'): EconomicsSaying {
  const ways = waysOf(a);
  const cur = a.currency;
  const y = a.horizonYears && a.horizonYears > 0 ? a.horizonYears : 0;
  const keep = keepOf(ways);
  const rebuild = wayOf(ways, 'rebuild');
  const kc = keep ? costAt(keep, y) : null;
  const rc = rebuild ? costAt(rebuild, y) : null;
  const priced = ways.length > 0 && ways.every((w) => w.part);
  const x = crossing(ways);
  const over = `Over ${yearsText(y)}`;

  /* ---- keep against rebuild, and when it turns ---- */
  const state = kc && rc ? (rc[1] < kc[0] ? 'less' : rc[0] > kc[1] ? 'more' : 'close') : null;
  const pay =
    !kc || !rc
      ? 'Keeping and rebuilding cannot be compared yet.'
      : !x
        ? 'With these figures, rebuilding never pays off against keeping.'
        : x[1] <= span
          ? `Rebuilding pays off ${reached(x[0])}${reached(x[0]) === reached(x[1]) ? '' : ` at best and ${reached(x[1])} at worst`}.`
          : `Rebuilding may take more than ${yearsText(span)} to pay off.`;

  /* ---- the cheapest that keeps the work done ---- */
  const doers = ways.filter((w) => w.kind !== 'retire');
  const best = cheapest(doers, y);
  const lead: string[] = [];
  if (state === 'less')
    lead.push(kc && kc[0] > 0 && (keep?.part?.once[1] ?? 0) <= 0 ? `Keeping the program costs nothing today, but more than rebuilding it within ${yearsText(y)}.` : `${over}, keeping the program costs more than rebuilding it.`);
  else if (state === 'more') lead.push(`${over}, keeping the program costs less than rebuilding it.`);
  else if (state === 'close') lead.push(`${over}, it is too close to say whether keeping or rebuilding costs less.`);
  else lead.push('Some figures are still missing, so not every way has a price.');
  if (best?.kind === 'standard') lead.push('SAP standard would cost the least and still do the work, if it covers what you need.');
  else if (!best && doers.every((w) => w.part)) lead.push('No way that keeps the work done is clearly the cheapest.');

  const marked = new Set(a.typical ?? []);
  // A figure somebody entered: there, and not marked as a typical one. A missing figure is nobody's.
  const own = (o: CostOption) => ((o.oneOff !== null || o.perRelease !== null) && !o.typical?.includes('effort')) || (o.maintenanceBaselinePerYear !== null && !o.typical?.includes('baseline'));
  const allTypical = SHARED_FIGURES.every((f) => marked.has(f)) && a.options.filter((o) => !optionLeftOpen(o)).every((o) => !own(o));
  const someTypical = usesTypical(a);

  /* ---- the cards under the chart ---- */
  const cards: YearCard[] = ways.map((w) => {
    const c = costAt(w, y);
    const text = !c
      ? 'its days are not complete'
      : w === keep
        ? 'to compare with'
        : !kc
          ? 'nothing to compare with yet'
          : kc[0] - c[1] >= 0
            ? `at least ${formatMoney(roundSignificant(kc[0] - c[1], -1), cur)} less than keeping`
            : kc[1] - c[0] <= 0
              ? `at least ${formatMoney(roundSignificant(c[0] - kc[1], -1), cur)} more than keeping`
              : 'too close to keeping to say';
    return { id: w.id, title: w.title, colour: w.colour, amount: amountText(c, cur), text };
  });

  /* ---- taken apart ---- */
  const drivers = ways.map((w) => {
    if (!w.part) return { id: w.id, title: w.title, amount: 'Not priced yet', text: 'Its days are not complete. Fill them in under “Change the effort in days”.', part: null };
    const up = w.part.upgradesPerYear * y;
    const care = w.part.carePerYear * y;
    const words: string[] = [];
    if (w.part.once[1] > 0) words.push(`Once ${inText(amountText(w.part.once, cur))}`);
    if (up > 0) words.push(`Upgrades ${about(up, cur)}`);
    if (care > 0) words.push(`Yearly care ${about(care, cur)}`);
    return { id: w.id, title: w.title, amount: amountText(costAt(w, y), cur), text: `${words.join('. ') || 'No cost with these figures'}.`, part: { low: w.part.once[0], high: w.part.once[1], upgrades: up, care } };
  });
  const kUp = (keep?.part?.upgradesPerYear ?? 0) * y;
  const kCare = (keep?.part?.carePerYear ?? 0) * y;
  const sameUp = kUp > 0 && rebuild?.part ? Math.abs(kUp - rebuild.part.upgradesPerYear * y) < 1 : false;
  const driverNote =
    [
      kUp > 0 && kUp >= kCare ? `SAP upgrades are the largest part of keeping: ${about(kUp, cur)}.` : kCare > 0 ? `Yearly care is the largest part of keeping: ${about(kCare, cur)}.` : null,
      sameUp ? 'We assume the same upgrade work after a rebuild. If your new solution needs less, rebuilding gets cheaper.' : null,
    ]
      .filter(Boolean)
      .join(' ') || null;

  return {
    priced,
    allTypical,
    someTypical,
    lead: lead.join(' '),
    headline: pay,
    facts: {
      keep: !kc ? 'Keeping has no price yet' : kc[0] <= 0 ? 'Keeping costs nothing with these figures' : `Keeping costs ${about((kc[0] + kc[1]) / 2 / y, cur)} a year`,
      compare: state === 'less' ? 'Rebuilding costs less than keeping' : state === 'more' ? 'Rebuilding costs more than keeping' : state === 'close' ? 'Rebuilding or keeping: too close to say' : 'Rebuilding has no price yet',
      pay,
      cheapest: best ? `${shortTitle(best)} is the cheapest that does the work` : 'No clear cheapest way that does the work',
      cheapestText: best?.kind === 'standard' ? 'Only if it covers your tasks. This is not checked here.' : 'Retiring is left out here, because the work would stop.',
      figures: allTypical ? (priced ? 'All figures are typical ones' : 'The days are missing') : someTypical ? `${owner === 'your' ? 'Your' : 'The owner’s'} figures are in` : `All figures are ${owner} own`,
      figuresText: allTypical ? (priced ? 'None was measured in your company.' : 'The prices are typical ones. No way has an amount yet.') : someTypical ? 'The rest are typical figures. None was measured.' : 'Estimates, not measured by this product.',
    },
    cards,
    drivers,
    driverNote,
    firm: firmRows(a, ways, y, x, span),
    mark: x && x[0] < span && x[1] > 0 && x[1] - x[0] > 0.02 ? [Math.max(0, x[0]), Math.min(span, x[1])] : null,
    describe: `Cost over ${yearsText(span)}. After ${yearsText(y)}: ${ways.map((w) => `${w.title} ${inText(amountText(costAt(w, y), cur))}`).join(', ')}.`,
  };
}

/** How wrong an assumption may be before the order of the ways changes. Only for ways that have a price. */
function firmRows(a: CostAssumptions, ways: readonly WayCost[], y: number, x: Range | null, span: number): FirmRow[] {
  const cur = a.currency;
  const keep = keepOf(ways);
  const rebuild = wayOf(ways, 'rebuild');
  const standard = wayOf(ways, 'standard');
  const k = keep?.part;
  const r = rebuild?.part;
  if (!keep || !rebuild || !k || !r || y <= 0) return [];
  const once = rebuild.option.oneOff;
  const lowDays = days(once?.low);
  const highDays = days(once?.high);
  const saved = (k.upgradesPerYear + k.carePerYear - r.upgradesPerYear - r.carePerYear) * y + k.once[0];
  const perDay = highDays > 0 ? r.once[1] / highDays : 0;
  const limitDays = perDay > 0 ? saved / perDay : 0;
  const half = (v: number, up: boolean) => formatDays((up ? Math.ceil(v * 2) : Math.floor(v * 2)) / 2);
  const roughDays = (v: number) => formatDays(v < 1 ? Math.round(v * 10) / 10 : v < 10 ? Math.round(v * 2) / 2 : Math.round(v));
  const rows: FirmRow[] = [
    {
      key: 'effort',
      title: 'Effort to rebuild',
      now: lowDays === highDays ? `${formatDays(highDays)} days` : `${half(lowDays, false)} to ${half(highDays, true)} days`,
      strong: saved > 0 && perDay > 0 ? `Up to about ${roughDays(limitDays)} days,` : 'Keeping is cheaper',
      rest: saved > 0 && perDay > 0 ? 'rebuilding stays cheaper than keeping.' : 'whatever the rebuild takes.',
      value: highDays,
      limit: saved > 0 && perDay > 0 ? limitDays : null,
    },
  ];
  const care = (r.once[1] - k.once[0]) / y + r.upgradesPerYear + r.carePerYear - k.upgradesPerYear;
  rows.push({
    key: 'care',
    title: 'Yearly care of the old program',
    now: k.carePerYear > 0 ? about(k.carePerYear, cur) : 'nothing',
    strong: care > 0 ? `Above ${about(care, cur)} a year,` : 'No effect.',
    rest: care > 0 ? 'rebuilding is cheaper even at its upper figure.' : 'Rebuilding is cheaper at any value.',
    value: k.carePerYear,
    limit: care > 0 ? care : null,
  });
  rows.push({
    key: 'years',
    title: 'How long the program is needed',
    now: yearsText(y),
    strong: x ? `Rebuilding is cheaper ${x[1] <= 0 ? 'at once' : `from year ${formatNumber(Math.max(1, Math.ceil(x[1] - 1e-9)))} on`}.` : 'No effect.',
    rest: x ? 'If the program goes sooner, do not count on it.' : 'Rebuilding does not catch up.',
    value: y,
    // A turning point far outside the picture would squeeze the bar to nothing.
    limit: x && x[1] > 0 && x[1] <= span * 3 ? x[1] : null,
  });
  if (standard?.part) {
    const s = standard.part;
    const others = ways.filter((w) => w !== standard && w.kind !== 'retire').map((w) => costAt(w, y));
    const room = others.every(Boolean) ? Math.min(...others.map((c) => (c as Range)[0])) - (s.upgradesPerYear + s.carePerYear) * y : NaN;
    if (Number.isFinite(room))
      rows.push({
        key: 'standard',
        title: 'Setting up SAP standard',
        now: inText(amountText(s.once, cur)),
        strong: room > 0 ? `Up to ${about(room, cur)},` : 'Not the cheapest',
        rest: room <= 0 ? 'at any set-up cost.' : s.once[1] <= room ? 'it stays the cheapest way that does the work.' : 'it would be the cheapest way that does the work. The upper figure is above that.',
        value: s.once[1],
        limit: room > 0 ? room : null,
      });
  }
  // Do developer days and key-user days pull the comparison the same way?
  const cadence = a.releaseCadence?.perYear ?? 0;
  const pull = (key: keyof EffortDays) =>
    y * (cadence * ((keep.option.perRelease?.[key] ?? 0) - (rebuild.option.perRelease?.[key] ?? 0)) + (keep.option.maintenanceBaselinePerYear?.[key] ?? 0)) +
    (keep.option.oneOff?.low[key] ?? 0) -
    (once?.high[key] ?? 0);
  const together = pull('devDays') * pull('testDays') >= 0;
  rows.push({
    key: 'day',
    title: 'Price of a working day',
    now: `${formatMoney(a.devDayRate, cur)} and ${formatMoney(a.testDayRate, cur)}`,
    strong: together ? 'No effect on keep or rebuild.' : 'It can change the order.',
    rest: together ? 'Both rise and fall together.' : 'Developer and key-user days pull in different directions here.',
    value: 0,
    limit: null,
  });
  return rows;
}

/** Whose figure a shared figure is, in the word under its control. */
export function figureNote(a: CostAssumptions, field: 'horizonYears' | 'devDayRate' | 'testDayRate' | 'releaseCadence', mine: boolean): { own: boolean; text: string } {
  const typical = (a.typical ?? []).includes(field);
  const word = { horizonYears: 'typical period', devDayRate: 'typical price', testDayRate: 'typical price', releaseCadence: 'typical number' }[field];
  return typical ? { own: false, text: word } : { own: true, text: mine ? 'your figure' : 'the owner’s figure' };
}

/** A typical day price is a price in euros. Said while another currency stands beside it. */
export function currencyDoubt(a: CostAssumptions): string | null {
  const typical = new Set(a.typical ?? []);
  return a.currency && a.currency !== TYPICAL_SHARED.currency.value && (typical.has('devDayRate') || typical.has('testDayRate'))
    ? 'The typical day prices are prices in euros. Check them for your currency.'
    : null;
}
