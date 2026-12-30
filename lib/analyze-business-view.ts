/**
 * What the Business view of Analyze shows (release 3.9.3, DESIGN.md §2.13; mockup "Analyze, three views").
 *
 * Two steps, both pure, both the same in a project and in the demo:
 *
 *   1. `readBusinessView` reads the source once (`lib/bpmn/reading-exports-job.ts` runs it off the page's thread): the
 *      text around the map, what is worth talking about, the rules a reader can follow, the limits in the code.
 *   2. `businessLeavesOf` and `businessStopsOf` add what is counted on the map itself, once the map is drawn.
 *
 * Every sentence comes from an engine reading and carries its lines. Nothing here is stored or signed.
 */
import { showAmounts, showAmountsIn } from './format';
import { talkingPoints, type TalkingPoint } from '@/lib/abap/talking-points';
import { engineReads391Apply } from '@/lib/abap/engine-reads-391-gate';
import { engineReads393Apply } from '@/lib/abap/engine-reads-393-gate';
import { explainBusinessRules, type ExplainedSentence, type RuleExplanation } from '@/lib/abap/business-rule-set-explain';
import type { BusinessRule } from '@/lib/abap/business-rule-set';
import type { CustomerTexts } from '@/lib/abap/customer-texts';
import { humaniseField, plainContext, wordingEngine, type PlainContext } from '@/lib/abap/plain-language';
import { aroundTheMap, type AroundTheMapText } from '@/lib/around-the-map';
import { plainWordingFor } from '@/lib/business-card';
import { readProcess, readRules, readTableAccess, tablesOf, type SourceReading } from '@/lib/first-look';
import { editorRules } from '@/lib/rules-editor';
import { caseEndsOf, dataUseOf, type FactChartRow } from '@/lib/process-fact-charts';
import { programSummaryFactsOf } from '@/lib/program-summary-facts';
import type { ProgramSummaryFacts } from '@/lib/program-summary-text';
import type { ProcessMapModel } from '@/lib/process-map';

export type LinePair = readonly [number, number];

/** How a reader sets the one condition of a rule: a number on a slider, one of the values in the code, or yes and no. */
export type RuleControl =
  | { kind: 'number'; subject: string; unit: string; limits: readonly number[]; operator: string; min: number; max: number; step: number; start: number }
  | { kind: 'value'; subject: string; options: ReadonlyArray<{ value: string; label: string; holds: boolean }> }
  | { kind: 'holds' };

export interface FollowRule {
  id: string;
  title: string;
  /** What the program does where the rule applies, and where it does not. */
  holds: { text: string; lines: LinePair | null };
  otherwise: { text: string; lines: LinePair | null };
  control: RuleControl;
  /** The condition has more parts than the control sets; the rest is taken as met. */
  partial: boolean;
  /** Nodes of the skeleton the rule stands on: the map lights the elements drawn from them. */
  nodeIds: readonly string[];
}

export interface RuleLine {
  id: string;
  title: string;
  text: string;
  topic: string;
  lines: LinePair | null;
  /** SAP standard may have a function for it (`RuleProposalKind` `standard`): the engine's sentence. */
  standard: string | null;
}

export interface LimitFigure {
  value: string;
  title: string;
  text: string;
  lines: LinePair | null;
}

export interface BusinessReading {
  text: AroundTheMapText;
  reading: SourceReading;
  /** False for a run of an engine that did not look for talking points yet. */
  talkRead: boolean;
  talk: TalkingPoint[];
  follow: FollowRule[];
  /** Every rule read from the code, in reading order. */
  rules: RuleLine[];
  limits: LimitFigure[];
  /** Plain words for the objects the program reads and changes, by technical name. */
  words: Record<string, string>;
  /** What the program changes, starts and only reads, for the management page. */
  facts: ProgramSummaryFacts;
}

const MAX_FIGURES = 4;
const ucFirst = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const pairOf = (s: ExplainedSentence | null | undefined): LinePair | null => {
  const a = s?.anchors[0];
  return a ? [a.lineStart, Math.max(a.lineStart, a.lineEnd)] : null;
};
/** "Where it holds: the program goes on." → "The program goes on." The control already says whether it holds. */
const plainSide = (s: ExplainedSentence) => ({
  text: ucFirst(
    s.text
      .replace(/^Where it (?:holds|does not):\s*/, '')
      .replace(/^this branch is skipped and the program goes on/, 'the program goes on'),
  ),
  lines: pairOf(s),
});

const OPERATORS: Record<string, string> = { GT: '>', LT: '<', GE: '>=', LE: '<=', EQ: '=', NE: '<>', '><': '<>' };
const opOf = (raw: string) => OPERATORS[raw.trim().toUpperCase()] ?? raw.trim().toUpperCase();
const NUMBER = /^-?\d+(?:\.\d+)?$/;

/** "50000.00" → "50,000"; "0.5" → "0.5". */
export function numberWords(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 3 });
}

/** A step the slider can take so that the limit itself is on it. */
function stepOf(limit: number): number {
  const n = Math.abs(limit);
  if (!Number.isInteger(n)) return Number((1 / 10 ** (String(n).split('.')[1]?.length ?? 1)).toFixed(3));
  for (const s of [100000, 50000, 10000, 5000, 1000, 500, 100, 50, 10, 5]) if (n % s === 0 && n / s >= 10) return s;
  return 1;
}

/** Whether the number reaches the rule. */
export function numberHolds(c: Extract<RuleControl, { kind: 'number' }>, value: number): boolean {
  const [a, b] = c.limits;
  switch (c.operator) {
    case '>':
      return value > a;
    case '>=':
      return value >= a;
    case '<':
      return value < a;
    case '<=':
      return value <= a;
    case '<>':
      return value !== a;
    case 'BETWEEN':
      return value >= a && value <= (b ?? a);
    default:
      return c.limits.includes(value);
  }
}

/** The control a rule's condition allows. Only what the condition says for certain; everything else is "applies or not". */
function controlOf(rule: BusinessRule, ctx: PlainContext): { control: RuleControl; partial: boolean } {
  const holds = { control: { kind: 'holds' } as RuleControl, partial: false };
  const params = rule.parameters.filter((p) => p.subject);
  if (!params.length) return holds;
  const subject = params[0].subject!;
  const own = params.filter((p) => p.subject === subject && p.conditionText === params[0].conditionText);
  const text = ` ${params[0].conditionText.toUpperCase()} `;
  const parts = text.split(/\s(?:AND|OR)\s/).length;
  const partial = parts > own.length;
  // With an OR or a NOT over other fields, one value alone does not decide: the reader says whether the rule applies.
  if (/\sNOT\s|[()]/.test(text) || (partial && /\sOR\s/.test(text))) return holds;
  const word = ucFirst(humaniseField(subject, ctx));
  if (!/[a-z]{3}/i.test(word)) return holds;
  const operator = opOf(own[0].operator);
  const values = own.flatMap((p) => p.values);
  if (!values.length) return holds;
  if (own.length === 1 && values.every((v) => NUMBER.test(v)) && ['>', '>=', '<', '<=', 'BETWEEN'].includes(operator)) {
    const limits = values.map(Number);
    const top = Math.max(...limits.map(Math.abs));
    const step = stepOf(limits[0]);
    const max = top > 0 ? top * 2 : 10;
    const control = { kind: 'number' as const, subject: word, unit: /percent|%/i.test(word) ? '%' : '', limits, operator, min: Math.min(0, ...limits.map((l) => l * 2)), max, step, start: limits[0] };
    const start = limits[0] + (operator === '>' ? step : operator === '<' ? -step : 0);
    return { control: { ...control, start, min: Math.min(control.min, start), max: Math.max(max, start) }, partial };
  }
  if (operator === '=' && own.every((p) => opOf(p.operator) === '=') && values.length <= 5) {
    const options = [...new Set(values)].map((v) => ({ value: v, label: v.trim() || 'Empty', holds: true }));
    return { control: { kind: 'value', subject: word, options: [...options, { value: '\u0000other', label: options.length > 1 ? 'Another value' : 'Any other', holds: false }] }, partial };
  }
  return holds;
}

const KIND_ORDER = { number: 0, value: 1, holds: 2 } as const;

function limitsOf(rules: readonly BusinessRule[], lines: Map<string, RuleLine>, order: readonly string[], technical: ReadonlySet<string>, reads393: boolean): LimitFigure[] {
  const byId = new Map(rules.map((r) => [r.id, r]));
  const numbers: LimitFigure[] = [];
  const fixed: LimitFigure[] = [];
  for (const id of order) {
    const rule = byId.get(id);
    const line = lines.get(id);
    if (!rule || !line || technical.has(id)) continue;
    // From engine 3.9.3 the test comes before the declaration of the constant it reads: `x > gc_limit` is a limit as `x > 100` is.
    const single = rule.parameters.filter((q) => q.values.length === 1 && q.values[0].trim());
    const p = (reads393 ? single.find((q) => q.origin !== 'constant' && NUMBER.test(q.values[0].trim()) && ['>', '>=', '<', '<='].includes(opOf(q.operator)) && Number(q.values[0]) !== 0) : undefined) ?? single[0];
    if (!p) continue;
    const raw = p.values[0].trim();
    const op = opOf(p.operator);
    const range: LinePair = [p.lineStart, Math.max(p.lineStart, p.lineEnd)];
    if (NUMBER.test(raw) && ['>', '>=', '<', '<='].includes(op) && Number(raw) !== 0) {
      numbers.push({ value: `${numberWords(Number(raw))}${/percent/i.test(line.title) ? ' %' : ''}`, title: line.title, text: line.text, lines: range });
    } else if ((op === 'VALUE' || op === '=') && raw.length >= 2 && raw.length <= 12 && !raw.includes('_') && rule.parameters.length === 1 && !/ equals |,/.test(line.title)) {
      fixed.push({ value: raw, title: line.title, text: line.text, lines: range });
    }
  }
  const out = [...numbers, ...fixed].filter((f, i, all) => all.findIndex((g) => g.title === f.title) === i);
  return out.slice(0, MAX_FIGURES);
}

/** The plain words the summary has for tables and calls, by technical name. */
function wordsOf(facts: ProgramSummaryFacts): Record<string, string> {
  const out: Record<string, string> = {};
  const add = (name: unknown, word: unknown) => {
    if (typeof name === 'string' && typeof word === 'string' && word.trim() && word.trim().toUpperCase() !== name.toUpperCase()) out[name.toUpperCase()] ??= ucFirst(word.trim());
  };
  for (const o of [...facts.reads, ...facts.writes]) add(o.name, o.word);
  const changes = facts.changes as { unworded?: ReadonlyArray<{ object?: string; word?: string | null }>; actions?: ReadonlyArray<{ name?: string; word?: string | null }> };
  for (const u of changes.unworded ?? []) add(u.object, u.word);
  for (const a of changes.actions ?? []) add(a.name, a.word);
  return out;
}

/** The whole reading, from the source alone. Throws what the reader throws. */
export function readBusinessView(input: { source: string; engineVersion: string | null; customerTexts?: CustomerTexts | null; narrative?: string | null }): BusinessReading {
  const { source } = input;
  const proc = readProcess(source);
  const ruleSet = readRules(source, proc, input.engineVersion);
  const text = aroundTheMap({
    source,
    skeleton: proc.skeleton,
    ruleSet,
    processFacts: proc.facts,
    engineVersion: input.engineVersion,
    customerTexts: input.customerTexts ?? null,
    narrative: input.narrative ?? null,
  });
  const reading: SourceReading = { skeleton: proc.skeleton, context: proc.context, ruleSet, tables: tablesOf(readTableAccess(source, input.engineVersion)) };
  const explained = explainBusinessRules(source, ruleSet, proc.facts, input.engineVersion, input.customerTexts ?? null);
  const worded = new Map(editorRules(ruleSet, plainWordingFor(source, proc.skeleton, input.engineVersion)).map((r) => [r.id, r]));
  const ctx = plainContext(source, { engineVersion: wordingEngine(input.engineVersion) });
  const byId = new Map<string, RuleExplanation>(explained.rules.map((r) => [r.id, r]));
  const set = new Map(ruleSet.rules.map((r) => [r.id, r]));
  const topicOf = new Map(explained.topics.flatMap((t) => t.ruleIds.map((id) => [id, t.label] as const)));

  const lines = new Map<string, RuleLine>();
  for (const id of explained.order) {
    const r = byId.get(id);
    if (!r) continue;
    lines.set(id, {
      id,
      title: (r.headline ?? worded.get(id)?.title ?? id).replace(/ — /g, ', '),
      text: r.sides ? plainSide(r.sides.holds).text : r.protects.text,
      topic: topicOf.get(id) ?? 'Other',
      lines: pairOf(r.protects) ?? pairOf(r.where),
      standard: r.proposal.kind === 'standard' ? r.proposal.reason.text : null,
    });
  }
  const technical = new Set(explained.rules.filter((r) => r.technical).map((r) => r.id));
  const follow: FollowRule[] = [];
  for (const id of explained.order) {
    const r = byId.get(id)!;
    const rule = set.get(id);
    if (!r?.sides || !rule || technical.has(id)) continue;
    const { control, partial } = controlOf(rule, ctx);
    follow.push({
      id,
      title: lines.get(id)!.title,
      holds: plainSide(r.sides.holds),
      otherwise: plainSide(r.sides.otherwise),
      control,
      partial,
      nodeIds: [...new Set((rule.processElements ?? []).filter((e) => e.relation === 'condition').map((e) => e.nodeId))],
    });
  }
  // The rules a reader can set come first; inside each kind the weightiest stays first.
  follow.sort((a, b) => KIND_ORDER[a.control.kind] - KIND_ORDER[b.control.kind]);
  const facts = programSummaryFactsOf(source, { engineVersion: input.engineVersion });
  return {
    text: showAmountsIn(text),
    reading,
    talkRead: engineReads391Apply(input.engineVersion),
    talk: showAmountsIn(talkingPoints(source, { engineVersion: input.engineVersion })),
    follow: follow.map((f) => ({ ...f, title: showAmounts(f.title), holds: showAmountsIn(f.holds), otherwise: showAmountsIn(f.otherwise) })),
    rules: [...lines.values()].map(showAmountsIn),
    limits: limitsOf(ruleSet.rules, lines, explained.order, technical, engineReads393Apply(input.engineVersion)).map((l) => ({ ...l, title: showAmounts(l.title), text: showAmounts(l.text) })),
    words: wordsOf(facts),
    facts,
  };
}

/* ------------------------------------------------------------------ counted on the map */

/** One thing the program changes, starts or looks up. */
export interface LeaveRow {
  key: string;
  /** In plain words, or the technical name where the code has no words for it. */
  label: string;
  /** The technical name, or null where `label` already is it. */
  name: string | null;
  kind: 'table' | 'posting' | 'screen' | 'other';
  lines: readonly number[];
  elementIds: readonly string[];
}

type MapModel = Pick<ProcessMapModel, 'xml' | 'elements' | 'planes'>;

function leaveRow(row: FactChartRow, words: Record<string, string>): LeaveRow {
  const parts = row.key.split(':');
  const object = parts[parts.length - 1] ?? '';
  const kind = /posting-call|function|bapi/.test(row.key) ? 'posting' : /batch-input/.test(row.key) ? 'screen' : /table|read/.test(parts[0] + (parts[1] ?? '')) ? 'table' : 'other';
  const own = row.label.toUpperCase() !== object.toUpperCase() ? row.label : null;
  const word = words[object.toUpperCase()] ?? own;
  const label = word && kind === 'screen' ? `${word}, typed into an SAP screen` : word;
  return { key: row.key, label: label ?? row.label, name: label ? object || null : null, kind, lines: row.lines, elementIds: row.elementIds };
}

/** What the program creates or changes, and what it only looks up. Null when it touches no data the engine could read. */
export function businessLeavesOf(source: string, model: MapModel, engineVersion: string | null, words: Record<string, string>): { changes: LeaveRow[]; reads: LeaveRow[]; sentence: string } | null {
  const use = dataUseOf(source, model, engineVersion);
  if (!use) return null;
  return { changes: use.changes.map((r) => leaveRow(r, words)), reads: use.reads.map((r) => leaveRow(r, words)), sentence: use.sentence };
}

/** Every way a case can end, as the map draws it. */
export function businessStopsOf(model: MapModel): { sentence: string; rows: FactChartRow[]; stopped: number } | null {
  const ends = caseEndsOf(model);
  return ends ? { sentence: ends.sentence, rows: ends.rows, stopped: ends.stopped } : null;
}

/** The elements of the map drawn from these skeleton nodes. */
export function elementsOfNodes(model: Pick<ProcessMapModel, 'elements'>, nodeIds: readonly string[]): string[] {
  const wanted = new Set(nodeIds);
  return model.elements.filter((e) => e.nodeId && wanted.has(e.nodeId)).map((e) => e.id);
}

/** How far a reader can play this program: set a value, or only read. Index into the three cases of the page. */
export function playOf(follow: readonly FollowRule[], rules: number): 0 | 1 | 2 {
  if (follow.some((f) => f.control.kind !== 'holds')) return 0;
  return rules > 0 ? 1 : 2;
}
