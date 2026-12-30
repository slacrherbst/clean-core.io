/**
 * The ways a project prices, by name, and what a proposal fills in them (roadmap 7.4, ADR-079). The Economics page
 * draws them (`components/economics/EconomicsView.tsx`); this module holds no screen. No figure here is a default:
 * every effort starts empty, and a typical one is marked as typical (`lib/typical-assumptions.ts`).
 */
import {
  BASELINE_KINDS,
  COMPARISON_KIND,
  COST_ASSUMPTIONS_VERSION,
  effortProposalFor,
  emptyCostAssumptions,
  type BaselineProposal,
  type CostAssumptions,
  type CostOption,
  type EffortProposal,
} from '@/lib/cost-assumptions';
import { DECISION_OPTION_LABELS } from '@/lib/decision-options';

/**
 * The options the panel offers, by name only — the four answers of the program
 * decision (ADR-079, `lib/decision-options.ts`). A label is not a figure: every
 * effort below starts empty.
 *
 * *Keep* is the comparison option 7.4 requires — "Do nothing" is Keep (owner,
 * 06.10.2026). It keeps the stored id and kind `do-nothing`, which every stored
 * cost revision and its fingerprint carry, and carries the maintenance baseline
 * and the upgrade deferral. A stored record from before ADR-079 still holds its
 * own options and is shown as it was stored.
 */
const SEED_OPTIONS: CostOption[] = [
  {
    id: 'do-nothing',
    kind: COMPARISON_KIND,
    label: DECISION_OPTION_LABELS.keep,
    oneOff: null,
    perRelease: null,
    maintenanceBaselinePerYear: null,
    upgradeDelay: null,
    effortSource: 'stated',
  },
  {
    id: 'rebuild',
    kind: 'rebuild',
    label: DECISION_OPTION_LABELS.rebuild,
    oneOff: null,
    perRelease: null,
    maintenanceBaselinePerYear: null,
    upgradeDelay: null,
    effortSource: 'stated',
  },
  {
    id: 'standard',
    kind: 'standard',
    label: DECISION_OPTION_LABELS.standard,
    oneOff: null,
    perRelease: null,
    maintenanceBaselinePerYear: null,
    upgradeDelay: null,
    effortSource: 'stated',
  },
  {
    id: 'retire',
    kind: 'retire',
    label: DECISION_OPTION_LABELS.retire,
    oneOff: null,
    perRelease: null,
    maintenanceBaselinePerYear: null,
    upgradeDelay: null,
    effortSource: 'stated',
  },
];

/**
 * The assumptions the stage starts from: every figure absent, the four options
 * by name only. The page holds them; this module only says what they are.
 */
export function initialCostAssumptions(): CostAssumptions {
  return { ...emptyCostAssumptions(), version: COST_ASSUMPTIONS_VERSION, options: SEED_OPTIONS };
}

/**
 * Roadmap 3.0.19 (owner decision 19.10.2026): key user as its own cost option,
 * beside Rebuild (which is unchanged) — offered only where the signed run's
 * engine read a key-user part. By name only, like every seed: its days are the
 * reader's key-user days, priced with the test/key-user day rate, and nothing
 * proposes them. Assumptions that already hold one are returned as they are.
 */
export const KEY_USER_COST_OPTION: CostOption = {
  id: 'keyuser',
  kind: 'keyuser',
  label: 'Rebuild with key-user tools (configured, no code)',
  oneOff: null,
  perRelease: null,
  maintenanceBaselinePerYear: null,
  upgradeDelay: null,
  effortSource: 'stated',
};

export function withKeyUserOption(assumptions: CostAssumptions): CostAssumptions {
  if (assumptions.options.some((o) => o.kind === 'keyuser')) return assumptions;
  return { ...assumptions, options: [...assumptions.options, KEY_USER_COST_OPTION] };
}

/**
 * Where an option's effort figures stand — the provenance the card shows.
 *
 *   - `not-entered`: nothing typed, and no proposal to take over;
 *   - `proposal`: nothing typed, a proposal from the code size is on offer;
 *   - `from-proposal`: the reader took the proposal over — now their figure;
 *   - `stated`: the reader typed the figure.
 *
 * A taken-over proposal is the reader's own figure (ADR-035: the factors are
 * allowed "only as a proposal requiring confirmation"); it says where it came
 * from, and it is drawn apart from a proposal nobody accepted.
 */
export type EffortProvenance = 'not-entered' | 'proposal' | 'from-proposal' | 'typical' | 'stated';

export function effortProvenance(option: CostOption, proposal: EffortProposal | null): EffortProvenance {
  const entered = option.oneOff !== null || option.perRelease !== null;
  // Roadmap 3.0.19: nothing proposes key-user days — they are only ever the reader's.
  if (!entered) return proposal && option.kind !== 'keyuser' ? 'proposal' : 'not-entered';
  // 3.5.1 (ADR-144): filled by "Use typical assumptions" and not changed since — a typical value, not the reader's.
  if ((option.typical ?? []).includes('effort')) return 'typical';
  return option.effortSource === 'proposal-confirmed' ? 'from-proposal' : 'stated';
}

/**
 * Where an option's maintenance baseline stands — the same four states as its
 * effort, or `null` for a kind that carries no baseline. The proposal from the
 * code size (owner, 03.10.2026) is on offer while nothing is typed; it is never
 * in the model until the reader takes it over (ADR-035).
 */
export function baselineProvenance(option: CostOption, proposal: BaselineProposal | null): EffortProvenance | null {
  if (!BASELINE_KINDS.has(option.kind)) return null;
  if (option.maintenanceBaselinePerYear == null) return proposal ? 'proposal' : 'not-entered';
  if ((option.typical ?? []).includes('baseline')) return 'typical';
  return option.baselineSource === 'proposal-confirmed' ? 'from-proposal' : 'stated';
}

/** The two proposals the stage can offer: effort per option, and the maintenance baseline. */
export interface OptionProposals {
  effort: EffortProposal | null;
  baseline: BaselineProposal | null;
}

/** Which parts of one option a proposal could still fill — nothing typed in them yet. */
export function pendingParts(option: CostOption, proposals: OptionProposals): { effort: boolean; baseline: boolean } {
  return {
    effort: effortProvenance(option, effortProposalFor(proposals.effort, option.kind)) === 'proposal',
    baseline: baselineProvenance(option, proposals.baseline) === 'proposal',
  };
}

/**
 * The options with anything a proposal could still fill. One option is one
 * proposal, whichever of its parts it covers — what "Take over all N
 * proposals" counts, and what each card offers with its one button.
 */
export function pendingProposals(options: CostOption[], proposals: OptionProposals): CostOption[] {
  return options.filter((o) => {
    const p = pendingParts(o, proposals);
    return p.effort || p.baseline;
  });
}

/** What taking an option's proposal over writes into it: only the parts still open. */
export function takeOverPatch(option: CostOption, proposals: OptionProposals): Partial<CostOption> {
  const parts = pendingParts(option, proposals);
  const patch: Partial<CostOption> = {};
  // Hotfix 3.0.22 (HF-e): each option takes its own proposal — Retire has no running effort, Keep no one-off effort.
  const effort = effortProposalFor(proposals.effort, option.kind);
  if (parts.effort && effort) {
    patch.oneOff = effort.oneOff;
    patch.perRelease = effort.perRelease;
    patch.effortSource = 'proposal-confirmed';
  }
  if (parts.baseline && proposals.baseline) {
    patch.maintenanceBaselinePerYear = proposals.baseline.perYear;
    patch.baselineSource = 'proposal-confirmed';
  }
  return patch;
}
