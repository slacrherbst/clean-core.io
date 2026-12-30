import type { CoverageReport } from './abap/coverage';
import type { EvidenceFinding, EvidenceKind } from './abap/evidence-model';
import { tokenize } from './abap/declaration-parser';
import { engineReadsApply } from './abap/engine-reads-gate';
import { engineReads330Apply } from './abap/engine-reads-330-gate';
import { SCORE_DEDUCTIONS, countFor, isFreeUnder, isUnreachedUnder, type ScoredFinding } from './clean-core-score';
import type { ScoreRule } from './score-rule';
import { findingRows, kindLabel } from './findings-view';

/**
 * The two readings that stand beside the Clean Core Score (3.9.1, owner decision 30.12.2026).
 *
 * The score measures EFFORT: the rework it takes to reach clean core. A critical finding can cost no points, so a
 * score of 71 says nothing about RISK, and what the engine could not read is COVERAGE. The three are said side by
 * side and never folded into one figure: neither reading here has points, a grade or an index of its own.
 *
 * Every surface that says one of them asks this module: the IT view, the demo, the Management view's risk figure and
 * `docs/decision.md` of the delivery package. Nothing is stored, and nothing is signed that was not signed before.
 *
 * Pure: no React, no catalog, no I/O.
 */

/* -------------------------------------------------------------------- risk */

export type RiskClass = 'security' | 'consistency' | 'operation';

/** The classes in the order every surface names them. */
export const RISK_CLASSES: ReadonlyArray<{ key: RiskClass; label: string }> = Object.freeze([
  { key: 'security', label: 'Security' },
  { key: 'consistency', label: 'Data consistency' },
  { key: 'operation', label: 'Upgrade and operation' },
]);

/**
 * What a finding of each kind puts at risk — the one table. Every kind has exactly one class; a new kind does not
 * compile until it has one. The class says what may go wrong, never how likely it is.
 */
export const RISK_CLASS_OF_KIND: Readonly<Record<EvidenceKind, RiskClass>> = Object.freeze({
  // Security: who may do or see something, and secrets in the source.
  'authority-check': 'security',
  'security-review': 'security',
  // The only Critical one is a key in the source; a hard-coded host or client is the same kind.
  'hardcoded-value': 'security',

  // Data consistency: data may end up wrong, half written or changed past SAP's checks.
  'standard-table-write': 'consistency',
  'custom-table-write': 'consistency',
  'batch-input': 'consistency',
  'update-task': 'consistency',
  'commit-work': 'consistency',
  // The serious ones: FOR ALL ENTRIES on an empty table, a commit under an open cursor, a change without a lock.
  'runtime-risk': 'consistency',

  // Upgrade and operation: an SAP upgrade, another system or the daily run may break it.
  'standard-table-read': 'operation',
  'table-access': 'operation',
  modification: 'operation',
  enhancement: 'operation',
  'hook-implementation': 'operation',
  'own-enhancement-point': 'operation',
  'sap-code-copy': 'operation',
  'native-sql': 'operation',
  'rfc-call': 'operation',
  'parallel-processing': 'operation',
  bdc: 'operation',
  submit: 'operation',
  dynpro: 'operation',
  'classic-alv': 'operation',
  'classic-statement': 'operation',
  'classic-api': 'operation',
  'unreleased-api': 'operation',
  'unreleased-class': 'operation',
  'deprecated-api': 'operation',
  'legacy-mail': 'operation',
  'gui-download': 'operation',
  'dataset-io': 'operation',
  'form-output': 'operation',
  'abap-proxy': 'operation',
  bopf: 'operation',
  'gateway-classic-service': 'operation',
  'ddic-cds-view': 'operation',
  'system-time': 'operation',
  'credit-management': 'operation',
  'business-rule': 'operation',
});

/** Critical and High: what the risk figure counts. */
export const isSerious = (severity: string): boolean => severity === 'Critical' || severity === 'High';

/** Does the finding stand in code no run reaches? The score's own reading of the three marks. */
export const isUnreached = (f: Pick<ScoredFinding, 'unreachable' | 'uncalled' | 'notReached'>): boolean =>
  isUnreachedUnder('custom-writes-charged-reached', { kind: '', ...f });

export interface RiskReading {
  /** All findings, as the list counts them: one per pattern and object. */
  total: number;
  /** Critical and High findings in code a run reaches. */
  serious: number;
  critical: number;
  high: number;
  /** The serious ones by class, in the order of `RISK_CLASSES`; a class without one is not listed. */
  classes: Array<{ key: RiskClass; label: string; count: number }>;
  /** Critical and High findings that stand only in code no run reaches, and are not counted. */
  unreached: number;
  /** False for an engine that did not record which routines a run reaches: only what it marked is left out. */
  reachRecorded: boolean;
}

type RiskFinding = Pick<EvidenceFinding, 'kind' | 'severity' | 'title' | 'objectName' | 'unreachable' | 'uncalled'>;

/**
 * The risk reading of a run's findings. `engineVersion` is the run's: which routines a run reaches is recorded from
 * engine 3.0.18 on; an older run is said to lack it, and nothing is worked out for it afterwards.
 */
export function riskReading(findings: readonly RiskFinding[], engineVersion: string | null): RiskReading {
  const rowsOf = (list: readonly RiskFinding[]) => findingRows(list as readonly EvidenceFinding[]);
  const serious = findings.filter((f) => isSerious(f.severity));
  const rows = rowsOf(serious.filter((f) => !isUnreached(f)));
  const count = (keep: (f: EvidenceFinding) => boolean) => rows.filter((r) => keep(r.finding)).length;
  return {
    total: rowsOf(findings).length,
    serious: rows.length,
    critical: count((f) => f.severity === 'Critical'),
    high: count((f) => f.severity === 'High'),
    classes: RISK_CLASSES.map((c) => ({ ...c, count: count((f) => RISK_CLASS_OF_KIND[f.kind] === c.key) })).filter((c) => c.count > 0),
    unreached: rowsOf(serious).length - rows.length,
    reachRecorded: engineReadsApply(engineVersion),
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "2 Critical, 5 High" — beside the figure; the words where there is none. */
export function riskUnit(r: RiskReading): string {
  const parts = [r.critical ? `${r.critical} Critical` : '', r.high ? `${r.high} High` : ''].filter(Boolean);
  return parts.join(', ') || 'Critical or High';
}

/** The line under the figure. A zero is what the engine checked, never a statement that the program is safe. */
export function riskNote(r: RiskReading): string {
  return [
    r.serious === 0 ? 'None in what the engine checks.' : '',
    `${plural(r.total, 'finding')} in all.`,
    r.unreached > 0 ? `${r.unreached} in code no run reaches ${r.unreached === 1 ? 'is' : 'are'} not counted.` : '',
    r.reachRecorded ? '' : 'Which routines a run reaches was not recorded.',
  ].filter(Boolean).join(' ');
}

/* ---------------------------------------------------------------- coverage */

export interface CoverageReading {
  /** Statements no check of the engine could judge — one place each. */
  places: number;
  kinds: number;
  /** Points those kinds take off the score; null where the deductions do not add up to the signed score. */
  points: number | null;
  /** Statements the engine read; null without a source. */
  statements: number | null;
  /** Parts the code refers to that are not in the upload, by name. How large they are is not known. */
  missing: string[];
}

/**
 * Every part the code names that is not in the upload: the classes and interfaces the class model misses, and the
 * includes the coverage report names in its reason (`include-not-read`). How large a part is, nobody can say here.
 */
export function missingParts(dependencies: ReadonlyArray<{ ref: string }>, coverage: Pick<CoverageReport, 'unassessed'> | null | undefined): string[] {
  const includes = (coverage?.unassessed ?? [])
    .filter((u) => u.gap === 'include-not-read')
    .flatMap((u) => [...u.why.split(' not uploaded')[0].matchAll(/\bInclude ([\w/]+)/g)].map((m) => m[1]));
  return [...new Set([...includes, ...dependencies.map((d) => d.ref.trim().toUpperCase())])].filter(Boolean);
}

/**
 * The statements of a source as the coverage report counts them: the same splitter, under the engine of the run
 * (`assessCoverage` reports one place per statement), so places and statements are one unit.
 */
export function statementsRead(source: string | null | undefined, engineVersion: string | null): number | null {
  if (!source?.trim()) return null;
  return tokenize(source, { multiLineTemplates: engineReads330Apply(engineVersion) }).length || null;
}

export function coverageReading(input: {
  gaps: ReadonlyArray<{ count: number }>;
  points: number | null;
  statements: number | null;
  missing: readonly string[];
}): CoverageReading {
  return {
    places: input.gaps.reduce((n, g) => n + Math.max(0, g.count), 0),
    kinds: input.gaps.length,
    points: input.points,
    statements: input.statements,
    missing: [...input.missing],
  };
}

/** "ZCL_BASE, ZIF_X and 2 more". */
function named(names: readonly string[], max = 2): string {
  return names.length <= max ? names.join(' and ') : `${names.slice(0, max).join(', ')} and ${names.length - max} more`;
}

/** The line under the coverage figure: what the places cost the score, and what was never uploaded. */
export function coverageNote(c: CoverageReading): string {
  const cost =
    c.places === 0
      ? 'Every construct read was within the engine’s checks.'
      : c.points === null
        ? `${plural(c.kinds, 'kind')}. The effect on the signed score is not known.`
        : `${plural(c.kinds, 'kind')}, ${plural(c.points, 'point')} off the score.`;
  return `${cost}${c.missing.length ? ` Not in the upload: ${named(c.missing)}.` : ''}`;
}

/* --------------------------------------------------- the three side by side */

/** What tells the three apart, in one sentence, wherever the score is explained. */
export const READ_SIDE_BY_SIDE =
  'Read effort, risk and coverage side by side: the score measures rework, and a high score says nothing about risk.';

const SEVERITIES = ['Critical', 'High', 'Medium', 'Low', 'Info'] as const;

/**
 * The findings in code a run reaches that the deduction table does not charge at all under the run's rule: a kind the
 * table does not name, or a write the rule lets go free. Counted per finding, as the table counts.
 */
export function unchargedFindings(
  findings: ReadonlyArray<ScoredFinding & { severity: string }>,
  rule: ScoreRule,
): { total: number; bySeverity: Array<{ severity: string; count: number }> } {
  const free = findings.filter((f) => !isUnreached(f) && !SCORE_DEDUCTIONS.some((d) => countFor(d, [f], rule) > 0));
  return {
    total: free.length,
    bySeverity: SEVERITIES.map((severity) => ({ severity, count: free.filter((f) => f.severity === severity).length })).filter((s) => s.count > 0),
  };
}

/** One finding the table does not charge, with the reason (engine 3.9.3). */
export interface UnchargedRow {
  what: string;
  object: string | null;
  severity: string;
  lines: number[];
  why: string;
}

/** Why the deduction table takes nothing for this finding. */
function whyUncharged(f: ScoredFinding, rule: ScoreRule): string {
  if (isFreeUnder(rule, f)) return "A write to the program's own table is free under this rule";
  if (f.kind === 'enhancement') return 'A BAdI is an extension point SAP provides';
  const risk = RISK_CLASSES.find((c) => c.key === RISK_CLASS_OF_KIND[f.kind as EvidenceKind]);
  return `The deduction table has no price for this kind${risk ? `; it is a risk (${risk.label.toLowerCase()}), not priced as rework` : ''}`;
}

/**
 * The findings `unchargedFindings` counts, one row per kind, object and severity with every line: a reader who is told
 * that seven findings carry no points can look each of them up. The most severe first, then by line.
 */
export function unchargedRows(
  findings: ReadonlyArray<ScoredFinding & { severity: string; lineStart: number; title?: string }>,
  rule: ScoreRule,
): UnchargedRow[] {
  const rows = new Map<string, UnchargedRow>();
  for (const f of findings) {
    if (isUnreached(f) || SCORE_DEDUCTIONS.some((d) => countFor(d, [f], rule) > 0)) continue;
    const what = f.title?.trim() || kindLabel(f.kind, 1);
    const object = f.objectName?.trim() || null;
    const key = [f.kind, what, object ?? '', f.severity].join('|');
    const row = rows.get(key) ?? rows.set(key, { what, object, severity: f.severity, lines: [], why: whyUncharged(f, rule) }).get(key)!;
    row.lines.push(f.lineStart);
  }
  const rank = (s: string) => (SEVERITIES as readonly string[]).indexOf(s);
  // A line with two findings stands twice: the lines add up to the number said above the list.
  return [...rows.values()]
    .map((r) => ({ ...r, lines: r.lines.sort((a, b) => a - b) }))
    .sort((a, b) => rank(a.severity) - rank(b.severity) || a.lines[0] - b.lines[0]);
}

/** The same three in words, for a file: one short paragraph of the decision record. */
export function threeReadingsParagraph(input: {
  uncharged: ReturnType<typeof unchargedFindings>;
  notAssessed: { places: number; kinds: number; points: number } | null;
}): string {
  const { uncharged: u, notAssessed: n } = input;
  const risk = u.total
    ? `${plural(u.total, 'finding')} in code a run reaches ${u.total === 1 ? 'carries' : 'carry'} no points and ${u.total === 1 ? 'does' : 'do'} not show in it: ${u.bySeverity.map((s) => `${s.count} ${s.severity}`).join(', ')}.`
    : 'Every finding in code a run reaches carries points.';
  const coverage = n
    ? `${plural(n.places, 'place')} of ${plural(n.kinds, 'kind')} could not be assessed; ${n.kinds === 1 ? 'it takes' : 'they take'} ${plural(n.points, 'point')} off the score, and what they do is not known.`
    : 'Every construct read was within the engine’s checks.';
  return `The score measures effort: the rework it takes to reach clean core. It is no statement about risk. ${risk} ${coverage}`;
}
