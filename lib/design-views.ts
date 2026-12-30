/**
 * The Design tool's three views and five decision cases (ADR-130; the look of 3.9.3), as pure
 * readings the page draws. Nothing here is stored, nothing calls a model, and no view is written anywhere: the view
 * lives in the address only (ADR-105), the decision is read as the decision route answers it, and the business
 * answers as `lib/design-business-answers.ts` reads them.
 *
 *   - `designDecisionOf`  — the program decision Design works from (G2): the option, whether it is confirmed, the
 *                           cost basis sentence (ADR-092; never an amount) and the guard rail (G3).
 *   - `designObjects`     — the IT view's object table (G7): every object the findings name, its Level from the SAP
 *                           catalog and its released successor, never guessed.
 *
 * Pure: no React, no network, no clock.
 */
import { DECISION_OPTION_LABELS, optionOfArchitecture, type DecisionOption } from './decision-options';
import { decisionCostLine, outdatedReasonsOfAnswer, type OutdatedReason } from './decision-cost';
import { optionCodeOf } from './decision-manager';
import type { DecisionRead } from './management-overview';
import type { ItFindingRow } from './it-findings';
import type { WorkspaceView } from './workspace-model';

export type DesignView = WorkspaceView;

/* ------------------------------------------------------------ the decision */

export type DesignCase = DecisionOption | 'none';

export interface DesignDecision {
  /** The case Design shows. `none` without a decision: Design designs a rebuild, as before, and says so. */
  case: DesignCase;
  /** The option's words, or null without one. */
  label: string | null;
  /** True when Management confirmed the decision record. */
  confirmed: boolean;
  /** Who confirmed it, and when (ISO) — a self-declaration of that account. */
  by: string | null;
  at: string | null;
  /** The Costs sentence of the confirmed record (ADR-092): the revision it was priced on. Never an amount. */
  costLine: string | null;
  /** Why the confirmed record is out of date (evidence moved, or another option is now the cheapest). */
  outdated: OutdatedReason[];
}

export const NO_DESIGN_DECISION: DesignDecision = Object.freeze({
  case: 'none',
  label: null,
  confirmed: false,
  by: null,
  at: null,
  costLine: null,
  outdated: [],
}) as DesignDecision;

/**
 * The decision Design works from. A confirmed record names its option in the `option` binding; where no confirmed
 * record names one, a direct choice of Management (Keep, Move to SAP standard, Retire — stored as the sign-off's
 * code) or a target confirmed here (a Rebuild route) still says which case applies.
 */
export function designDecisionOf(answer: DecisionRead | null | undefined): DesignDecision {
  if (!answer) return NO_DESIGN_DECISION;
  const stored = answer.stored && answer.stored.status === 'confirmed' ? answer.stored : null;
  const bound = stored?.bindings.find((b) => b.key === 'option')?.revision ?? null;
  const fromRecord = optionOfArchitecture(optionCodeOf(bound));
  const fromSignOff = optionOfArchitecture(answer.signOff?.code ?? null);
  const option = fromRecord ?? fromSignOff;
  if (!option) return NO_DESIGN_DECISION;
  return {
    case: option,
    label: DECISION_OPTION_LABELS[option],
    confirmed: Boolean(stored && fromRecord),
    by: stored?.confirmation?.account ?? answer.signOff?.by ?? null,
    at: stored?.confirmation?.at ?? answer.signOff?.at ?? null,
    costLine: stored && answer.cost ? decisionCostLine(answer.cost) : null,
    outdated: outdatedReasonsOfAnswer(answer),
  };
}

/**
 * The guard rail (G3): the design lies outside what Economics priced when the confirmed decision is out of date, or
 * the route departs from the contract the decision was priced on (a declared deviation). Design shows no amount.
 */
export function outsidePricedRange(decision: DesignDecision, routeDeviation: boolean): boolean {
  if (decision.case === 'none') return false;
  return decision.outdated.length > 0 || (decision.case === 'rebuild' && routeDeviation);
}

/* --------------------------------------------------------------- objects */

export type ObjectLevel = 'A' | 'B' | 'C' | 'D' | 'none';

export interface DesignObject {
  name: string;
  /** "read", "write", "call" … the finding kinds in plain words, distinct. */
  uses: string[];
  /** Every line it is used on, ascending. */
  lines: number[];
  /** The worst Level the catalog gives its uses; `none` for an object the catalog does not grade (own objects). */
  level: ObjectLevel;
  successor: string | null;
  successorType: string | null;
  confidence: string | null;
}

export interface DesignObjects {
  rows: DesignObject[];
  byLevel: Record<ObjectLevel, number>;
  withSuccessor: number;
  withoutSuccessor: number;
}

const LEVEL_ORDER: readonly ObjectLevel[] = ['D', 'C', 'B', 'A', 'none'];
const rank = (l: ObjectLevel) => LEVEL_ORDER.indexOf(l);

/** One row per object the findings name, worst Level first. A finding about a statement (no object) is not an object. */
export function designObjects(findings: readonly ItFindingRow[]): DesignObjects {
  const by = new Map<string, DesignObject>();
  for (const f of findings) {
    if (!f.objectName) continue;
    const name = f.objectName.toUpperCase();
    const level: ObjectLevel = f.level === 'A' || f.level === 'B' || f.level === 'C' || f.level === 'D' ? f.level : 'none';
    const use = (f.kindLabel || f.kind).trim();
    const row = by.get(name) ?? { name, uses: [], lines: [], level, successor: null, successorType: null, confidence: null };
    if (use && !row.uses.includes(use)) row.uses.push(use);
    if (!row.lines.includes(f.lineStart)) row.lines.push(f.lineStart);
    if (rank(level) < rank(row.level)) row.level = level;
    if (!row.successor && f.successor) {
      row.successor = f.successor;
      row.successorType = f.successorType ?? null;
      row.confidence = f.successorConfidence ?? null;
    }
    by.set(name, row);
  }
  const rows = [...by.values()]
    .map((r) => ({ ...r, lines: [...r.lines].sort((a, b) => a - b) }))
    .sort((a, b) => rank(a.level) - rank(b.level) || a.lines[0] - b.lines[0]);
  const byLevel: Record<ObjectLevel, number> = { A: 0, B: 0, C: 0, D: 0, none: 0 };
  for (const r of rows) byLevel[r.level] += 1;
  const sap = rows.filter((r) => r.level !== 'none');
  return {
    rows,
    byLevel,
    withSuccessor: sap.filter((r) => r.successor).length,
    withoutSuccessor: sap.filter((r) => !r.successor).length,
  };
}
