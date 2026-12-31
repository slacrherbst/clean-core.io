'use client';

import React from 'react';
import { Archive, ArrowLeft, ArrowRight, CalendarClock, CalendarDays, ChartLine, Coins, Database, FileQuestion, Hammer, Printer, Puzzle, Receipt, Ruler, Scale, SlidersHorizontal, Wrench } from 'lucide-react';
import {
  Card,
  Closing,
  Columns,
  ControlNote,
  CostChart,
  DefList,
  DriverBars,
  FigureInput,
  FigureRows,
  Fold,
  FoldList,
  FootNotes,
  Honest,
  IconRows,
  LimitTrack,
  Opening,
  Pill,
  Section,
  SelectField,
  Slider,
  TextButton,
  Tile,
  Try,
  UiButton,
  WithLines,
  YearCards,
  jumpTo,
  type Lines,
} from '@/components/ui393';
import { useRevealOnHash } from '@/hooks/useRevealOnHash';
import {
  BASELINE_KINDS,
  COMPARISON_KIND,
  PROPOSED_DAYS_BY_KIND,
  costAssumptionsRevision,
  effortProposalFor,
  formatUplift,
  type CostAssumptions,
  type CostOption,
  type EffortDays,
} from '@/lib/cost-assumptions';
import { DECISION_OPTION_LABELS } from '@/lib/decision-options';
import { CURRENCY_OPTIONS, currencyName, readOtherCurrency } from '@/lib/currency-options';
import { ECONOMICS_LIMITS } from '@/lib/economics-record';
import { readFigure } from '@/lib/economics-help';
import type { EconomicsPlan } from '@/lib/economics-plan';
import { costAt, currencyDoubt, effectiveAssumptions, figureNote, saysEconomics, shortTitle, waysOf, withNewProposals, type FirmRow } from '@/lib/economics-view';
import { formatLines, formatMoney, formatNumber, formatDays } from '@/lib/format';
import { withReaderOptionPatch, withReaderPatch, type TypicalProposals } from '@/lib/typical-assumptions';

/**
 * Economics (3.9.3, mock-up `economics.html`): what each way costs over the years. One pure view for the product and
 * the demo: it takes the assumptions as stored and says what a person changed; loading and saving are the page's.
 *
 * Typical figures from the first look: `assumptions` may be empty, the page then calculates with typical values and
 * says so beside every one of them. They become part of the record with the first change, or when they are kept.
 */
export interface EconomicsViewProps {
  programName: string;
  /** As stored; what is missing is filled with typical figures here. */
  assumptions: CostAssumptions;
  /** The proposals for a line count; the page passes the score of the run in. */
  proposalsFor: (loc: number | null) => TypicalProposals;
  /** The size calculated with, and the size of the program itself (`null`: no source to count). */
  loc: number | null;
  sourceLoc: number | null;
  /** Files the program loads that were not uploaded: they are not counted. */
  missingFiles: { count: number; lines: readonly number[] };
  score: number | null;
  /** The program changed after the analysis: the score describes other code. */
  scoreStale: boolean;
  /** The way to rebuild the analysis proposes, in words. */
  route: string | null;
  editable: boolean;
  onChange: (next: { assumptions: CostAssumptions; modelLoc: number | null }) => void;
  onReset: () => void;
  /** Whether a change is stored, in the page's words. */
  saved: string;
  /** Stores the typical figures as they are; absent where nothing can be stored. */
  onKeepTypical?: () => void;
  ratesSave?: React.ReactNode;
  effortSave?: React.ReactNode;
  strips?: React.ReactNode;
  keyUserEffort?: React.ReactNode;
  plan: EconomicsPlan;
  decideHref: string;
  designHref: string;
  /** The way chosen in Decide, or `null`; and what follows it. */
  chosen: string | null;
  whereNext: string;
  printFooter?: React.ReactNode;
}

const FIRM_ICON: Readonly<Record<FirmRow['key'], React.ReactNode>> = {
  effort: <Hammer size={20} aria-hidden={true} />,
  care: <Wrench size={20} aria-hidden={true} />,
  years: <CalendarDays size={20} aria-hidden={true} />,
  standard: <Puzzle size={20} aria-hidden={true} />,
  day: <Coins size={20} aria-hidden={true} />,
  size: <FileQuestion size={20} aria-hidden={true} />,
};
const OTHER = 'other';
const fin = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const readLines = (raw: string) => {
  const n = Number(raw);
  if (raw.trim() === '') return { value: null, problem: null };
  return Number.isInteger(n) && n >= 1 && n <= ECONOMICS_LIMITS.maxLoc ? { value: n, problem: null } : { value: null, problem: `A whole number from 1 to ${formatNumber(ECONOMICS_LIMITS.maxLoc)}.` };
};

export default function EconomicsView(p: EconomicsViewProps) {
  const { editable, loc, sourceLoc } = p;
  const proposals = p.proposalsFor(loc);
  const a = effectiveAssumptions(p.assumptions, proposals);
  const cur = a.currency;
  const years = a.horizonYears ?? 5;
  const span = Math.max(10, Math.ceil(years));
  const say = saysEconomics(a, span, editable ? 'your' : 'the owner’s');
  const ways = waysOf(a);
  const changed = !say.allTypical || loc !== sourceLoc;
  const cadence = a.releaseCadence;
  const modelLoc = loc === sourceLoc ? null : loc;
  const [otherOpen, setOtherOpen] = React.useState(false);
  const [otherText, setOtherText] = React.useState('');

  // An address names a place inside a folded line (`lib/choice-addresses.ts`): open it, the page scrolls there itself.
  useRevealOnHash(
    (id) => id === 'economics-effort' || id.startsWith('cost-option-'),
    () => {
      const days = document.getElementById('economics-effort');
      if (days instanceof HTMLDetailsElement) days.open = true;
    },
  );
  const openDays = () => {
    const days = document.getElementById('economics-effort');
    if (days instanceof HTMLDetailsElement) days.open = true;
    jumpTo('economics-effort');
  };

  /* ---- what a person changes becomes theirs; the rest stays marked as typical ---- */
  const commit = (next: CostAssumptions) => p.onChange({ assumptions: next, modelLoc });
  const shared = (patch: Partial<CostAssumptions>) => commit({ ...a, ...withReaderPatch(a, patch) });
  /** `null` empties a shared figure, which brings the typical one back. */
  const rate = (field: 'devDayRate' | 'testDayRate' | 'horizonYears') => (v: number | null) =>
    v === null ? commit(effectiveAssumptions({ ...a, [field]: null }, proposals)) : shared({ [field]: v });
  const cadenceIs = (v: number | null) => (v === null ? commit(effectiveAssumptions({ ...a, releaseCadence: null }, proposals)) : shared({ releaseCadence: { perYear: v, confirmed: true } }));
  const option = (o: CostOption, patch: Partial<CostOption>) =>
    commit({ ...a, options: a.options.map((x) => (x.id === o.id ? { ...x, ...withReaderOptionPatch(o, patch) } : x)) });
  const resize = (v: number | null) => {
    const next = v ?? sourceLoc;
    p.onChange({ assumptions: withNewProposals(a, p.proposalsFor(next)), modelLoc: next === sourceLoc ? null : next });
  };

  /* ---- the controls beside the picture ---- */
  const slide = (field: 'horizonYears' | 'devDayRate' | 'testDayRate' | 'releaseCadence', control: React.ReactNode) => {
    const note = figureNote(a, field, editable);
    return (
      <div data-economics-figure={field} data-economics-figure-state={note.own ? 'stated' : 'typical'}>
        {control}
        <ControlNote own={note.own}>{note.text}</ControlNote>
      </div>
    );
  };
  const dev = a.devDayRate ?? 0;
  const test = a.testDayRate ?? 0;
  const perYear = cadence?.perYear ?? 1;
  const listed = CURRENCY_OPTIONS.some((c) => c.code === cur);
  const other = readOtherCurrency(otherText);
  const controls = (
    <fieldset disabled={!editable}>
      {slide('horizonYears', <Slider label="Years to look ahead" value={years} shown={`${formatNumber(years, { maximumFractionDigits: 1 })} ${years === 1 ? 'year' : 'years'}`} min={Math.min(1, years)} max={span} step={Number.isInteger(years) ? 1 : 0.1} onChange={(v) => rate('horizonYears')(v)} />)}
      {slide('devDayRate', <Slider label="A developer day" value={dev} shown={formatMoney(dev, cur) ?? ''} min={Math.min(400, dev)} max={Math.max(2000, dev)} step={dev % 50 ? 1 : 50} onChange={(v) => rate('devDayRate')(v)} />)}
      {slide('testDayRate', <Slider label="A key-user day" value={test} shown={formatMoney(test, cur) ?? ''} min={Math.min(300, test)} max={Math.max(1500, test)} step={test % 50 ? 1 : 50} onChange={(v) => rate('testDayRate')(v)} />)}
      <div id="economics-cadence">
        {slide('releaseCadence', <Slider label="SAP upgrades a year" value={perYear} shown={formatNumber(perYear, { maximumFractionDigits: 2 }) ?? ''} min={Math.min(0.5, perYear)} max={Math.max(4, perYear)} step={(perYear * 2) % 1 ? 0.01 : 0.5} onChange={(v) => cadenceIs(v)} />)}
        {cadence && !cadence.confirmed ? (
          <ControlNote data-economics-cadence-open="">
            Entered but never confirmed, so nothing is priced with it.{' '}
            {editable ? <TextButton onClick={() => cadenceIs(cadence.perYear)}>Use {formatNumber(cadence.perYear, { maximumFractionDigits: 2 })} a year</TextButton> : null}
          </ControlNote>
        ) : null}
      </div>
      <div>
        <SelectField<string>
          label="Currency"
          showLabel
          data-cost-field="currency"
          value={otherOpen ? OTHER : cur}
          options={[
            ...CURRENCY_OPTIONS.map((c) => ({ value: c.code, label: `${c.name} (${c.code})` })),
            ...(listed ? [] : [{ value: cur, label: currencyName(cur) ? `${currencyName(cur)} (${cur})` : cur }]),
            { value: OTHER, label: 'Other currency…' },
          ]}
          onChange={(v) => {
            setOtherOpen(v === OTHER);
            setOtherText('');
            if (v !== OTHER) shared({ currency: v });
          }}
        />
        {otherOpen ? (
          <div className="u3-field mt-2" data-economics-currency-other="">
            <input
              className="u3-fig"
              aria-label="Three-letter code of the currency"
              placeholder="NOK"
              maxLength={3}
              autoCapitalize="characters"
              spellCheck={false}
              data-cost-field="currency-other"
              value={otherText}
              aria-invalid={other.kind === 'invalid' && otherText.length === 3 ? true : undefined}
              onChange={(e) => {
                const text = e.target.value.toUpperCase();
                setOtherText(text);
                const read = readOtherCurrency(text);
                if (read.kind === 'code' || read.kind === 'listed') {
                  shared({ currency: read.code });
                  setOtherOpen(false);
                }
              }}
            />
            <small>{other.kind === 'invalid' && otherText.length === 3 ? other.problem : 'Its three-letter ISO code.'}</small>
          </div>
        ) : null}
        {currencyDoubt(a) ? <ControlNote>{currencyDoubt(a)}</ControlNote> : null}
      </div>
      <div>
        {editable ? (
          <span data-economics-reset="">{changed ? <TextButton onClick={p.onReset}>Back to the typical figures</TextButton> : <ControlNote>These are the typical figures.</ControlNote>}</span>
        ) : (
          <ControlNote>Read-only. These are the owner’s figures.</ControlNote>
        )}
        {p.ratesSave}
      </div>
    </fieldset>
  );

  /* ---- the days ---- */
  const fig = (o: CostOption, field: string, label: string, value: number | null | undefined, write: (v: number | null) => void, part: 'effort' | 'baseline' | 'deferral' = 'effort') => (
    <FigureInput
      key={field}
      label={`${o.label}, ${label}`}
      value={fin(value)}
      read={(raw, bad) => readFigure(raw, part === 'deferral' ? 'deferral' : 'days', bad)}
      onCommit={write}
      own={!(o.typical ?? []).includes(part) && fin(value) !== null && o.effortSource === 'stated'}
      disabled={!editable}
      placeholder={part === 'deferral' ? 'number' : 'days'}
      data-cost-field={`${o.id}-${field}`}
    />
  );
  const rows = a.options.map((o) => {
    const keyUser = o.kind === 'keyuser';
    const proposed = keyUser ? null : effortProposalFor(proposals.effort, o.kind);
    const f = keyUser ? null : PROPOSED_DAYS_BY_KIND[o.kind];
    const empty = { devDays: keyUser ? 0 : NaN, testDays: NaN };
    const once = (key: keyof EffortDays, bound: 'low' | 'high') => (v: number | null) => {
      const now = o.oneOff ?? { low: { ...empty }, high: { ...empty } };
      const value = v ?? proposed?.oneOff[bound][key] ?? NaN;
      const next = { low: { ...now.low }, high: { ...now.high } };
      next[bound][key] = value;
      // The lower figure is never above the upper one: the other end moves along.
      const far = bound === 'low' ? 'high' : 'low';
      if (Number.isFinite(value) && Number.isFinite(next[far][key]) && (bound === 'low' ? value > next.high[key] : value < next.low[key])) next[far][key] = value;
      option(o, { oneOff: next, effortSource: 'stated' });
    };
    const each = (key: keyof EffortDays) => (v: number | null) => option(o, { perRelease: { ...(o.perRelease ?? empty), [key]: v ?? proposed?.perRelease[key] ?? NaN }, effortSource: 'stated' });
    const care = (key: keyof EffortDays) => (v: number | null) =>
      option(o, { maintenanceBaselinePerYear: { ...(o.maintenanceBaselinePerYear ?? empty), [key]: v ?? proposals.baseline?.perYear[key] ?? NaN }, baselineSource: 'stated' });
    const nothingOnce = f ? f.oneOffDevHigh === 0 && f.oneOffTestHigh === 0 && (o.oneOff === null || (o.oneOff.high.devDays === 0 && o.oneOff.high.testDays === 0)) && proposed !== null : false;
    const nothingEach = f ? f.perReleaseDev === 0 && f.perReleaseTest === 0 && (o.perRelease === null || (o.perRelease.devDays === 0 && o.perRelease.testDays === 0)) && proposed !== null : false;
    return {
      key: o.id,
      id: `cost-option-${o.id}`,
      title: o.label,
      'data-cost-option': o.id,
      groups: [
        ...(keyUser
          ? []
          : [
              {
                title: 'Once, developer',
                fields: nothingOnce ? [] : [fig(o, 'oneoff-low-dev', 'once, developer, lower days', o.oneOff?.low.devDays, once('devDays', 'low')), fig(o, 'oneoff-high-dev', 'once, developer, upper days', o.oneOff?.high.devDays, once('devDays', 'high'))],
              },
            ]),
        {
          title: keyUser ? 'Once, key user' : 'Once, test',
          fields: nothingOnce ? [] : [fig(o, 'oneoff-low-test', 'once, test, lower days', o.oneOff?.low.testDays, once('testDays', 'low')), fig(o, 'oneoff-high-test', 'once, test, upper days', o.oneOff?.high.testDays, once('testDays', 'high'))],
        },
        {
          title: keyUser || nothingEach ? 'Per SAP upgrade' : 'Per SAP upgrade: developer, test',
          join: 'and',
          fields: nothingEach
            ? []
            : [
                ...(keyUser ? [] : [fig(o, 'per-release-dev', 'per SAP upgrade, developer days', o.perRelease?.devDays, each('devDays'))]),
                fig(o, 'per-release-test', 'per SAP upgrade, test days', o.perRelease?.testDays, each('testDays')),
              ],
        },
        {
          title: BASELINE_KINDS.has(o.kind) ? 'Yearly care: developer, test' : 'Yearly care',
          join: 'and',
          fields: BASELINE_KINDS.has(o.kind)
            ? [
                fig(o, 'baseline-dev', 'yearly care, developer days', o.maintenanceBaselinePerYear?.devDays, care('devDays'), 'baseline'),
                fig(o, 'baseline-test', 'yearly care, test days', o.maintenanceBaselinePerYear?.testDays, care('testDays'), 'baseline'),
              ]
            : [],
        },
      ],
      note:
        o.kind === COMPARISON_KIND ? (
          <div className="u3-size">
            <span>SAP upgrades that keeping it holds back, if you know. This is noted, not priced.</span>
            {fig(
              o,
              'upgrade-delay',
              'SAP upgrades held back',
              o.upgradeDelay?.state === 'stated' ? o.upgradeDelay.value.releasesDeferred : null,
              (v) => option(o, { upgradeDelay: v === null ? { state: 'not-determined', reason: 'nobody has established how far the upgrade would slip' } : { state: 'stated', value: { releasesDeferred: v } } }),
              'deferral',
            )}
          </div>
        ) : keyUser ? (
          'Key-user days only: nothing is built in code. We propose no days for it, so it is left out until you enter yours.'
        ) : undefined,
    };
  });
  const exact = (field: 'devDayRate' | 'testDayRate' | 'horizonYears', name: string, label: string, kind: 'rate' | 'horizon') => (
    <FigureInput label={label} value={a[field]} read={(raw, bad) => readFigure(raw, kind, bad)} onCommit={rate(field)} own={!(a.typical ?? []).includes(field)} disabled={!editable} data-cost-field={name} />
  );

  const size = sourceLoc === null ? 'No lines to count' : `${formatLines(loc)} lines`;
  const missing = p.missingFiles.count;
  // Each line by itself: two numbers side by side would read as a range.
  const missingAt: Lines = p.missingFiles.lines.map((l) => [l, l] as const);
  const files = missing === 1 ? 'One file is' : `${missing === 2 ? 'Two' : missing === 3 ? 'Three' : formatNumber(missing)} files are`;
  const uplift = proposals.baseline?.score !== null && proposals.baseline ? Math.round((proposals.baseline.uplift - 1) * 100) : null;
  const deferred = a.options.find((o) => o.kind === COMPARISON_KIND)?.upgradeDelay;
  const lines = ways
    .filter((w) => w.part)
    .map((w) => ({ key: w.id, title: w.title, short: w.kind === 'standard' ? 'Standard' : shortTitle(w), colour: w.colour, from: costAt(w, 0)!, to: costAt(w, span)! }));
  const cards = say.cards.map((c) => ({ key: c.id, title: c.title, amount: c.amount, text: c.text, colour: c.colour, 'data-economics-cost': c.id }));

  return (
    <div data-economics-page={say.priced ? 'priced' : 'needs-figures'} data-economics-typical={say.allTypical ? 'all' : say.someTypical ? 'some' : 'none'}>
      {p.strips}
      <div id="economics-answer">
        <Opening
          eyebrow={p.programName}
          title="What does each way cost over the years?"
          lead={<span data-economics-answer="">{say.lead}</span>}
          actions={
            <>
              <UiButton variant="primary" icon={<ChartLine />} jump="economics-compare">
                See the cost over time
              </UiButton>
              <UiButton variant="secondary" icon={<Scale />} jump="economics-firm">
                How firm is this?
              </UiButton>
            </>
          }
          factsTitle={`Over ${formatNumber(years, { maximumFractionDigits: 1 })} ${years === 1 ? 'year' : 'years'}, in short`}
          facts={[
            { icon: <Archive size={20} aria-hidden={true} />, title: say.facts.keep, text: 'For testing and repairs at SAP upgrades, and for yearly care.' },
            { icon: <Hammer size={20} aria-hidden={true} />, title: say.facts.compare, text: say.facts.pay },
            { icon: <Puzzle size={20} aria-hidden={true} />, title: say.facts.cheapest, text: say.facts.cheapestText },
            { icon: <Ruler size={20} aria-hidden={true} />, title: say.facts.figures, text: say.facts.figuresText },
          ]}
        />
      </div>

      <Section id="economics-compare" data-shot="economics-chart" title="The cost, year by year" sub={editable ? 'Move the figures to your own situation. Drag in the picture to look at another year.' : 'The figures the owner of this project calculates with.'}>
        <div id="economics-assumptions" className="u3-money">
          <Try side={300} controls={controls}>
            <p className="u3-headline" aria-live="polite">
              {say.headline}
            </p>
            {lines.length > 0 ? (
              <CostChart
                lines={lines}
                span={span}
                year={years}
                onYear={editable ? (v) => rate('horizonYears')(v) : undefined}
                mark={say.mark ? { from: say.mark[0], to: say.mark[1], label: 'Rebuild starts to pay off here', short: 'Rebuild starts to pay off' } : null}
                describe={say.describe}
                number={(v) => formatNumber(v, { maximumFractionDigits: 1 }) ?? ''}
              />
            ) : (
              <Honest
                icon={<Ruler />}
                title="No amount yet"
                text={sourceLoc === null ? 'This program has no lines to count, so we cannot propose any days. Enter them yourself and every way gets a price.' : 'A figure is missing that every amount needs.'}
                actions={
                  <UiButton icon={<SlidersHorizontal />} onClick={openDays}>
                    Enter the days
                  </UiButton>
                }
              />
            )}
            <YearCards items={cards} />
          </Try>
        </div>
      </Section>

      <Section title="What drives the cost" sub={`The same amounts over ${formatNumber(years, { maximumFractionDigits: 1 })} ${years === 1 ? 'year' : 'years'}, taken apart.`}>
        <DriverBars rows={say.drivers.map((d) => ({ key: d.id, title: d.title, amount: d.amount, text: d.text, part: d.part }))} note={say.driverNote ?? undefined} />
      </Section>

      <Section id="economics-firm" title="How firm is this?" sub="No figure here was measured. This shows how wrong an assumption may be before the order of the ways changes. The bar is what we calculate with, the mark is the limit.">
        {say.firm.length > 0 ? (
          <IconRows
            label="How firm the figures are"
            columns={['The assumption', 'We calculate with', 'Where the order changes']}
            widths={[1.2, 0.8, 1.6]}
            rows={[
              ...say.firm.map((r) => ({
                key: r.key,
                icon: FIRM_ICON[r.key],
                cells: [
                  r.title,
                  r.now,
                  <div key="limit" data-economics-limit={r.key}>
                    <b>{r.strong}</b> {r.rest}
                    <LimitTrack value={r.value} limit={r.limit} />
                  </div>,
                ],
              })),
              {
                key: 'size',
                icon: FIRM_ICON.size,
                none: true,
                cells: [
                  'Size of the program',
                  <span key="size" data-stage-output="legacyCode">{size}</span>,
                  missing > 0 ? <WithLines key="missing" text={`Every way could cost more: ${files.toLowerCase()} missing, so the real program is larger.`} lines={missingAt} /> : 'The days follow from the number of lines. A program that is harder than its size suggests costs more.',
                ],
              },
            ]}
          />
        ) : (
          <Honest icon={<Scale />} title="Nothing to compare yet" text="Keeping and rebuilding both need a price before a limit can be shown." />
        )}
      </Section>

      <Section title="What these figures leave out" sub="We cannot price these from the code. Add them in your own business case.">
        <div className="u3-stay">
        <Columns of={3}>
          <Card pad>
            <Tile>
              <CalendarClock size={20} aria-hidden={true} />
            </Tile>
            <h3 className="mt-3">A later SAP upgrade</h3>
            <p className="u3-small mt-1">
              {deferred?.state === 'stated' && deferred.value.releasesDeferred > 0
                ? `The old program holds back ${formatNumber(deferred.value.releasesDeferred, { maximumFractionDigits: 1 })} SAP ${deferred.value.releasesDeferred === 1 ? 'upgrade' : 'upgrades'}, by ${editable ? 'your' : 'the owner’s'} own figure. Keeping it costs more than shown.`
                : 'If the old program holds back your next upgrade, keeping it costs more than shown.'}
            </p>
          </Card>
          <Card pad>
            <Tile>
              <Receipt size={20} aria-hidden={true} />
            </Tile>
            <h3 className="mt-3">Licences and running costs</h3>
            <p className="u3-small mt-1">SAP standard functions or a cloud platform may need a licence you do not have yet.</p>
          </Card>
          <Card pad>
            <Tile>
              <Database size={20} aria-hidden={true} />
            </Tile>
            <h3 className="mt-3">Old data and training</h3>
            <p className="u3-small mt-1">Moving old data over, and showing people a new way to work.</p>
          </Card>
        </Columns>
        </div>
      </Section>

      <Section title="Behind the figures" sub={editable ? 'Change the days, or read how every amount is made.' : 'The days behind the amounts, and how every amount is made.'}>
        <FoldList>
          <Fold id="economics-effort" title={editable ? 'Change the effort in days' : 'The effort in days'} data-economics-fold="effort">
            <p className="u3-prose">
              {sourceLoc === null
                ? 'There are no lines to count, so no days are proposed. Enter yours and every amount on this page follows.'
                : 'These days are proposed from the size of the program, with fixed factors nobody measured. Change one and it becomes yours. Every amount on this page follows.'}{' '}
              {p.effortSave}
            </p>
            {sourceLoc !== null ? (
              <div className="u3-size">
                <b>Lines of code to calculate with</b>
                <FigureInput label="Lines of code to calculate with" value={loc} read={readLines} onCommit={resize} own={loc !== sourceLoc} disabled={!editable} data-economics-model-size="" />
                {loc !== sourceLoc ? <span className="u3-fine m-0">The program itself has {formatLines(sourceLoc)} lines.</span> : null}
              </div>
            ) : null}
            <FigureRows
              rows={[
                ...rows,
                {
                  key: 'prices',
                  title: 'Exact prices and period',
                  groups: [
                    { title: `A developer day, ${cur}`, fields: [exact('devDayRate', 'dev-day-rate', 'Price of a developer day', 'rate')] },
                    { title: `A key-user day, ${cur}`, fields: [exact('testDayRate', 'test-day-rate', 'Price of a key-user day', 'rate')] },
                    { title: 'Years to look ahead', fields: [exact('horizonYears', 'horizon-years', 'Years to look ahead', 'horizon')] },
                    {
                      title: 'SAP upgrades a year',
                      fields: [<FigureInput key="cadence" label="SAP upgrades a year" value={cadence?.perYear ?? null} read={(raw, bad) => readFigure(raw, 'cadence', bad)} onCommit={cadenceIs} own={!(a.typical ?? []).includes('releaseCadence')} disabled={!editable} data-cost-field="release-cadence" />],
                    },
                  ],
                },
              ]}
            />
            {p.keyUserEffort}
          </Fold>

          <Fold title="What the figures rest on" id="economics-rest" data-economics-rest-on="">
            <DefList
              items={[
                {
                  term: 'Size',
                  text:
                    sourceLoc === null
                      ? 'There is no program text to count, so no days are proposed.'
                      : `${loc === sourceLoc ? `${formatLines(sourceLoc)} lines, counted in the program.` : `${formatLines(loc)} lines, ${editable ? 'your' : 'the owner’s'} figure. The program itself has ${formatLines(sourceLoc)}.`}${missing > 0 ? ` ${missing === 1 ? 'One more file was' : `${formatNumber(missing)} more files were`} not uploaded and ${missing === 1 ? 'is' : 'are'} not counted.` : ''}`,
                  lines: missing > 0 ? missingAt : null,
                  'data-economics-rest': 'lines',
                },
                {
                  term: 'Distance to a clean core',
                  text:
                    p.score === null
                      ? 'No score for this program, so the yearly care of the old program is proposed without one.'
                      : p.scoreStale
                        ? `The score of ${p.score} belongs to a previous source of this program. It is not used here until a new analysis.`
                        : `${p.score} of 100, from the analysis.${uplift ? ` It raises the yearly care of the old program by ${uplift} %. Code further away costs more to look after.` : ''}`,
                  'data-economics-rest': 'score',
                },
                { term: 'Days', text: 'Fixed factors per 1,000 lines. Typical figures, not measured in your company.' },
                { term: 'Way to rebuild', text: p.route ? `The analysis proposes: ${p.route}. The days are the same for any other way to rebuild.` : 'The days are the same for every way to rebuild.', 'data-economics-rest': 'route' },
                {
                  term: 'Saved',
                  text: (
                    <>
                      {p.saved}{' '}
                      {p.onKeepTypical ? (
                        <TextButton onClick={p.onKeepTypical} data-economics-use-typical="">
                          Keep the typical figures with this project
                        </TextButton>
                      ) : null}
                    </>
                  ),
                },
              ]}
            />
          </Fold>

          <Fold title="How it is calculated" id="economics-how" data-economics-how="">
            <DefList
              items={[
                { term: 'One way', text: 'What it takes once, plus the work at each SAP upgrade, plus the yearly care if the old program stays.' },
                { term: 'Days to money', text: 'Developer days at your developer price, test days at your key-user price.' },
                { term: 'Ranges', text: 'Only the one-time work has a range. Amounts are rounded outward, so the range shown is never too narrow.' },
                { term: 'Which one is lowest', text: 'A way counts as lower only if even its upper figure is below the lower figure of the other. If ranges overlap, the page says so and names no winner.' },
                { term: 'No price growth', text: 'Prices of a day stay the same over the years. No interest is added.' },
                {
                  term: 'Days per 1,000 lines',
                  text: (
                    <ul className="m-0 list-none p-0" data-economics-factors="">
                      {(['do-nothing', 'rebuild', 'standard', 'retire'] as const).map((k) => {
                        const f = PROPOSED_DAYS_BY_KIND[k];
                        const named = a.options.find((o) => o.kind === k)?.label ?? k;
                        const r = (lo: number, hi: number) => (lo === hi ? formatDays(lo) : `${formatDays(lo)} to ${formatDays(hi)}`);
                        const parts = [
                          f.oneOffDevHigh + f.oneOffTestHigh > 0 ? `once ${r(f.oneOffDevLow, f.oneOffDevHigh)} developer and ${r(f.oneOffTestLow, f.oneOffTestHigh)} test days` : null,
                          f.perReleaseDev + f.perReleaseTest > 0 ? `per upgrade ${formatDays(f.perReleaseDev)} developer and ${formatDays(f.perReleaseTest)} test days` : null,
                        ].filter(Boolean);
                        return (
                          <li key={k} data-economics-factor={k}>
                            {named}: {parts.join(', ')}.
                          </li>
                        );
                      })}
                    </ul>
                  ),
                },
                ...(proposals.baseline
                  ? [
                      {
                        term: 'Yearly care of the old program',
                        text: `${formatDays(proposals.baseline.perYear.devDays)} developer and ${formatDays(proposals.baseline.perYear.testDays)} test days a year for this size${proposals.baseline.score !== null ? `, raised ${formatUplift(proposals.baseline.uplift)} for the score of ${proposals.baseline.score}` : ''}.`,
                        'data-economics-baseline-formula': '',
                      },
                    ]
                  : []),
              ]}
              note={
                <>
                  Name of this set of figures, kept with a decision:{' '}
                  <code data-cost-revision="" className="break-all font-cc-mono">
                    {costAssumptionsRevision(a)}
                  </code>
                </>
              }
            />
          </Fold>

          <Fold title={p.plan.origin === 'model' ? 'Action plan from a language model' : 'Action plan from a language model: none for this program'} id="economics-model" data-business-value-plan={p.plan.origin}>
            <p className="u3-prose" data-action-plan-origin={p.plan.origin}>
              {p.plan.origin === 'model' ? (
                <>
                  <Pill tone="draft">AI-generated draft</Pill> Written by a language model with the analysis and not checked. It prices nothing.
                </>
              ) : (
                <>
                  <Pill>General advice</Pill> A language model can write a plan with the analysis. Here it wrote none. These steps are the same for every program and price nothing.
                </>
              )}
            </p>
            <ol className="u3-num">
              {p.plan.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            {p.plan.assetScore !== null || p.plan.debtLevel || p.plan.drivers.length > 0 ? (
              <DefList
                items={[
                  ...(p.plan.assetScore !== null ? [{ term: 'Value of the old code', text: `${p.plan.assetScore} of 100, the model’s estimate. It puts no money on it.` }] : []),
                  ...(p.plan.debtLevel ? [{ term: 'Technical debt', text: `${p.plan.debtLevel}, the model’s estimate.` }] : []),
                  ...(p.plan.drivers.length > 0 ? [{ term: 'What makes it valuable', text: p.plan.drivers.join('. ') }] : []),
                ]}
              />
            ) : null}
          </Fold>
        </FoldList>
      </Section>

      <Closing
        data-economics-where-next=""
        title={!p.chosen ? 'Next: decide which way to take' : p.chosen === DECISION_OPTION_LABELS.retire ? 'Nothing to build on this way.' : p.chosen === 'Rebuild' ? 'Next: what would the new solution look like?' : 'Next: see what your choice means'}
        text={
          <>
            {p.chosen ? null : 'The lowest cost is not the decision by itself. '}
            <span data-economics-where-next-after="">{p.whereNext}</span>
          </>
        }
        actions={
          p.chosen ? (
            <>
              <UiButton icon={<ArrowLeft />} href={p.decideHref} data-economics-decide="">
                Back to Decide
              </UiButton>
              {p.chosen === DECISION_OPTION_LABELS.retire ? null : (
                <UiButton variant="primary" iconEnd={<ArrowRight />} href={p.designHref} data-economics-design-link="">
                  Open Design
                </UiButton>
              )}
            </>
          ) : (
            <>
              <UiButton iconEnd={<ArrowRight />} href={p.designHref} data-economics-design-link="">
                Open Design
              </UiButton>
              <UiButton variant="primary" icon={<ArrowLeft />} href={p.decideHref} data-economics-decide="">
                Go to Decide
              </UiButton>
            </>
          )
        }
      />
      <FootNotes
        items={[
          'A simulation, not a quote. The size is counted in the program code; if there are no lines to count, no amount is shown until you enter days yourself.',
          <TextButton key="print" onClick={() => window.print()} data-economics-print="">
            <span className="inline-flex items-center gap-1">
              <Printer size={14} aria-hidden={true} /> Print the comparison
            </span>
          </TextButton>,
        ]}
      />
      {p.printFooter}
    </div>
  );
}
