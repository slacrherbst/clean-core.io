/**
 * Decide in one go (owner decisions 25.11.2026, ADR-145): the pure half of the Decide page
 * (`components/redesign/RedesignPage.tsx`, route `/project/[id]/redesign`) and of the `decide` command
 * (`lib/project-commands.ts`, `app/api/projects/[projectId]/commands/route.ts`).
 *
 *   - **the basis** — what the page read and the command binds besides the run: the run, its evidence, the need
 *     revision the answers stand at, and the decision record on the project. The browser computes it from the
 *     decision route's answer; the server computes it again, inside the deciding transaction, from the same
 *     derivation. A different basis is a 409, nothing written (`decision-moved`), exactly as a moved fingerprint was.
 *   - **the cost line** — the four options priced once, as a simulation: on the figures stored in Economics when they
 *     price all four, else on typical assumptions computed here and never stored (owner decision 5: Economics is no
 *     station; own figures stay there).
 *
 * Pure: no React, no Firestore, no model. Client components import it: every module it imports, transitively, is
 * free of Node built-ins, Firebase and server-only packages (`sha256Hex` is the isomorphic digest) —
 * `tests/decide-client-boundary.spec.ts` walks the import graph and fails on the first that is not.
 */
import { sha256Hex } from './artefact-digest';
import { optionCost, type CostAssumptions, type CostOption } from './cost-assumptions';
import { DECISION_OPTIONS, DECISION_OPTION_LABELS, optionOfArchitecture, optionOfCostKind, type DecisionOption } from './decision-options';
import { formatDays, formatMoney, formatMoneyRangeOutward, formatNumber } from './format';
import type { ProjectDecision } from './project-decision';
import { typicalPatch, usesTypical, TYPICAL_SHARED, type TypicalProposals } from './typical-assumptions';
import type { TargetArchitectureCode } from './project-commands';

/* ------------------------------------------------------------------ basis */

/** What the basis is computed from: the decision route's answer, or the same derivation on the server. */
export interface DecideBasisSource {
  runId: string | null;
  evidenceDigest: string | null;
  /** The draft the route derives today (its `need` binding names the need revision the answers stand at). */
  draft: Pick<ProjectDecision, 'bindings'> | null;
  /** The record on the project, read back (`readStoredDecision`), or `null`. */
  stored: { fingerprint: string; status: string } | null;
  /**
   * The Economics revision the page's cost line was priced on (`EconomicsRecord.revision`), or `null` when none is
   * stored. The server compares the revision it reads in the deciding transaction (`answer.costNow.revision`): figures
   * saved in another tab after the page was read move the basis, and nothing is recorded on costs nobody was shown.
   */
  costRevision: string | null;
}

/**
 * The digest a `decide` command is bound to besides the run (ADR-145 (2)). Changes when the run, its evidence, the
 * need revision (an answer given or changed), the stored decision record or the Economics revision changes: anything
 * that would make the dialog's lines untrue. Never stored; compared in the deciding transaction only.
 */
export function decisionBasisOf(src: DecideBasisSource): string {
  const need = src.draft?.bindings.find((b) => b.key === 'need')?.revision ?? null;
  return sha256Hex(
    JSON.stringify(['decide-basis/2', src.runId ?? null, src.evidenceDigest ?? null, need, src.stored?.fingerprint ?? null, src.stored?.status ?? null, src.costRevision ?? null]),
  );
}

/* -------------------------------------------------------------- the route */

/** The codes a Rebuild can be recorded with on the Decide page: the engine's route and its one alternative. */
export const REBUILD_ROUTES: readonly TargetArchitectureCode[] = ['rap', 'cap', 'keyuser'];

/** "On-stack, RAP" — the route in the mock-up's words. */
export const ROUTE_WORDS: Readonly<Partial<Record<TargetArchitectureCode, string>>> = Object.freeze({
  rap: 'On-stack, RAP',
  cap: 'Side-by-side, CAP',
  keyuser: 'Key-user tools, no code',
  integration: 'SAP Integration Suite',
  event: 'SAP Event Mesh',
});

/** The routes a reader may pick for a Rebuild: RAP and CAP, and key user only where the engine names it. */
export function rebuildRoutes(engineRoute: TargetArchitectureCode | null): TargetArchitectureCode[] {
  return engineRoute === 'keyuser' ? ['keyuser', 'rap', 'cap'] : ['rap', 'cap'];
}

/** The architecture code a choice records: the route for a Rebuild, the option itself otherwise. */
export function codeOfChoice(option: DecisionOption, route: TargetArchitectureCode | null): TargetArchitectureCode | null {
  if (option === 'rebuild') return route && optionOfArchitecture(route) === 'rebuild' ? route : null;
  return option;
}

/**
 * Whether the choice needs a reason on the record: a departure from what the analysis indicates. For a Rebuild that
 * is another route than the engine's; for the other three, any option the analysis does not indicate. The server
 * holds the same line (`approve-architecture`'s departure check, and a decision that builds nothing rests on a sign-off
 * with its reason).
 */
export function reasonRequired(args: { option: DecisionOption; route: TargetArchitectureCode | null; indicated: DecisionOption | null; engineRoute: TargetArchitectureCode | null }): boolean {
  if (args.option === 'rebuild') return args.engineRoute !== null && args.route !== null && args.route !== args.engineRoute;
  return args.indicated !== args.option;
}

/**
 * The reason recorded when the reader follows the indication of an option that builds nothing (Keep or Retire read
 * from the evidence): no question is asked, and the record says in words why the option was chosen. Shown in the
 * dialog before anything is recorded.
 */
export function followedIndicationReason(option: DecisionOption, evidence: string): string {
  return `Follows the analysis, which indicates ${DECISION_OPTION_LABELS[option]}: ${evidence}`.slice(0, 4000);
}

/* -------------------------------------------------------------- cost line */

export interface DecideCostLine {
  /** `stored`: the figures in Economics price all four; `typical`: computed here on typical assumptions, never stored. */
  basis: 'stored' | 'typical' | 'none';
  /** Per option, the cost over the period in words, or `null` where it is not priced. */
  cost: Readonly<Record<DecisionOption, string | null>>;
  /** "5 years". */
  period: string | null;
  /** The chips under the line: what it is priced on. */
  chips: { label: string; value: string }[];
  /** Whether any of it is a typical value. */
  typical: boolean;
  /** Per option, the same cost as numbers, to compare the options; `null` where it is not priced. */
  range: Readonly<Record<DecisionOption, readonly [number, number] | null>>;
  /** What a Rebuild takes once, in days ("1.5 to 4.5 days"), or `null`. */
  rebuildDays: string | null;
}

const NO_COST: Record<DecisionOption, string | null> = { keep: null, rebuild: null, standard: null, retire: null };
const NO_RANGE: DecideCostLine['range'] = Object.freeze({ keep: null, rebuild: null, standard: null, retire: null });

function costOptionOf(a: CostAssumptions, option: DecisionOption): CostOption | undefined {
  const matching = a.options.filter((o) => optionOfCostKind(o.kind) === option && o.kind !== 'keyuser');
  return matching.find((o) => o.kind === 'do-nothing') ?? matching[0];
}

function costsOf(a: CostAssumptions): Record<DecisionOption, string | null> {
  const out: Record<DecisionOption, string | null> = { ...NO_COST };
  for (const option of DECISION_OPTIONS) {
    const pick = costOptionOf(a, option);
    if (!pick) continue;
    const c = optionCost(a, pick);
    out[option] = c.total ? formatMoneyRangeOutward(c.total, a.currency) : null;
  }
  return out;
}

function rangesOf(a: CostAssumptions): Record<DecisionOption, readonly [number, number] | null> {
  const out: Record<DecisionOption, readonly [number, number] | null> = { ...NO_RANGE };
  for (const option of DECISION_OPTIONS) {
    const pick = costOptionOf(a, option);
    const total = pick ? optionCost(a, pick).total : null;
    out[option] = total ? [total.low, total.high] : null;
  }
  return out;
}

function rebuildDaysOf(a: CostAssumptions): string | null {
  const once = costOptionOf(a, 'rebuild')?.oneOff;
  if (!once) return null;
  const low = once.low.devDays + once.low.testDays;
  const high = once.high.devDays + once.high.testDays;
  if (!Number.isFinite(low) || !Number.isFinite(high) || high <= 0) return null;
  // Half days, rounded outward, as Economics says it.
  return low === high ? `${formatDays(high)} days` : `${formatDays(Math.floor(low * 2) / 2)} to ${formatDays(Math.ceil(high * 2) / 2)} days`;
}

function chipsOf(a: CostAssumptions): DecideCostLine['chips'] {
  const chips: DecideCostLine['chips'] = [];
  const dev = formatMoney(a.devDayRate, a.currency);
  const test = formatMoney(a.testDayRate, a.currency);
  if (dev) chips.push({ label: 'Developer day', value: dev });
  if (test) chips.push({ label: 'Key-user day', value: test });
  if (typeof a.horizonYears === 'number') chips.push({ label: 'Period', value: `${formatNumber(a.horizonYears)} years` });
  if (a.releaseCadence) {
    const n = a.releaseCadence.perYear;
    chips.push({ label: 'Releases', value: `${formatNumber(n, { maximumFractionDigits: 2 })} a year` });
  }
  return chips;
}

/**
 * The cost line of the Decide page. `stored` is the Economics record's assumptions (restored), `seed` the four empty
 * options Economics starts from, `proposals` the size proposals of the source (`proposeEffort`,
 * `proposeMaintenanceBaseline`). Stored figures win where they price all four options; otherwise the line is priced on
 * typical assumptions alone, from the empty seed, so a line labelled typical never mixes in a stored figure. Nothing is
 * written.
 */
export function decideCostLine(args: { stored: CostAssumptions | null; seed: CostAssumptions; proposals: TypicalProposals }): DecideCostLine {
  const { basis, assumptions } = costBasisOf(args);
  if (!assumptions) return { basis: 'none', cost: NO_COST, period: null, chips: [], typical: false, range: NO_RANGE, rebuildDays: null };
  return { basis, cost: costsOf(assumptions), period: yearsOf(assumptions), chips: chipsOf(assumptions), typical: basis === 'typical' || usesTypical(assumptions), range: rangesOf(assumptions), rebuildDays: rebuildDaysOf(assumptions) };
}

/** The assumptions the four options are priced on: the stored ones where they price all four, else typical ones. */
export function costBasisOf(args: { stored: CostAssumptions | null; seed: CostAssumptions; proposals: TypicalProposals }): { basis: DecideCostLine['basis']; assumptions: CostAssumptions | null } {
  if (args.stored) {
    const cost = costsOf(args.stored);
    if (DECISION_OPTIONS.every((o) => cost[o] !== null)) return { basis: 'stored', assumptions: args.stored };
  }
  const filled: CostAssumptions = { ...args.seed, ...typicalPatch(args.seed, args.proposals) };
  const cost = costsOf(filled);
  return DECISION_OPTIONS.some((o) => cost[o] !== null) ? { basis: 'typical', assumptions: filled } : { basis: 'none', assumptions: null };
}

export interface WayAmount {
  option: DecisionOption;
  low: number;
  high: number;
  /** "about EUR 19,000", "EUR 11,000–15,000". */
  amount: string;
}

/** The four options priced with a reader's own years and day price (Analyze, Management). Nothing is stored. */
export function waysCost(a: CostAssumptions, own: { years: number; devDayRate: number }): WayAmount[] {
  const now: CostAssumptions = { ...a, horizonYears: own.years, devDayRate: own.devDayRate };
  return DECISION_OPTIONS.flatMap((option) => {
    const pick = costOptionOf(now, option);
    const total = pick ? optionCost(now, pick).total : null;
    const amount = total ? formatMoneyRangeOutward(total, now.currency) : null;
    return total && amount ? [{ option, low: total.low, high: total.high, amount }] : [];
  });
}

function yearsOf(a: CostAssumptions): string | null {
  return typeof a.horizonYears === 'number' ? `${formatNumber(a.horizonYears)} years` : null;
}

/** The period of the typical assumptions, for the line's title before anything is computed. */
export const TYPICAL_PERIOD = `${TYPICAL_SHARED.horizonYears.value} years`;
