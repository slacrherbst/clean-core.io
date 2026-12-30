import type { AbapStatement, SourceRange } from './statement-reader';
import type { Block, BlockStructure } from './block-structure';
import type { Branch, BranchArm, ControlFlowReport } from './control-flow';
import type { BusinessRule, BusinessRuleSet, RuleParameter } from './business-rule-set';
import { enclosingBranches, type EnclosingBranch } from './enclosing-branches';
import { conditionToPhrase, humaniseField, humaniseRoutine, patternPredicate, patternPredicateNot, plainContext, stepWords, ruleConditionText, type PlainContext } from './plain-language';
import { ruleStandardHint } from '../rule-standard-hints';
import { hasDemoCases, readDemoSwitches } from './demo-switches';
import { APP_VERSION } from '../version';
import { engineReads3020Apply } from './engine-reads-3020-gate';
import { engineReads3021Apply } from './engine-reads-3021-gate';
import { engineReads310Apply } from './engine-reads-310-gate';
import { businessValueOf } from '../business-language/fields';
import { limitWords } from '../business-language/context-words';
import { sourceForEngine } from './input-hygiene';
import { constantUsesOf, runFactsOf, type ConstantUse, type RunFacts } from './constant-uses';
import { customerTextProvenance, type CustomerTexts } from './customer-texts';
import { dateValuesOf, datesInWords, declaredScalarTypes } from './date-values';
import { engineReads390Apply } from './engine-reads-390-gate';
import { engineReads391Apply } from './engine-reads-391-gate';
import { engineReads393Apply } from './engine-reads-393-gate';
import { engineReads395Apply } from './engine-reads-395-gate';

export { constantUsesOf, runFactsOf, type ConstantUse, type RunFacts } from './constant-uses';

/**
 * Business rules explained for a business reader — roadmap 3.0.20 "with it",
 * part (2): *business rules become a decision and explanation engine* (owner
 * report 21.10.2026: a flat list of 67 rows — "Only maximum raw 1000000000 is
 * processed", "Dec 2", "Kind REV" — with the ABAP beside it and "No answer
 * yet" does not take the business user by the hand).
 *
 * For every rule of a `BusinessRuleSet` this writes, deterministically and
 * from the code alone:
 *
 *   - its **topic** — a business subject the reader recognises ("Credit and
 *     risk", "Organisational units"), read off the field the rule tests and the
 *     class 2.8 gave its value; technical settings and demo switches are set
 *     apart, so a business reader is not asked about a buffer size;
 *   - its **impact** — a number to order by, with the reasons in words (it
 *     stops the process, it decides n steps, it stands at n places, it decides
 *     by an amount; nothing reads it);
 *   - **what it protects** — what the rule does to a case, in business words;
 *   - an **example with real values** from the code — the limit itself and the
 *     value just beside it, the listed values, another value the code handles
 *     elsewhere;
 *   - **what happens on either side** — the branch where it holds and the one
 *     where it does not, read off the arms of the `IF`/`CASE` it stands in;
 *   - **where it applies** — the step it stands in and the conditions of the
 *     branches around it (`enclosing-branches.ts`, 3.0.18 item 13), each with
 *     its line;
 *   - a **proposal with its reason** — keep, change the value, drop, move to
 *     configuration, or move to SAP standard.
 *
 * **Every sentence is anchored.** A sentence carries the lines it was read
 * from; one that would have none is not written. Nothing is guessed: where the
 * code gives no value, there is no example; where the branch says nothing the
 * reader can use, the side says so; a proposal is a proposal, worded as one,
 * and decides nothing — the decision is the account's (`lib/process-states.ts`).
 * A model may at most reword one of these sentences, through the output guards
 * of 3.0.18; nothing here calls one.
 *
 * **Additive.** No reading the run signs changes: this reads a rule set the
 * engine already derived and writes text beside it. Pure — no I/O, no model.
 */

/* ------------------------------------------------------------------ types */

export type RuleTopic =
  | 'amounts'
  | 'credit'
  | 'dates'
  | 'organisation'
  | 'documents'
  | 'partners'
  | 'materials'
  | 'currency'
  | 'status'
  | 'accounting'
  | 'other'
  | 'technical'
  | 'undetermined';

/** The business topics in the order a reader meets them when impact ties; technical settings and the undetermined last. */
export const RULE_TOPICS: readonly RuleTopic[] = Object.freeze([
  'credit',
  'amounts',
  'organisation',
  'documents',
  'partners',
  'materials',
  'dates',
  'currency',
  'accounting',
  'status',
  'other',
  'technical',
  'undetermined',
] as RuleTopic[]);

export const RULE_TOPIC_LABELS: Readonly<Record<RuleTopic, string>> = Object.freeze({
  amounts: 'Amounts, quantities and tolerances',
  credit: 'Credit and risk',
  dates: 'Dates and deadlines',
  organisation: 'Organisational units',
  documents: 'Document and order types',
  partners: 'Customers, vendors and countries',
  materials: 'Materials and stock',
  currency: 'Currencies and units',
  status: 'Statuses, roles and approvals',
  accounting: 'Accounts and cost objects',
  other: 'Other rules',
  technical: 'Technical rules — stay as coded',
  undetermined: 'Not determined',
});

/** What a topic is about, one line under its heading. */
export const RULE_TOPIC_LEADS: Readonly<Record<RuleTopic, string>> = Object.freeze({
  amounts: 'Limits on amounts, quantities and deviations that somebody chose and wrote into the program.',
  credit: 'Which orders count as a credit or risk case, and what happens to them.',
  dates: 'Time limits: how old, how late or which day decides how a case is handled.',
  organisation: 'Plants, sales and purchasing organisations the program is tied to.',
  documents: 'Which kinds of documents and orders are handled, and how each kind is treated.',
  partners: 'Customers, vendors, countries and their terms that are treated differently.',
  materials: 'Which materials, material groups or stock states are handled differently.',
  currency: 'Currencies and units of measure the program expects.',
  status: 'Statuses, roles and approval steps that decide the next step.',
  accounting: 'Which account assignment, cost centre or order a case is booked to, and what that changes.',
  other: 'Rules that fit none of the topics above.',
  technical:
    'Plausibility checks, technical limits, test data and run options of the program itself. Not business decisions: they stay as coded and are confirmed once, together.',
  undetermined: 'Rules whose business meaning the code does not show. Each says why; someone who knows the program decides what they are.',
});

/**
 * The three baskets every rule is sorted into (owner decision 21.10.2026, the
 * new set-up of the business rules: "in a very early stage it overwhelms the
 * user"):
 *
 *   - `business` — a limit or a case distinction a business really sets
 *     (tolerances, amounts, document and order types, organisational units,
 *     deadlines): asked as a question in Design;
 *   - `technical` — self-evident, stays as coded: plausibility checks,
 *     technical limits and sentinels, test data, run options, markers the
 *     program sets and reads itself;
 *   - `undetermined` — the code does not show what it means for the business,
 *     with one sentence why.
 *
 * Deterministic, read off the same facts the topic and the impact are read
 * from; a basket decides nothing — it only says who is asked.
 */
export type RuleBasket = 'business' | 'technical' | 'undetermined';

export const RULE_BASKETS: readonly RuleBasket[] = Object.freeze(['business', 'technical', 'undetermined'] as RuleBasket[]);

export const RULE_BASKET_LABELS: Readonly<Record<RuleBasket, string>> = Object.freeze({
  business: 'Questions for the business',
  technical: 'Technical rules — stay as coded',
  undetermined: 'Not determined',
});

/**
 * One question for the business: the rules of one business subject (one
 * field the code tests — the order types of one `CASE`, the limits on one
 * amount), said in plain words with the values from the code.
 */
export interface RuleQuestion {
  /** `Q-BR-004` — after the weightiest rule it asks about. */
  id: string;
  /** 3.1.0 (H5b): "Customer text: CODE “text”" when the question says a customer text; absent otherwise. */
  customerText?: string;
  /** The rules it asks about, weightiest first. Never empty. */
  ruleIds: string[];
  topic: RuleTopic;
  /** The highest impact score of its rules — the order questions are asked in. */
  weight: number;
  /** A limit on a number, several limits on the same number, or listed values. */
  shape: 'limit' | 'limits' | 'values';
  /** What the code does, in business words, with the real values. Anchored like every sentence here. */
  statement: ExplainedSentence;
  /** The question itself — the same few words for every question of a shape. */
  ask: string;
}

/** The five answers the engine may propose. Clarify is the reader's, never a proposal. */
export type RuleProposalKind = 'keep' | 'change-value' | 'drop' | 'configure' | 'standard';

export const RULE_PROPOSAL_LABELS: Readonly<Record<RuleProposalKind, string>> = Object.freeze({
  keep: 'Keep',
  'change-value': 'Change the value',
  drop: 'Drop',
  configure: 'Move to configuration',
  standard: 'Move to SAP standard',
});

/** One sentence and the lines it was read from. `anchors` is never empty. */
export interface ExplainedSentence {
  text: string;
  anchors: SourceRange[];
}

export type ImpactLevel = 'high' | 'medium' | 'low';

export interface RuleExplanation {
  /** `BR-001`. */
  id: string;
  /**
   * A name in words for a rule on a constant, where the plain wording's title
   * would say "Only … is processed"; null when the condition already names the rule.
   */
  headline: string | null;
  topic: RuleTopic;
  /** Set when the rule is a technical setting, not a business decision — the reason in words. */
  technical: ExplainedSentence | null;
  impact: { score: number; level: ImpactLevel; reasons: string[] };
  /** What the rule does to a case, in business words. */
  protects: ExplainedSentence;
  /** An example with values that stand in the code; null when the code gives none. */
  example: ExplainedSentence | null;
  /** What happens where the rule holds and where it does not; null for a constant nothing reads. */
  sides: { holds: ExplainedSentence; otherwise: ExplainedSentence } | null;
  /** The step it stands in and the conditions of the branches around it. */
  where: ExplainedSentence;
  /** The outer conditions alone, outermost first — for a reader that lists them. */
  parents: ExplainedSentence[];
  proposal: { kind: RuleProposalKind; reason: ExplainedSentence };
  /** Who is asked about it: the business, nobody (it stays as coded), or it is not determined — with the reason. */
  basket: { kind: RuleBasket; reason: ExplainedSentence };
  /** 3.1.0 (H5b): "Customer text: CODE “text”" when the title or the sentence says a customer text; absent otherwise. */
  customerText?: string;
}

export interface RuleSetExplanation {
  rules: RuleExplanation[];
  /** The rules in reading order: topics by their highest impact, rules by impact, then by id. */
  order: string[];
  /** The topics that hold rules, in reading order, each with its rules in order. */
  topics: Array<{ topic: RuleTopic; label: string; lead: string; ruleIds: string[]; impact: number }>;
  /** The rule ids of each basket, in reading order. */
  baskets: Record<RuleBasket, string[]>;
  /** The questions for the business, weightiest first — every business rule in exactly one. */
  questions: RuleQuestion[];
}

/** What the explanation reads besides the rule set: the statements, their nesting and the branches. */
export interface ExplainFacts {
  statements: readonly AbapStatement[];
  structure: Pick<BlockStructure, 'enclosing' | 'blocks'>;
  control: Pick<ControlFlowReport, 'branches'>;
}

/* ---------------------------------------------------------------- helpers */

const range = (lineStart: number, lineEnd?: number): SourceRange => ({ lineStart, lineEnd: Math.max(lineStart, lineEnd ?? lineStart) });

const lineWord = (r: SourceRange): string => (r.lineEnd > r.lineStart ? `lines ${r.lineStart} to ${r.lineEnd}` : `line ${r.lineStart}`);

const lcFirst = (text: string): string => (/^[A-Z][a-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text);

/** 3.9.0: a value that is the name of an object in the system (`ZFI_FORM_01`), not a business value. */
const isObjectName = (value: string): boolean => /^[A-Z0-9/]+(?:_[A-Z0-9]+)+$/i.test(value) && /[A-Z]/i.test(value);

const ucFirst = (text: string): string => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

const unquote = (literal: string): string => {
  const m = /^(['`])([\s\S]*)\1$/.exec(literal.trim());
  return m ? m[2] : literal.trim();
};

const isNumeric = (value: string): boolean => /^-?\d+(?:\.\d+)?$/.test(value);

/** True where a floating point number holds every digit of the value. */
const fitsNumber = (value: string): boolean => value.replace(/[-.]/g, '').replace(/^0+/, '').length <= 15;

/** The value beside a limit that has too many digits for a floating point number: counted in its last decimal. */
function besideExactly(value: string, direction: 1 | -1): string {
  const decimals = (value.split('.')[1] ?? '').length;
  const moved = BigInt(value.replace('.', '')) + BigInt(direction);
  const digits = (moved < 0 ? -moved : moved).toString().padStart(decimals + 1, '0');
  const cut = digits.length - decimals;
  return `${moved < 0 ? '-' : ''}${digits.slice(0, cut)}${decimals ? `.${digits.slice(cut)}` : ''}`;
}

/** `1000000000` → "1,000,000,000", `50000.00` → "50,000.00" — the code's value, its decimals kept. */
function numberWords(value: string, reads392 = false): string {
  // A code is not a number: plant '1000', status '01' stay as the code writes them.
  if (/^-?0\d/.test(value) || (!value.includes('.') && value.replace('-', '').length < 5)) return value;
  const decimals = (value.split('.')[1] ?? '').length;
  // From 3.9.2: more digits than a floating point number holds are grouped as the code writes them.
  if (reads392 && !fitsNumber(value)) return value.replace(/^(-?\d+)/, (whole) => whole.replace(/\B(?=(?:\d{3})+$)/g, ','));
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return new Intl.NumberFormat('en', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);
}

/** The value beside a limit, in the code's own precision: `500000` +1 → `500001`, `50000.00` +1 → `50000.01`. */
function beside(value: string, direction: 1 | -1, reads392 = false): string {
  if (reads392 && !fitsNumber(value)) return besideExactly(value, direction);
  const decimals = (value.split('.')[1] ?? '').length;
  const step = 10 ** -decimals;
  return (Number(value) + direction * step).toFixed(decimals);
}

const NORMAL_OPERATOR: Record<string, string> = {
  '=': '=', EQ: '=', '<>': '<>', NE: '<>', '><': '<>', '>': '>', GT: '>', '>=': '>=', GE: '>=', '=>': '>=',
  '<': '<', LT: '<', '<=': '<=', LE: '<=', '=<': '<=', CP: 'CP', NP: 'NP', IN: 'IN', BETWEEN: 'BETWEEN', VALUE: 'VALUE',
};
const operatorOf = (p: RuleParameter): string => NORMAL_OPERATOR[p.operator.toUpperCase()] ?? p.operator.toUpperCase();

/** The bare field of a subject — `gs_eban-werks` → `werks`, `<fs_order>-risk_score` → `risk_score`, `c_max_items` → `max_items`. */
function fieldStem(subject: string | null | undefined): string {
  if (!subject) return '';
  const last = subject.toLowerCase().replace(/[<>[\]]/g, '').split(/->|=>|-|~/).filter(Boolean).pop() ?? '';
  return last.replace(/^(?:lv|gv|ls|lt|gt|gs|iv|ev|cv|rv|it|et|ct|is|es|cs|lc|gc|co|mv|ms|p|s|c|r|i|e)_/, '');
}

const AGGREGATE_WORDS: Readonly<Record<string, string>> = { SUM: 'total', AVG: 'average', MIN: 'lowest', MAX: 'highest' };

/** 3.9.4 (`sql-limits.ts`): the aggregate a limit of a SQL statement is asked of; null for a plain column. */
function aggregateOf(p: RuleParameter): { word: string } | null {
  if ((p.origin !== 'where' && p.origin !== 'expression') || !p.subject || !p.conditionText) return null;
  if (/^COUNT\(/i.test(p.subject.replace(/\s+/g, ''))) return { word: 'number of records' };
  const name = p.subject.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const by = new RegExp(`\\b(SUM|AVG|MIN|MAX)\\(\\s*(?:DISTINCT\\s+)?${name}\\s*\\)`, 'i').exec(p.conditionText)?.[1].toUpperCase();
  return by ? { word: AGGREGATE_WORDS[by] } : null;
}

/** What a filter lets through: a record, or for a `HAVING` a group of records. */
const recordOf = (rc: RuleContext): string => (rc.tests.some((p) => p.origin === 'where' && aggregateOf(p)) ? 'group' : 'record');
const recordsOf = (rc: RuleContext): string => (recordOf(rc) === 'group' ? 'groups of records' : 'records');

/** The business words for a subject. A constant is named by its own name, never by its value. */
function subjectWords(p: RuleParameter | undefined, ctx: PlainContext): string {
  if (!p?.subject) return 'the value';
  // 3.9.4: `HAVING SUM( dmbtr ) > 10000` asks for the total of a group, not for the amount of a record.
  const total = aggregateOf(p);
  if (total) return total.word === 'number of records' ? total.word : `${total.word} ${lcFirst(humaniseField(p.subject, ctx)) || 'value'}`;
  // A constant's name, not its value; from 3.1.0 with the dictionary (`sap-dictionary.ts`): "Weight unit", not "Gewei".
  if (ctx.words && operatorOf(p) === 'VALUE' && systemStatusOf(p)) return 'system status';
  if (operatorOf(p) === 'VALUE') return lcFirst(humaniseField(p.subject, ctx.reads310 ? { ...ctx, constants: new Map() } : undefined)) || 'the value';
  return lcFirst(humaniseField(p.subject, ctx)) || 'the value';
}

/** 3.9.0: the meaning of an SAP system status a constant holds (`I0002` → "released"), or undefined. */
const systemStatusOf = (p: RuleParameter): string | undefined => businessValueOf('stat', valuesOf(p)[0] ?? '');

/**
 * A subject with its article, once: "the order amount", but "the value" stays "the value" — the fallback of
 * `subjectWords` already carries one, and a template that wrote "the " in front of it said "When the the value is
 * below 3" (3.0.23). Every sentence below that puts "the" before a subject goes through here.
 */
export function theSubject(subject: string): string {
  return /^(?:the|a|an)\s/i.test(subject) ? subject : `the ${subject}`;
}

const MIRRORED: Readonly<Record<string, string>> = { '<': '>', '<=': '>=', '>': '<', '>=': '<=' };

/**
 * 3.9.0: a test the source writes with the value first (`gc_limit < amount`) is held with that operator beside the
 * field, which reads as the opposite ("amount below the limit"). Turned round here, for the words only, while the
 * operator still is the one of the source.
 */
function straightened(p: RuleParameter): RuleParameter {
  const mirrored = MIRRORED[operatorOf(p)];
  if (!mirrored || !p.subject) return p;
  const [, op, right] = /^\S+\s+([<>]=?)\s+(\S+)/.exec(p.conditionText.slice(p.valueOffset)) ?? [];
  return op === operatorOf(p) && right?.toLowerCase() === p.subject.toLowerCase() ? { ...p, operator: mirrored } : p;
}

/** Whether the constant a test reads names the currency of its value (`gc_tol_eur`): then the code does say it. */
const statesCurrency = (p: RuleParameter, words: NonNullable<PlainContext['words']>): boolean =>
  !!p.viaConstant && /^[A-Z]{3} /.test(limitWords(p.viaConstant, '1', words).value);

/** Whether a test is one field against one value — `sy-datum - erdat > days` tests a difference, `NOT a > b` the opposite. */
function comparesPlainly(p: RuleParameter): boolean {
  let start = 0;
  const atom = p.conditionText.split(/(\s(?:AND|OR)\s)/i).find((part) => (start += part.length) > p.valueOffset) ?? '';
  return /^[^\s()]+\s+(?:[<>=]+|EQ|NE|GT|GE|LT|LE)\s+[^\s()]+$/i.test(atom.replace(/^[\s(]+|[\s)]+$/g, ''));
}

/** The condition parameters — the tests — leaving out the declaration of the constant they read. */
const testsOf = (rule: BusinessRule): RuleParameter[] => rule.parameters.filter((p) => operatorOf(p) !== 'VALUE');

const valuesOf = (p: RuleParameter): string[] =>
  (p.values.length ? p.values : [p.literal]).map(unquote).filter((v) => v !== '');

/* ------------------------------------------------------------------ topics */

const TECHNICAL_STEM = /^(?:max_?)?(?:lim|limit|items|rows|lines|max|raw|max_raw|dec|decs|decimals|digits|len|length|size|width|buffer|count|cnt|idx|index|tabix|level|log_?level|loglevel|log|debug|trace|test|testmode|mode|package|pack|packsize|package_size|commit|commit_size|block_size|chunk|retries|retry|timeout|wait)$/;
const TECHNICAL_ROUTINE = /(?:^|_)(?:LOG|LOGGING|TRACE|PROTOCOL|APPL_LOG|BAL|DEBUG|WRITE_LOG|ADD_LOG|ADD_MESSAGE|MSG)(?:_|$)/;

/** A value no business would choose as a limit: 999999, 1000000000 — "no limit" written as a number. */
function isSentinel(value: string): boolean {
  if (!/^\d+$/.test(value)) return false;
  return (/^9{6,}$/.test(value)) || (/^10{6,}$/.test(value));
}

const TOPIC_PATTERNS: Array<[RuleTopic, RegExp]> = [
  ['accounting', /(?:knttp|kostl|aufnr|sakto|hkont|kstar|prctr|posid|pspnr|gl_account|cost_center|account_assign)/],
  ['credit', /(?:cmgst|credit|risk|score|bonit|kred|ctlpc|crblb|klimk|dunn|mahn)/],
  ['materials', /(?:matnr|matkl|mtart|mmsta|mstae|material|stock|^charg$|lgort|^mara$|^marc$)/],
  ['currency', /(?:waers|waerk|currency|curr|gewei|voleh|meins|vrkme|unit|uom)/],
  ['organisation', /(?:^werks$|vkorg|ekorg|bukrs|vtweg|spart|kokrs|plant|purch_org|sales_org|org$)/],
  ['documents', /(?:auart|bsart|blart|fkart|lfart|esart|pstyv|doc_type|doctype|kind|bstnk|^type$|_type$|^typ$|order_type)/],
  ['partners', /(?:kunnr|lifnr|land1|ktokd|ktokk|vendor|customer|kunde|lieferant|partner|country|land$|regio|zterm|payment)/],
  // Short words count only as a whole part of the name: "age" is not in "message", "rate" not in "separate".
  ['dates', /(?:day|date|datum|dat$|budat|bldat|erdat|audat|fkdat|wadat|period|month|year|jahr|monat|tage|week|overdue|(?:^|_)(?:age|old|due)(?:_|$))/],
  ['amounts', /(?:netwr|wrbtr|dmbtr|amount|betrag|kbetr|netpr|price|preis|value|wert|brtwr|total|cost|budget|menge|qty|quantity|weight|volume|ntgew|brgew|pct|percent|toleran|factor|surcharge|(?:^|_)(?:amt|sum|charges?|rate|kg|dev)(?:_|$))/],
  ['status', /(?:status|stat$|role|frg|release|approv|action|level|block|lifsk|faksk|sperr|flag|emergency|priority|prio)/],
];

function topicFromStems(stems: readonly string[], rule: BusinessRule): RuleTopic {
  for (const [topic, re] of TOPIC_PATTERNS) if (stems.some((s) => re.test(s))) return topic;
  if (rule.classes.includes('organisationseinheit')) return 'organisation';
  if (rule.classes.includes('datumsgrenze')) return 'dates';
  if (rule.classes.includes('toleranz')) return 'amounts';
  return 'other';
}

/** Money-like subjects: a limit on them is a decision about an amount. */
const MONEY = /(?:netwr|wrbtr|dmbtr|amount|betrag|kbetr|netpr|price|preis|value|wert|brtwr|total|cost|budget|surcharge|(?:^|_)(?:amt|charges?|fee)(?:_|$))/;

/* ------------------------------------------------------- standard pointers */

/*
 * Where SAP standard may meet a rule: owner decision 21.10.2026 (6) — from the
 * scope items fit to standard uses (`lib/rule-standard-hints.ts`), curated
 * entries only, worded as a check; none when nothing curated matches. The small
 * fixed list of standard functions that stood here before is gone.
 */

/* -------------------------------------------------------- branch reading */

interface ArmPlace {
  branch: Branch;
  arm: BranchArm;
  armIndex: number;
}

/** The arm of an `IF`/`CASE` whose own statement starts on `line`. */
function armAt(control: ExplainFacts['control'], line: number): ArmPlace | null {
  for (const branch of control.branches) {
    const armIndex = branch.arms.findIndex((a) => a.header.lineStart === line && a.kind !== 'else' && a.kind !== 'when-others');
    if (armIndex >= 0) return { branch, arm: branch.arms[armIndex], armIndex };
  }
  return null;
}

function blockOf(structure: ExplainFacts['structure'], branch: Branch): Block | null {
  return structure.blocks.find((b) => b.openIndex === branch.openIndex) ?? null;
}

/** The statements directly in one arm — not those of a block nested in it. */
function armStatements(facts: ExplainFacts, place: ArmPlace): AbapStatement[] {
  const block = blockOf(facts.structure, place.branch);
  const from = place.arm.headerIndex + 1;
  const next = place.branch.arms[place.armIndex + 1];
  const to = next ? next.headerIndex : place.branch.closeIndex;
  const out: AbapStatement[] = [];
  for (let i = from; i < to; i += 1) {
    const around = facts.structure.enclosing[i] ?? [];
    if (block && around[around.length - 1] !== block) continue;
    out.push(facts.statements[i]);
  }
  return out;
}

const insideLoop = (facts: ExplainFacts, index: number): boolean =>
  (facts.structure.enclosing[index] ?? []).some((b) => b.kind === 'loop' || b.kind === 'do' || b.kind === 'while' || b.kind === 'select');

/** What one statement does to the case, in words — or null for one a business reader need not hear about. */
function effectOf(statement: AbapStatement, facts: ExplainFacts, ctx: PlainContext): string | null {
  const text = statement.text.trim();
  const keyword = statement.keyword.toUpperCase();
  const index = facts.statements.indexOf(statement);
  // From 3.9.1: which class does the work is what a branch decides that only creates an object.
  const made = ctx.reads391
    ? /^CREATE\s+OBJECT\s+([\w<>~>-]+)\s+TYPE\s+([\w/]+)/i.exec(text) ?? /^([\w<>~>-]+)\s*\??=\s*NEW\s+([\w/]+)\s*\(/i.exec(text) : null;
  if (made) return `uses the class ${made[2].toUpperCase()} for the ${lcFirst(humaniseField(made[1], ctx))}`;
  if (ctx.reads393) {
    if (/^COMMIT\s+WORK\b/i.test(text)) return 'saves the changes for good';
    if (/^ROLLBACK\s+WORK\b/i.test(text)) return 'takes back the changes not saved yet';
    const started = /^SUBMIT\s+(\(?)([\w/]+)/i.exec(text);
    if (started) return started[1] ? 'starts another program' : `starts the program ${started[2].toUpperCase()}`;
    const called = /^[\w<>/~-]+?(?:->|=>)([\w/~]+)\(/i.exec(text)?.[1];
    if (called) return `goes on to “${stepWords(called.replace(/^.*~/, ''), ctx)}”`;
  }
  switch (keyword) {
    case 'PERFORM': {
      const name = /^PERFORM\s+([\w/]+)/i.exec(text)?.[1];
      return name ? `goes on to “${stepWords(name, ctx)}”` : null;
    }
    case 'CALL': {
      const fm = /^CALL\s+FUNCTION\s+'([^']+)'/i.exec(text)?.[1];
      if (fm) return ctx.words ? `goes on to “${stepWords(fm, ctx, 'function')}”` : `calls “${humaniseRoutine(fm)}”`;
      const tx = /^CALL\s+TRANSACTION\s+'([^']+)'/i.exec(text)?.[1];
      if (tx && ctx.words) return `opens “${stepWords(tx, ctx, 'transaction')}”`;
      if (tx) return `opens transaction ${tx.toUpperCase()}`;
      const method = /^CALL\s+METHOD\s+\S*?(?:->|=>)?(\w+)\s*(?:EXPORTING|IMPORTING|$|\()/i.exec(text)?.[1];
      return method ? `goes on to “${stepWords(method, ctx)}”` : null;
    }
    case 'MESSAGE': {
      const type = (/^MESSAGE\s+([AEIWSX])\d{3}/i.exec(text)?.[1] ?? /\bTYPE\s+'([AEIWSX])'/i.exec(text)?.[1] ?? '').toUpperCase();
      if (type === 'E' || type === 'A' || type === 'X') return 'stops with an error message';
      if (type === 'W') return 'shows a warning';
      return 'shows a message';
    }
    case 'RETURN':
      return 'stops this step for the case';
    case 'EXIT':
      return insideLoop(facts, index) ? 'ends the loop' : 'stops this step for the case';
    case 'CONTINUE':
      return 'skips this entry and takes the next';
    case 'CHECK':
      return insideLoop(facts, index) ? 'skips the entry unless a further check holds' : 'stops this step unless a further check holds';
    case 'STOP':
    case 'LEAVE':
      return 'ends the program';
    case 'RAISE':
      return 'stops with an exception';
    case 'IF':
    case 'CASE':
      return `leaves the decision to a further test (line ${statement.lineStart})`;
    case 'WRITE':
      return 'prints a line in the list';
    case 'SELECT':
      return 'reads data from the database';
    case 'UPDATE':
    case 'INSERT':
    case 'MODIFY':
    case 'DELETE': {
      if (/^(?:INSERT|MODIFY|DELETE)\s+(?:TABLE\s+)?[lgi]t_|\bINTO\s+TABLE\b|^DELETE\s+ADJACENT/i.test(text)) return null;
      return 'saves the change to the database';
    }
    case 'APPEND':
    case 'CLEAR':
    case 'FREE':
    case 'REFRESH':
    case 'SORT':
    case 'READ':
    case 'LOOP':
    case 'ENDLOOP':
    case 'DATA':
    case 'FIELD-SYMBOLS':
    case 'ASSIGN':
      return null;
    case 'ADD':
    case 'SUBTRACT': {
      const target = /\bTO\s+(\S+)$/i.exec(text)?.[1] ?? /\bFROM\s+(\S+)$/i.exec(text)?.[1];
      return target ? `${keyword === 'ADD' ? 'adds to' : 'subtracts from'} the ${lcFirst(humaniseField(target, ctx))}` : null;
    }
    default: {
      const assign = /^([\w<>~-]+)\s*=\s*(.+)$/.exec(text);
      if (!assign) return null;
      const target = lcFirst(humaniseField(assign[1], ctx));
      const value = assign[2].trim();
      if (/^(['`]).*\1$/.test(value) || isNumeric(value)) return `sets the ${target} to ${valueWords(unquote(value), ctx.reads392)}`;
      if (/^abap_true$/i.test(value)) return `marks the case as “${target}”`;
      if (/^(?:abap_false|space)$/i.test(value)) return `clears the ${target}`;
      return `works out “${target}”`;
    }
  }
}

/** Statements that only prepare data inside the program; any other one without words of its own is said to be there. */
const ONLY_PREPARES = /^(?:APPEND|CLEAR|FREE|REFRESH|SORT|READ|LOOP|ENDLOOP|DATA|FIELD-SYMBOLS|ASSIGN|UNASSIGN|MOVE|MOVE-CORRESPONDING|CONCATENATE|SPLIT|CONDENSE|TRANSLATE|REPLACE|FIND|SHIFT|COMPUTE|COLLECT|INSERT|MODIFY|DELETE|TYPES|CONSTANTS|TRY|ENDTRY|CATCH|ENDIF|ENDCASE|ENDDO|ENDWHILE|DO|WHILE)$/i;
const onlyPrepares = (s: AbapStatement): boolean => ONLY_PREPARES.test(s.keyword) || /^[\w<>/~\[\]-]+\s*\??[+\-*/&]?=/.test(s.text.trim());

function joinWords(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** The effects of a run of statements, at most three, each once. */
function effectsOf(statements: readonly AbapStatement[], facts: ExplainFacts, ctx: PlainContext): string[] {
  const out: string[] = [];
  // Further tests are said once, with their lines: "leaves the decision to further tests (lines 445 and 450)".
  const tests: number[] = [];
  for (const s of statements) {
    const keyword = s.keyword.toUpperCase();
    if (keyword === 'IF' || keyword === 'CASE') {
      if (tests.length === 0) out.push('');
      tests.push(s.lineStart);
      continue;
    }
    const e = effectOf(s, facts, ctx);
    if (e && !out.includes(e)) out.push(e);
  }
  const further = tests.length === 1
    ? `leaves the decision to a further test (line ${tests[0]})`
    : `leaves the decision to further tests (lines ${joinWords(tests.map(String))})`;
  const all = out.map((e) => (e === '' ? further : e));
  if (all.length <= 3) return all;
  // Three at most — and the one that ends the flow is never the one left out: it is what the reader most needs.
  const ending = all.filter((e) => ENDS.test(e));
  const rest = all.filter((e) => !ENDS.test(e)).slice(0, Math.max(0, 3 - ending.length));
  return [...rest, ...ending].slice(0, 3);
}

/**
 * An effect that ends the flow for the case — the step or the program stops.
 * A loop that skips one entry and takes the next does not stop anything:
 * it is `SKIPS`, said as a skip, never as a stop.
 */
const STOPS = /^stops|^ends the program/;
const SKIPS = /^skips/;
const ENDS = /^stops|^ends the program|^skips/;

/** How a side ends for the case: it stops, it skips the entry, or it goes on. */
function endingOf(effects: readonly string[]): 'stop' | 'skip' | null {
  if (effects.some((e) => STOPS.test(e))) return 'stop';
  if (effects.some((e) => SKIPS.test(e))) return 'skip';
  return null;
}

/* --------------------------------------------------------------- wording */

const OPERATOR_WORDS: Record<string, string> = {
  '>': 'above', '>=': 'at or above', '<': 'below', '<=': 'at or below', '=': 'equal to', '<>': 'other than',
};


/** "starting with TEST", "ending with -X", "containing DUMMY" — a `CP` pattern in words. */
function patternWords(value: string, reads391 = false): string {
  // From 3.9.1: `+` stands for one character, not for a plus sign.
  if (reads391) {
    const said = patternPredicate(value);
    return said.startsWith('is ') ? said.slice(3) : said.replace(/^(\w+)s with /, '$1ing with ').replace(/^contains /, 'containing ');
  }
  const v = value.replace(/^\*|\*$/g, '');
  if (value.startsWith('*') && value.endsWith('*')) return `containing ${v}`;
  if (value.endsWith('*')) return `starting with ${v}`;
  if (value.startsWith('*')) return `ending with ${v}`;
  return `matching ${value}`;
}

const valueWords = (v: string, reads392 = false): string => (isNumeric(v) ? numberWords(v, reads392) : v);

/** The longest condition a sentence says in full; beyond it the first part and how many follow. */
const MAX_SENTENCE_CONDITION = 180;

/** The condition of a test in words — the engine's phrase, lower-cased, never the code. */
/**
 * 3.9.5: "where nothing found" is no sentence. What a read gives is told as a clause of its own: "nothing was found",
 * "no customer was found", "an entry was found".
 */
function phraseOf(condition: string, ctx: PlainContext, line: number): string {
  const phrase = shortPhraseOf(condition, ctx, line);
  if (ctx.reads395 !== true) return phrase;
  return phrase.replace(/(^| and | or |, )(nothing|no [\w-]+(?: [\w-]+){0,3}?|(?:an )?entry|entries) found(?=$|,| and | or )/g, (_, before: string, what: string) => `${before}${what === 'entries' ? 'entries were' : `${what === 'entry' ? 'an entry' : what} was`} found`);
}

function shortPhraseOf(condition: string, ctx: PlainContext, line: number): string {
  const phrase = conditionToPhrase(condition, ctx, line);
  // 3.9.0: a label's short form ("…, and 2 more conditions") leaves out what a sentence has room for.
  const cut = !!ctx.words && /\b(?:and|or) \d+ more\b|^Rule on /.test(phrase);
  if (phrase !== 'Condition met' && !cut) return lcFirst(phrase);
  // Too long for a label: the whole condition in words, without a length limit.
  const full = ruleConditionText(condition, ctx, line).full;
  if (cut && (!full || full.length > MAX_SENTENCE_CONDITION)) return lcFirst(phrase);
  return full ? lcFirst(full) : 'its condition holds';
}

function parentWords(branch: EnclosingBranch, ctx: PlainContext): string {
  const notHeld = (conditions: readonly string[]) =>
    conditions.map((c) => `not “${phraseOf(c, ctx, branch.chainLine)}”`).join(' and ');
  if (branch.kind === 'if') return `“${phraseOf(branch.condition ?? '', ctx, branch.line)}”`;
  if (branch.kind === 'elseif') {
    const earlier = notHeld(branch.earlier);
    return `${earlier ? `${earlier} but ` : ''}“${phraseOf(branch.condition ?? '', ctx, branch.line)}”`;
  }
  if (branch.kind === 'else') return notHeld(branch.earlier) || 'the test before it does not hold';
  const selector = lcFirst(humaniseField(branch.selector ?? '', ctx)) || 'the value';
  if (branch.kind === 'when') return `${selector} is ${branch.condition?.split(/\s+OR\s+|,\s*/i).map(unquote).join(' or ')}`;
  return `${selector} is none of ${branch.earlier.flatMap((e) => e.split(/\s+OR\s+|,\s*/i)).map(unquote).join(', ')}`;
}

/**
 * The condition a test stands for. A `WHEN` arm's rule is labelled
 * `CASE gs_eban-knttp: 'K'`, its condition text only the values; as a
 * condition it is the selector equal to one of them (as `business-card.ts` reads it).
 */
function conditionFor(rule: BusinessRule, p: RuleParameter): string {
  const when = /^CASE\s+(\S+):\s*(.+)$/.exec(rule.label);
  if (!when) return p.conditionText;
  return when[2].split(/,\s*/).filter(Boolean).map((v) => `${when[1]} = ${v}`).join(' OR ');
}

/* ---------------------------------------------------------------- explain */

interface RuleContext {
  rule: BusinessRule;
  tests: RuleParameter[];
  first: RuleParameter | undefined;
  subject: string;
  stems: string[];
  declarationOnly: boolean;
  unreached: boolean;
  control: boolean;
  place: ArmPlace | null;
  statementIndex: number;
  anchor: SourceRange;
  /** From engine 3.0.20: a cap of a thousand million or more is technical on any subject. */
  reads3020: boolean;
  /** From engine 3.1.0: such a cap counts only where every test of the rule compares against one (`capOnly`). */
  reads310: boolean;
  /**
   * From engine 3.0.21: where a constant no condition tests filters what the program reads or sets what it writes
   * (`constantUsesOf`). Non-empty only for such a constant, which is then not `declarationOnly`.
   */
  uses: ConstantUse[];
  /** From engine 3.9.0, for a rule that begins with a `WHERE` on a constant: where the program also writes that constant. */
  writes: ConstantUse[];
  /** From engine 3.9.0: the conditions name no fixed value — data of the case is compared with data, or a mark is asked for. */
  valueFree: boolean;
  /** From engine 3.9.0, for a rule that begins with a `WHERE`: what the statement does with the records it selects. */
  records: string | null;
  /** From engine 3.9.1 (`engine-reads-391-gate.ts`). */
  reads391: boolean;
  /** From engine 3.9.2 (`engine-reads-392-gate.ts`). */
  reads392: boolean;
  /** From engine 3.9.1: `sy-subrc` right after a `SELECT` — the test asks whether a record exists, not how the program ran. */
  asksForRecord: boolean;
  /** From engine 3.9.5: `sy-subrc` right after a lock request — the test asks whether another user works on the object. */
  asksForLock: boolean;
}

/** What a statement does with the records its `WHERE` selects: "reads", "goes through", "deletes", "changes". */
const RECORDS: Readonly<Record<string, string>> = { LOOP: 'goes through', DELETE: 'deletes', UPDATE: 'changes', MODIFY: 'changes' };

function contextOf(rule: BusinessRule, facts: ExplainFacts, ctx: PlainContext, reads3020 = false, reads3021 = false, run: RunFacts | null = null, reads391 = false): RuleContext {
  const reads390 = run !== null;
  const tests = testsOf(rule);
  const first = tests[0] ?? rule.parameters[0];
  const stems = [...new Set(rule.parameters.map((p) => fieldStem(p.subject)).filter(Boolean))];
  const conditionLine = tests[0]?.lineStart ?? rule.parameters[0]?.lineStart ?? rule.sentences[0]?.anchors[0]?.lineStart ?? 1;
  // A `WHERE` and an arm of a `COND` stand inside a statement that is no test itself (3.9.0).
  const inside = tests[0]?.origin === 'where' || tests[0]?.origin === 'expression';
  const bare = (t: string) => t.replace(/\s+/g, '').toUpperCase();
  const around = inside ? facts.statements.flatMap((s, i) => (s.lineStart <= conditionLine && conditionLine <= s.lineEnd ? [i] : [])) : [];
  const statementIndex = inside
    ? around.find((i) => bare(facts.statements[i].text).includes(bare(tests[0].conditionText))) ?? around[0] ?? -1
    : facts.statements.findIndex((s) => s.lineStart === conditionLine && (/^(?:IF|ELSEIF|WHEN|CHECK|WHILE|CASE)$/.test(s.keyword.toUpperCase()) || (tests[0]?.origin === 'assert' && s.keyword.toUpperCase() === 'ASSERT')));
  const anchor = tests[0] ? range(tests[0].lineStart, tests[0].lineEnd) : rule.sentences[0]?.anchors[0] ? range(rule.sentences[0].anchors[0].lineStart, rule.sentences[0].anchors[0].lineEnd) : range(conditionLine);
  const declarationOnly = rule.withoutProcessElement?.reason === 'declaration-only' || tests.length === 0;
  // 3.0.21 (owner decision 22.10.2026): a constant that filters what is read or sets what is written is a business
  // decision, not "declared, not used". Only a constant that reaches no condition, WHERE or write stays as it was.
  const decl = rule.parameters[0];
  // 3.9.0: a constant a `WHERE` names is part of that rule; what the program writes it into still belongs to it — and
  // is all that is left of it where no run reaches the `WHERE`.
  const writes = run && tests[0]?.origin === 'where'
    ? rule.parameters.filter((p) => p.origin === 'constant' && p.subject).flatMap((p) => constantUsesOf(facts.statements, p.subject!, p.lineStart, run)).filter((u) => u.kind === 'sets')
    : [];
  const unreached = rule.withoutProcessElement?.reason === 'unreached';
  const uses = unreached && writes.length > 0 ? writes
    : reads3021 && declarationOnly && decl?.subject && operatorOf(decl) === 'VALUE' ? constantUsesOf(facts.statements, decl.subject, decl.lineStart, run) : [];
  return {
    rule,
    tests,
    first,
    subject: subjectWords(first, ctx),
    stems,
    declarationOnly: declarationOnly && uses.length === 0,
    unreached: unreached && writes.length === 0,
    control: rule.type === 'control',
    place: tests[0] && !inside ? armAt(facts.control, tests[0].lineStart) : null,
    statementIndex,
    anchor: uses.length > 0 ? range(uses[0].lineStart, uses[0].lineEnd) : anchor,
    reads3020,
    reads310: ctx.reads310 === true,
    uses,
    writes,
    valueFree: reads390 && tests.length > 0 && tests.every((p) => valuesOf(p).length === 0),
    records: tests[0]?.origin === 'where' ? RECORDS[facts.statements[statementIndex]?.keyword.toUpperCase() ?? ''] ?? 'reads' : null,
    reads391,
    reads392: run?.reads392 === true,
    asksForLock: ctx.reads395 === true && /^CALL\s+FUNCTION\s+['`]ENQUEUE_/i.test(facts.statements[statementIndex - 1]?.text ?? ''),
    asksForRecord: reads391 && /^(?:SELECT|ENDSELECT)$/.test(facts.statements[statementIndex - 1]?.keyword.toUpperCase() ?? ''),
  };
}

/** "line 155", "lines 155 and 270", "lines 155, 270, 300, 365 and 2 more" — the lines of a constant's uses. */
function usesLines(uses: readonly ConstantUse[]): string {
  const lines = [...new Set(uses.map((u) => u.lineStart))];
  const shown = lines.slice(0, 4).map(String);
  const more = lines.length - shown.length;
  const list = more > 0 ? `${shown.join(', ')} and ${more} more` : joinWords(shown);
  return `${lines.length === 1 ? 'line' : 'lines'} ${list}`;
}

/** "decides which data the program reads", "is written into what the program creates", or both. */
function constantWhat(uses: readonly ConstantUse[]): string {
  const filter = uses.some((u) => u.kind === 'filter');
  const sets = uses.some((u) => u.kind === 'sets');
  const selects = uses.some((u) => u.kind === 'selects');
  if (!filter && !sets && !selects) return 'is set by the program';
  return [filter ? 'decides which data the program reads' : '', selects ? 'decides which data the program works on' : '', sets ? 'is written into what the program creates' : ''].filter(Boolean).join(' and ');
}

const usesAnchors = (uses: readonly ConstantUse[]): SourceRange[] => uses.slice(0, 8).map((u) => range(u.lineStart, u.lineEnd));

/** What a constant that filters or sets does, in one sentence for a business reader (3.0.21). */
function constantDoes(rc: RuleContext, ctx: PlainContext): ExplainedSentence {
  const decl = rc.rule.parameters[0];
  const fixed = ctx.words && isObjectName(valuesOf(decl)[0] ?? '');
  const value = valueWords(valuesOf(decl)[0] ?? '', ctx.reads392);
  const filters = rc.uses.filter((u) => u.kind === 'filter');
  const sets = rc.uses.filter((u) => u.kind === 'sets');
  const selects = rc.uses.filter((u) => u.kind === 'selects');
  const parts: string[] = [];
  if (fixed) {
    // 3.9.0: the value is the name of a form, a group, a program — the evidence keeps it, a business reader needs what it is.
    const what = /^unexplained/i.test(rc.subject) ? 'a fixed technical name' : `one fixed ${rc.subject}`;
    if (selects.length) parts.push(`The program compares its data with ${what} to choose what it works on (${usesLines(selects)}).`);
    if (filters.length && rc.reads392) parts.push(`On ${usesLines(filters)} the program reads only data with ${what}; other data is left out there.`);
    else if (filters.length) parts.push(`The program reads only data with ${what} (${usesLines(filters)}); other data is never read, so it is never processed.`);
    if (sets.length) parts.push(`${parts.length ? 'It also writes' : 'The program writes'} ${what} into what it creates or changes (${usesLines(sets)}).`);
    if (!parts.length) parts.push(`The program sets ${what} (${usesLines(rc.uses)}); the code does not show it in anything it creates or changes.`);
    return { text: parts.join(' '), anchors: usesAnchors(rc.uses) };
  }
  if (selects.length) parts.push(`The program compares ${rc.subject} with ${value} to choose the data it works on (${usesLines(selects)}).`);
  // From 3.9.2 the sentence speaks of the statement on that line; another read of the program may take other data.
  if (filters.length && rc.reads392) parts.push(`On ${usesLines(filters)} the program reads only data with ${rc.subject} ${value}; data with any other ${rc.subject} is left out there.`);
  else if (filters.length) parts.push(`The program reads only data with ${rc.subject} ${value} (${usesLines(filters)}); data with any other ${rc.subject} is never read, so it is never processed.`);
  if (sets.length) parts.push(`${parts.length ? 'It also writes' : 'The program writes'} ${rc.subject} ${value} into what it creates or changes (${usesLines(sets)}).`);
  if (!parts.length) parts.push(`The program sets ${rc.subject} to ${value} (${usesLines(rc.uses)}); the code does not show the value in anything it creates or changes.`);
  return { text: parts.join(' '), anchors: usesAnchors(rc.uses) };
}

/** A cap of a thousand million or more (3.0.20). */
const CAP = /^(?:10{9,}|9{9,})$/;
/**
 * From 3.1.0: a parameter that is a cap — the constant's declaration, or a comparison that bounds a value by caps only
 * (`isCap`). An equality test is not: `= '1000000000'` can be a document number.
 */
const capOnly = (isCap: (v: string) => boolean) => (p: RuleParameter): boolean =>
  operatorOf(p) === 'VALUE' || (/^(?:<|<=|>|>=|BETWEEN)$/.test(operatorOf(p)) && valuesOf(p).length > 0 && valuesOf(p).every(isCap));

function technicalOf(rc: RuleContext, demo: boolean): ExplainedSentence | null {
  const { rule } = rc;
  const values = rule.parameters.flatMap(valuesOf);
  const routines = rule.sources.map((s) => (s.routine ?? '').toUpperCase());
  const where = rc.anchor;
  if (demo) return { text: 'It selects the program’s own demo data — test data, not a business decision.', anchors: [where] };
  if (rc.stems.some((s) => /^sy-|^(?:subrc|tabix|index|dbcnt)$/.test(s) && !((rc.asksForRecord || rc.asksForLock) && /^(?:sy-)?subrc$/.test(s)))) {
    return { text: 'It reads a system field of the program run, not a business value.', anchors: [where] };
  }
  // A number alone proves nothing: 999999 can be a business limit on an amount.
  // Only a subject named as a setting of the
  // program makes the rule technical; the sentinel then says what its value is.
  const technicalSubject = rc.stems.length > 0 && rc.stems.every((s) => TECHNICAL_STEM.test(s));
  // From engine 3.0.20 (owner report 21.10.2026, "Only maximum scaled 1000000000000 is processed" first
  // in "What it decides"): a cap of a thousand million or more is "no limit" on any subject.
  if (rc.reads3020 && values.some((v) => CAP.test(v)) && (!rc.reads310 || rule.parameters.every(capOnly((v) => CAP.test(v))))) {
    const v = values.find((x) => CAP.test(x)) ?? '';
    return { text: `${numberWords(v, rc.reads392)} is “no limit” written as a number — a technical cap, not a business limit.`, anchors: [where] };
  }
  if (technicalSubject && values.some(isSentinel)) {
    const v = values.find(isSentinel) ?? '';
    return { text: `${numberWords(v, rc.reads392)} is “no limit” written as a number — a technical cap, not a business limit.`, anchors: [where] };
  }
  if (technicalSubject) {
    return { text: `${ucFirst(rc.subject)} is a setting of the program itself — how it counts, rounds or logs — not a business decision.`, anchors: [where] };
  }
  if (routines.length > 0 && routines.every((r) => TECHNICAL_ROUTINE.test(r))) {
    return { text: `It stands in “${humaniseRoutine(routines[0])}”, which writes the program’s log, not a business result.`, anchors: [where] };
  }
  return null;
}

/**
 * The first condition of a rule as one test: its subject, its operator and
 * every value the condition tests that subject against (`land1 <> 'DE' AND
 * land1 <> 'AT'` is one test on the country with two values). `mixed` when the
 * condition tests more than one subject — then no single-subject sentence fits.
 */
interface FirstTest {
  p: RuleParameter;
  op: string;
  values: string[];
  subject: string;
  mixed: boolean;
  /** The other subjects of the same condition with a value the example can name. */
  partners: RuleParameter[];
}

function firstTestOf(rc: RuleContext, ctx: PlainContext): FirstTest | null {
  return rc.tests[0] ? testAt(rc, rc.tests[0], ctx) : null;
}

function testAt(rc: RuleContext, p: RuleParameter, ctx: PlainContext): FirstTest {
  const op = operatorOf(p);
  const same = rc.tests.filter((q) => q.lineStart === p.lineStart && fieldStem(q.subject) === fieldStem(p.subject) && operatorOf(q) === op);
  const values = [...new Set(same.flatMap(valuesOf))];
  const others = rc.tests.filter((q) => q.lineStart === p.lineStart && fieldStem(q.subject) !== fieldStem(p.subject));
  // A condition joining other tests the parameters do not hold (a flag, a field
  // against a field) is mixed as well: its sentence names the whole condition.
  const parts = conditionFor(rc.rule, p).split(/\s+(?:AND|OR)\s+/i).length;
  return { p, op, values, subject: subjectWords(p, ctx), mixed: others.length > 0 || parts > same.length || rc.valueFree, partners: others };
}

/**
 * The records a `WHERE` selects, in words: only the tests that decide ("the status is N or W"), not the keys that find
 * the matching record. A condition with an `OR` is said whole; where the plain wording cannot read it, by its subjects.
 */
function recordsWords(rc: RuleContext, ctx: PlainContext): string {
  const first = rc.tests[0];
  const tests = rc.tests.filter((p) => p.lineStart === first.lineStart && p.conditionText === first.conditionText);
  const whole = conditionFor(rc.rule, first);
  if (/\sOR\s/i.test(whole) || tests.some((p) => !p.subject || /BETWEEN|^NOT/.test(operatorOf(p)))) {
    const phrase = phraseOf(whole, ctx, first.lineStart);
    if (phrase !== 'its condition holds') return phrase;
    return `a condition on ${joinWords([...new Set(tests.map((p) => theSubject(subjectWords(p, ctx))))])} holds`;
  }
  const byField = new Map<string, FirstTest>();
  for (const p of tests) {
    const key = `${p.subject}|${operatorOf(p)}`;
    const t = byField.get(key);
    if (t) t.values.push(...valuesOf(p));
    else byField.set(key, { p, op: operatorOf(p), values: valuesOf(p), subject: subjectWords(p, ctx), mixed: false, partners: [] });
  }
  // 3.9.1: a blank or set mark (`loekz = space`) is a value the code names, though not a number or a code.
  const markOf = (p: RuleParameter): string | null => {
    const name = (p.subject ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const mark = rc.reads391 ? new RegExp(`(?:^|\\s)${name}\\s*(=|<>|EQ|NE)\\s*@?(space|abap_true|abap_false|'\\s*'|'X')(?=\\s|$)`, 'i').exec(whole) : null;
    const phrase = mark ? phraseOf(`${p.subject} ${mark[1]} ${mark[2]}`, ctx, p.lineStart) : null;
    return phrase && phrase !== 'its condition holds' ? phrase : null;
  };
  return joinWords([...byField.values()].map((t) => (t.values.length
    ? `${theSubject(t.subject)} ${conditionWords(t, ctx.reads391, ctx.reads392)}`
    : markOf(t.p) ?? `${theSubject(t.subject)} is ${OPERATOR_WORDS[t.op] ?? 'compared with'} a value known only when the program runs`)));
}

function protectsOf(rc: RuleContext, sidesHolds: string[], sidesOtherwise: string[], ctx: PlainContext): ExplainedSentence {
  const { rule, subject } = rc;
  const anchors = [rc.anchor];
  if (rc.uses.length > 0) return constantDoes(rc, ctx);
  if (rc.declarationOnly) {
    const decl = rule.parameters[0];
    const fixed = decl ? valuesOf(decl).map((x) => valueWords(x, rc.reads392)).join(', ') : '';
    return {
      text: `It names a fixed value${fixed ? ` — ${subject} ${fixed} —` : ''} that no condition in this program reads, so as written it decides nothing.`,
      anchors: decl ? [range(decl.lineStart, decl.lineEnd)] : anchors,
    };
  }
  const t = firstTestOf(rc, ctx);
  const condition = t ? phraseOf(conditionFor(rule, t.p), ctx, t.p.lineStart) : 'its condition holds';
  // Which side ends the flow decides the sentence: an IF whose branch returns
  // keeps the cases where it holds out, a CHECK lets only those cases through.
  // A loop skip is said as a skip: the loop goes on with the next entry.
  if (rc.records) {
    const first = rc.tests[0];
    const alike = rc.tests.filter((p) => p.origin === 'where' && p.subject === first.subject && p.literal === first.literal && operatorOf(p) === operatorOf(first));
    const places = [...new Map(alike.map((p) => [p.lineStart, { kind: 'filter' as const, lineStart: p.lineStart, lineEnd: p.lineEnd, routine: null }])).values()];
    const at = places.length > 1 ? ` (${usesLines(places)})` : '';
    const constant = rule.parameters.find((p) => p.origin === 'constant');
    // 3.9.1: a range table that is filled under a condition only.
    const filled = rule.sentences.flatMap((s) => (s.key === 'range-filled' ? /under the condition on line (\d+)/.exec(s.text)?.[1] ?? [] : []))[0];
    const written = rc.writes.length > 0 ? ` It also writes ${valuesOf(constant!).map((x) => valueWords(x, rc.reads392)).join(', ')} into what it creates or changes (${usesLines(rc.writes)}).` : '';
    return {
      text: `The program ${rc.records} only ${recordsOf(rc)} where ${recordsWords(rc, ctx)}${at}; any other ${recordOf(rc)} is left out.${filled === undefined ? '' : ` That is so only when the condition on line ${filled} holds; otherwise the records are not limited this way.`}${written}`,
      anchors: [...anchors, ...usesAnchors([...places.slice(1), ...rc.writes])],
    };
  }
  const holdsEnd = endingOf(sidesHolds) ?? (rc.control && sidesHolds.length + sidesOtherwise.length === 0 ? 'stop' : null);
  // 3.9.0: an arm of a CASE that compares with data. Another arm lets its own cases through as well, so WHEN OTHERS is not "every other case".
  const among = rc.place?.arm.kind === 'when' && t?.p.origin === 'if' && rc.place.branch.arms.filter((a) => a.kind === 'when').length > 1;
  const otherwiseEnd = among ? null : endingOf(sidesOtherwise);
  const what = (end: 'stop' | 'skip') => (end === 'stop' ? 'the program stops here' : 'the program skips the entry and takes the next');
  if (holdsEnd) {
    if (t && !t.mixed && t.op === '<>' && t.values.length > 0) {
      const listed = joinWords(t.values.map((x) => valueWords(x, rc.reads392))).replace(/ and ([^,]+)$/, ' or $1');
      return { text: `Only cases with ${t.subject} ${listed} go further; for every other ${t.subject} ${what(holdsEnd)}.`, anchors };
    }
    return holdsEnd === 'stop'
      ? { text: `It keeps cases where ${condition} from going further: for them the program stops here.`, anchors }
      : { text: `It leaves out entries where ${condition}: the program skips them and goes on with the next entry.`, anchors };
  }
  if (otherwiseEnd) {
    if (t && !t.mixed && (t.op === '<>' || t.op === '=') && t.values.length > 0) {
      const listed = joinWords(t.values.map((x) => valueWords(x, rc.reads392))).replace(/ and ([^,]+)$/, ' or $1');
      return t.op === '<>'
        ? { text: `Only cases with a ${t.subject} other than ${listed} go further; for ${listed} ${what(otherwiseEnd)}.`, anchors }
        : { text: `Only cases with ${t.subject} ${listed} go further; for every other ${t.subject} ${what(otherwiseEnd)}.`, anchors };
    }
    return otherwiseEnd === 'stop'
      ? { text: `It lets a case through only where ${condition}; every other case stops here.`, anchors }
      : { text: `It takes an entry further only where ${condition}; the program skips every other entry and goes on with the next.`, anchors };
  }
  if (!t || t.mixed) {
    return { text: `It gives cases where ${condition} their own handling.`, anchors };
  }
  const { op, values } = t;
  const v = values[0] ?? '';
  if (OPERATOR_WORDS[op] && isNumeric(v) && op !== '=' && op !== '<>') {
    return { text: `It sets a limit on ${theSubject(t.subject)}: ${OPERATOR_WORDS[op]} ${numberWords(v, rc.reads392)}, a case is handled differently from the rest.`, anchors };
  }
  const either = (list: readonly string[]) => joinWords(list.map((x) => valueWords(x, rc.reads392))).replace(/ and ([^,]+)$/, ' or $1');
  if (rule.classes.includes('organisationseinheit') && op === '=' && values.length > 0) {
    return { text: `It ties this part of the program to ${t.subject} ${either(values)}; other units are not handled by this branch.`, anchors };
  }
  if (op === '<>' && values.length > 0) {
    return { text: `It treats every ${t.subject} except ${joinWords(values.map((x) => valueWords(x, rc.reads392)))} differently from the rest.`, anchors };
  }
  if ((op === 'CP' || op === 'NP') && values.length > 0) {
    return { text: `It picks out cases whose ${t.subject} is ${values.map((v) => patternWords(v, ctx.reads391)).join(' or ')} for their own handling.`, anchors };
  }
  if (values.length > 0 && (op === '=' || op === 'IN')) {
    return { text: `It gives cases with ${t.subject} ${either(values)} their own handling.`, anchors };
  }
  return { text: `It gives cases where ${condition} their own handling.`, anchors };
}

function exampleOf(rc: RuleContext, siblings: ReadonlyMap<string, string[]>, ctx: PlainContext): ExplainedSentence | null {
  const { rule } = rc;
  if (rc.uses.length > 0) {
    const decl = rule.parameters[0];
    const v = valueWords(valuesOf(decl)[0] ?? '', rc.reads392);
    const filter = rc.uses.find((u) => u.kind === 'filter');
    const Subject = ucFirst(rc.subject);
    const selects = rc.uses.find((u) => u.kind === 'selects');
    if (!filter && selects) return { text: `With another value than ${v}, the program works on other data (line ${selects.lineStart}).`, anchors: [range(selects.lineStart, selects.lineEnd)] };
    if (rc.uses.every((u) => u.kind === 'assigns')) {
      return { text: `Where line ${rc.uses[0].lineStart} runs, ${rc.subject} is ${v}, whatever the data; another ${rc.subject} needs a change of the program.`, anchors: [range(rc.uses[0].lineStart, rc.uses[0].lineEnd)] };
    }
    if (filter && rc.reads392) return { text: `${Subject} ${v}: read on line ${filter.lineStart}. Any other ${rc.subject}: not read there.`, anchors: [range(filter.lineStart, filter.lineEnd)] };
    return filter
      ? { text: `${Subject} ${v}: read and processed. Any other ${rc.subject}: not read at all (line ${filter.lineStart}).`, anchors: [range(filter.lineStart, filter.lineEnd)] }
      : { text: `Every record the program writes there gets ${rc.subject} ${v} (line ${rc.uses[0].lineStart}); another ${rc.subject} needs a change of the program.`, anchors: [range(rc.uses[0].lineStart, rc.uses[0].lineEnd)] };
  }
  if (rc.declarationOnly) {
    const decl = rule.parameters[0];
    const v = decl ? valuesOf(decl)[0] : undefined;
    if (!decl || !v) return null;
    return { text: `The code declares ${theSubject(rc.subject)} as ${valueWords(v, rc.reads392)} on line ${decl.lineStart} and never tests a case against it.`, anchors: [range(decl.lineStart, decl.lineEnd)] };
  }
  const t = firstTestOf(rc, ctx);
  if (!t || t.values.length === 0) return null;
  const { p, op, values } = t;
  const anchors = [range(p.lineStart, p.lineEnd)];
  const subject = t.subject;
  const Subject = ucFirst(subject);
  // The other tests of an AND with a value of their own go into the example.
  const holdsOf = (q: RuleParameter): string | null => {
    const qop = operatorOf(q);
    const qv = valuesOf(q)[0];
    if (!qv) return null;
    const qs = subjectWords(q, ctx);
    if (isNumeric(qv) && (qop === '>' || qop === '>=' || qop === '<' || qop === '<=')) {
      return `${qs} ${numberWords(qop === '>' ? beside(qv, 1, rc.reads392) : qop === '<' ? beside(qv, -1, rc.reads392) : qv, rc.reads392)}`;
    }
    if (qop === '=') return `${qs} ${valueWords(qv, rc.reads392)}`;
    return null;
  };
  const and = /\sAND\s/i.test(conditionFor(rule, p));
  const extra = and ? t.partners.map(holdsOf).filter((s): s is string => !!s) : [];
  const also = extra.length ? ` together with ${joinWords(extra)}` : '';
  // "When the rest of the condition holds" — said whenever the condition has more than the example names.
  // An OR holds on any one part; an AND only with every part, so the example says so when it names fewer.
  const rest = and && conditionFor(rule, p).split(/\s+AND\s+/i).length > 1 + extra.length
    ? ' (when the rest of its condition holds)'
    : '';
  const others = (siblings.get(fieldStem(p.subject)) ?? []).filter((v) => !values.includes(v));
  const either = (list: readonly string[]) => joinWords(list.map((x) => valueWords(x, rc.reads392))).replace(/ and ([^,]+)$/, ' or $1');

  if (values.length === 1 && isNumeric(values[0]) && (op === '>' || op === '>=' || op === '<' || op === '<=')) {
    const v = values[0];
    const applies = op === '>' ? beside(v, 1, rc.reads392) : op === '<' ? beside(v, -1, rc.reads392) : v;
    const not = op === '>' || op === '<' ? v : op === '>=' ? beside(v, -1, rc.reads392) : beside(v, 1, rc.reads392);
    const caveat = p.caveat ? ' The code does not say in which currency or unit.' : '';
    return {
      text: `${Subject} ${numberWords(applies, rc.reads392)}${also}: the rule applies${rest}. ${Subject} ${numberWords(not, rc.reads392)}: it does not.${caveat}`,
      anchors,
    };
  }
  if ((op === 'CP' || op === 'NP') && values.length > 0) {
    const words = values.map((v) => patternWords(v, ctx.reads391));
    return {
      text: `${Subject} ${words.join(' or ')}: the rule ${op === 'CP' ? 'applies' : 'does not apply'}${rest}. Any other ${subject}: it ${op === 'CP' ? 'does not' : 'does'}.`,
      anchors,
    };
  }
  if (op === '<>') {
    return {
      text: `${Subject} ${either(values)}: the rule does not apply. Any other ${subject}: it does${rest}.`,
      anchors,
    };
  }
  if (op === '=' || op === 'IN') {
    const head = `${Subject} ${either(values)}${also}: the rule applies${rest}.`;
    const tail = others.length ? ` ${Subject} ${valueWords(others[0], rc.reads392)} is handled by another rule.` : ` Any other ${subject}: it does not.`;
    return { text: `${head}${tail}`, anchors };
  }
  return null;
}

function sidesOf(rc: RuleContext, facts: ExplainFacts, ctx: PlainContext): { holds: ExplainedSentence; otherwise: ExplainedSentence; holdsEffects: string[]; otherwiseEffects: string[] } | null {
  if (rc.declarationOnly || rc.uses.length > 0) return null;
  const p = rc.tests[0];
  if (!p) return null;
  const statement = rc.statementIndex >= 0 ? facts.statements[rc.statementIndex] : null;
  const keyword = statement?.keyword.toUpperCase();
  if (keyword === 'CHECK') {
    const loop = insideLoop(facts, rc.statementIndex);
    const otherwiseEffects = [loop ? 'skips this entry and takes the next' : 'stops this step for the case'];
    return {
      holds: { text: 'Where it holds: the program goes on with the case.', anchors: [range(p.lineStart, p.lineEnd)] },
      otherwise: { text: `Where it does not: the program ${otherwiseEffects[0]}.`, anchors: [range(p.lineStart, p.lineEnd)] },
      holdsEffects: [],
      otherwiseEffects,
    };
  }
  if (p.origin === 'assert') {
    const effect = 'ends with a runtime error';
    return {
      holds: { text: 'Where it holds: the program goes on with the case.', anchors: [range(p.lineStart, p.lineEnd)] },
      otherwise: { text: `Where it does not: the program ${effect}${p.checkpoint ? `, but only while the checkpoint group ${p.checkpoint} is set to end it` : ''}.`, anchors: [range(p.lineStart, p.lineEnd)] },
      holdsEffects: [],
      otherwiseEffects: [effect],
    };
  }
  if (keyword === 'WHILE') {
    return {
      holds: { text: 'Where it holds: the loop runs again.', anchors: [range(p.lineStart, p.lineEnd)] },
      otherwise: { text: 'Where it does not: the loop ends and the program goes on after it.', anchors: [range(p.lineStart, p.lineEnd)] },
      holdsEffects: [],
      otherwiseEffects: [],
    };
  }
  if (p.row) {
    const missing: Record<NonNullable<RuleParameter['row']>['missing'], string> = {
      assign: 'the program picks no row and goes on',
      exists: 'the program finds that there is no such row',
      index: 'the program finds no such row',
      optional: 'the program goes on with an empty row',
      default: 'the program takes a default instead',
      error: 'the program ends with a runtime error unless it handles the missing row',
    };
    return {
      holds: { text: 'Where a row fits: the program works with that row.', anchors: [rc.anchor] },
      otherwise: { text: `Where none does: ${missing[p.row.missing]}.`, anchors: [rc.anchor] },
      holdsEffects: [],
      otherwiseEffects: [],
    };
  }
  if (rc.records) {
    return {
      holds: { text: `Where it holds: the program ${rc.records} the ${recordOf(rc)}.`, anchors: [rc.anchor] },
      otherwise: { text: `Where it does not: the ${recordOf(rc)} is left out.`, anchors: [rc.anchor] },
      holdsEffects: [],
      otherwiseEffects: [],
    };
  }
  if (p.gives) {
    const target = lcFirst(humaniseField(p.gives.target, ctx));
    const { value } = p.gives;
    const effect = value === null ? `marks the case as “${target}”`
      : /^(['`]).*\1$/.test(value) || isNumeric(value) ? `sets the ${target} to ${valueWords(unquote(value), rc.reads392)}`
        : `works out “${target}”`;
    return {
      holds: { text: `Where it holds: the program ${effect}.`, anchors: [rc.anchor] },
      otherwise: {
        text: value === null ? `Where it does not: “${target}” stays empty.`
          : p.arm?.last && p.arm.earlier.length === 0 && p.arm.otherwise === null ? `Where it does not: “${target}” is empty.`
            : p.arm?.last && p.arm.earlier.length === 0 && (/^(['`]).*\1$/.test(p.arm.otherwise ?? '') || isNumeric(p.arm.otherwise ?? '')) ? `Where it does not: the program sets the ${target} to ${valueWords(unquote(p.arm.otherwise!), rc.reads392)}.`
              : 'Where it does not: the other cases of the same expression decide.',
        anchors: [rc.anchor],
      },
      holdsEffects: [effect],
      otherwiseEffects: [],
    };
  }
  const place = rc.place;
  if (!place) return null;
  const body = armStatements(facts, place);
  const holdsEffects = effectsOf(body, facts, ctx);
  const armRange = range(place.arm.lineStart, place.arm.lineEnd);
  const holds: ExplainedSentence = {
    text: holdsEffects.length
      ? `Where it holds: the program ${joinWords(holdsEffects)}.`
      : ctx.reads393 && !body.every(onlyPrepares)
        ? 'Where it holds: the branch runs steps this reading has no words for; its lines show them.'
        : 'Where it holds: the branch does nothing a business reader would see — it prepares data for later steps.',
    anchors: [armRange],
  };
  const rest = place.branch.arms.slice(place.armIndex + 1);
  const next = rest[0];
  let otherwise: ExplainedSentence;
  let otherwiseEffects: string[] = [];
  if (!next) {
    otherwise = {
      text: `Where it does not: this branch is skipped and the program goes on after ${lineWord(range(place.branch.lineEnd))}.`,
      anchors: [range(place.branch.lineStart, place.branch.lineEnd)],
    };
  } else if (next.kind === 'else' || next.kind === 'when-others') {
    otherwiseEffects = effectsOf(armStatements(facts, { branch: place.branch, arm: next, armIndex: place.armIndex + 1 }), facts, ctx);
    otherwise = {
      text: otherwiseEffects.length
        ? `Where it does not: the program ${joinWords(otherwiseEffects)}.`
        : 'Where it does not: the program goes on without this step.',
      anchors: [range(next.lineStart, next.lineEnd)],
    };
  } else if (next.kind === 'elseif') {
    otherwise = {
      text: `Where it does not: the next test decides — “${phraseOf(next.condition, ctx, next.header.lineStart)}” (line ${next.header.lineStart}).`,
      anchors: [range(next.header.lineStart, next.header.lineEnd)],
    };
  } else {
    // A further WHEN: the other values of the same CASE, and what happens to a value none of them lists.
    const others = rest.filter((a) => a.kind === 'when').flatMap((a) => a.condition.split(/\s+OR\s+|,\s*/i).map(unquote)).filter(Boolean);
    const fallback = rest.find((a) => a.kind === 'when-others');
    const fallbackEffects = fallback ? effectsOf(armStatements(facts, { branch: place.branch, arm: fallback, armIndex: place.branch.arms.indexOf(fallback) }), facts, ctx) : [];
    otherwiseEffects = fallbackEffects;
    const shown = others.slice(0, 4);
    otherwise = {
      text: `Other values have their own branch${others.length === 1 ? '' : 'es'} (${shown.join(', ')}${others.length > shown.length ? ` and ${others.length - shown.length} more` : ''}); ${fallback ? (fallbackEffects.length ? `for any value not listed the program ${joinWords(fallbackEffects)}` : 'any value not listed goes on without a step of its own') : 'a value none of them lists is not handled here'}.`,
      anchors: [range(next.header.lineStart, place.branch.lineEnd)],
    };
  }
  return { holds, otherwise, holdsEffects, otherwiseEffects };
}

/** The places a rule decides at: the distinct conditions that test it (a constant read twice decides at two). */
function placesOf(rc: RuleContext): number {
  return Math.max(1, new Set(rc.tests.map((p) => p.lineStart)).size);
}

/**
 * A name for a rule on a constant — the title the plain wording gives it reads
 * "Only critical score 80 is processed" for a constant a condition compares
 * against (owner report 21.10.2026: "Only maximum raw 1000000000 is
 * processed"). Null for every other rule: its condition already names it.
 */
function headlineOf(rc: RuleContext, technical: boolean, ctx: PlainContext, holdsStops: boolean): string | null {
  // From 3.9.1 a rule is not named after a value no one can explain while another of its constants has a name.
  const testOf = (d: RuleParameter) => rc.tests.find((p) => p.viaConstant?.toLowerCase() === d.subject?.toLowerCase());
  const explained = ctx.reads391
    ? rc.rule.parameters.find((d) => operatorOf(d) === 'VALUE' && testOf(d) && !/^(?:the )?unexplained/i.test(subjectWords(testOf(d), ctx))) : undefined;
  const decl = explained ?? rc.rule.parameters[0];
  if (!decl || operatorOf(decl) !== 'VALUE') return null;
  const value = valuesOf(decl)[0] ?? '';
  const status = ctx.words ? systemStatusOf(decl) : undefined;
  const plainName = ucFirst(subjectWords(decl, ctx));
  // "Tolerance 1300: 10" — a name that ends in a number is kept apart from the value.
  const name = ctx.words && /\d$/.test(plainName) ? `${plainName}:` : plainName;
  const fixedValue = `${valueWords(value, rc.reads392)}${status ? ` (${status})` : ''}`;
  // What a use of the value does: keeps other data out, chooses the data, or stands in what the program writes.
  const used = rc.uses.some((u) => u.kind === 'filter') ? 'only' : rc.uses.some((u) => u.kind === 'selects') ? 'chooses the data' : 'set by the program';
  if (ctx.words && isObjectName(value)) {
    const what = /^unexplained/i.test(name) ? 'Fixed technical name' : name;
    if (rc.declarationOnly) return `${what} — declared, not used`;
    if (rc.uses.length > 0 && !technical) return used === 'only' ? `Only one fixed ${lcFirst(what)}` : `${what} — ${used}`;
  }
  if (rc.declarationOnly) return `${name} ${fixedValue} — declared, not used`;
  if (rc.uses.length > 0 && !technical) {
    return used === 'only' ? `Only ${lcFirst(name)} ${fixedValue}` : `${name} ${fixedValue} — ${used}`;
  }
  // 3.9.0: the test this constant stands in, not the first of the condition: "Days above 25,000" named the value of
  // one comparison and the subject of another. Without such a test the constant keeps its own name.
  const own = ctx.words ? rc.tests.find((p) => p.viaConstant?.toLowerCase() === decl.subject?.toLowerCase())
    ?? rc.tests.find((p) => valuesOf(p).includes(value)) : undefined;
  const t = ctx.words ? (own && comparesPlainly(own) ? testAt(rc, own, ctx) : null) : firstTestOf(rc, ctx);
  const subject = t ? ucFirst(t.subject) : name;
  if (technical) return `${subject}: ${valueWords(value, rc.reads392)} (technical setting)`;
  if (t && OPERATOR_WORDS[t.op] && t.op !== '=' && t.op !== '<>' && isNumeric(value)) {
    // 3.9.0: with the unit the constant's name states (`gc_tol_eur`): "Difference above EUR 100.00".
    const limit = ctx.words && decl.subject && !/\b(?:days?|percentage|percent|hours?|weeks?|months?|years?)\b/i.test(subject)
      ? limitWords(decl.subject, numberWords(value, rc.reads392), ctx.words).value : numberWords(value, rc.reads392);
    return `${subject} ${OPERATOR_WORDS[t.op]} ${limit}`;
  }
  // A test that stops every case but one value names the one value it lets through.
  if (t && t.op === '<>') return holdsStops ? `Only ${t.subject} ${valueWords(value, rc.reads392)}` : `${subject} other than ${valueWords(value, rc.reads392)}`;
  return `${subject} ${fixedValue}`;
}

function whereOf(rc: RuleContext, facts: ExplainFacts, ctx: PlainContext): { where: ExplainedSentence; parents: ExplainedSentence[] } {
  const { rule } = rc;
  if (rc.uses.length > 0) {
    const steps = [...new Set(rc.uses.map((u) => u.routine).filter((r): r is string => !!r))];
    const inSteps = steps.length ? ` — in the step${steps.length === 1 ? '' : 's'} ${joinWords(steps.slice(0, 3).map((r) => `“${stepWords(r, ctx)}”`))}${steps.length > 3 ? ` and ${steps.length - 3} more` : ''}` : '';
    return { where: { text: `Where the program uses it: ${usesLines(rc.uses)}${inSteps}.`, anchors: usesAnchors(rc.uses) }, parents: [] };
  }
  const routines = [...new Set(rule.sources.map((s) => s.routine).filter((r): r is string => !!r))];
  const places = placesOf(rc);
  const parents: ExplainedSentence[] = rc.statementIndex >= 0
    ? enclosingBranches(facts.statements, facts.structure, rc.statementIndex).map((b) => ({
      text: `${parentWords(b, ctx)} (line ${b.line})`,
      anchors: [range(b.line)],
    }))
    : [];
  const step = routines.length
    ? `In the step “${stepWords(routines[0], ctx)}”${routines.length > 1 ? ` and ${routines.length - 1} more` : ''}`
    : 'At the top of the program';
  const count = places > 1 ? `, at ${places} places` : '';
  const within = parents.length ? `, and only when ${parents.map((p) => p.text).join(' and ')}` : '';
  return {
    where: { text: `${step}${count}${within}.`, anchors: [rc.anchor, ...parents.flatMap((p) => p.anchors)] },
    parents,
  };
}

function impactOf(rc: RuleContext, technical: boolean, sides: ReturnType<typeof sidesOf>): RuleExplanation['impact'] {
  const reasons: string[] = [];
  if (technical) return { score: 0, level: 'low', reasons: ['a technical setting'] };
  if (rc.declarationOnly) return { score: 0, level: 'low', reasons: ['nothing reads it'] };
  if (rc.uses.length > 0) {
    const because: string[] = [];
    let points = 1;
    if (rc.uses.some((u) => u.kind === 'filter')) {
      points += 3;
      because.push('decides which data is read');
    } else if (rc.uses.some((u) => u.kind === 'selects')) {
      points += 3;
      because.push('decides which data the program works on');
    }
    if (rc.uses.some((u) => u.kind === 'sets')) {
      points += 1;
      because.push('sets what is written');
    }
    if (rc.uses.every((u) => u.kind === 'assigns')) because.push('fixes a value in the code');
    const places = new Set(rc.uses.map((u) => u.lineStart)).size;
    if (places > 1) {
      points += 1;
      because.push(`stands at ${places} places`);
    }
    if (rc.rule.classes.includes('organisationseinheit')) {
      points += 1;
      because.push('ties the program to one unit');
    }
    return { score: points, level: points >= 5 ? 'high' : points >= 3 ? 'medium' : 'low', reasons: because };
  }
  if (rc.unreached) return { score: 0, level: 'low', reasons: ['no entry point reaches it'] };
  let score = 1;
  const ending = endingOf([...(sides?.holdsEffects ?? []), ...(sides?.otherwiseEffects ?? [])]);
  if (ending === 'stop' || (rc.control && ending === null)) {
    score += 3;
    reasons.push('stops the process');
  } else if (ending === 'skip') {
    // A skipped entry leaves the rest of the run going: weightier than a branch, never a stop.
    score += 2;
    reasons.push('skips entries');
  }
  if (rc.records) {
    score += 2;
    reasons.push('decides which records are processed');
  }
  const steps = rc.rule.processElements.filter((e) => e.relation === 'branch').length;
  if (steps > 0) {
    score += Math.min(steps, 3);
    reasons.push(steps === 1 ? 'decides a step' : `decides ${steps} steps`);
  }
  const places = placesOf(rc);
  if (places > 1) {
    score += 1;
    reasons.push(`stands at ${places} places`);
  }
  if (rc.stems.some((s) => MONEY.test(s))) {
    score += 2;
    reasons.push('decides by an amount');
  } else if (rc.rule.classes.includes('toleranz') || rc.rule.classes.includes('datumsgrenze')) {
    score += 1;
    reasons.push('a number somebody chose');
  }
  if (rc.rule.classes.includes('organisationseinheit')) {
    score += 1;
    reasons.push('ties the program to one unit');
  }
  return { score, level: score >= 5 ? 'high' : score >= 3 ? 'medium' : 'low', reasons };
}

function proposalOf(rc: RuleContext, technical: boolean, hasInclude: boolean): RuleExplanation['proposal'] {
  const { rule, subject } = rc;
  const anchors = [rc.anchor];
  const say = (kind: RuleProposalKind, text: string, at: SourceRange[] = anchors) => ({ kind, reason: { text, anchors: at } });
  if (technical) return say('keep', 'A technical setting, not a business decision: keep it as it is, or leave it to IT.');
  if (rc.uses.length > 0) {
    const value = valueWords(valuesOf(rule.parameters[0])[0] ?? '', rc.reads392);
    const what = constantWhat(rc.uses);
    return say('configure', `${ucFirst(subject)} ${value} is fixed in the code and ${what}. Kept in configuration, another value needs no program change.`, usesAnchors(rc.uses));
  }
  if (rc.declarationOnly) {
    return say(
      'drop',
      `No condition in this program reads ${subject}, so it decides nothing as written.${hasInclude ? ' An include that is not part of this upload might still read it — check that first.' : ''} If nothing does, it can go.`,
    );
  }
  if (rc.unreached) return say('drop', 'No entry point of the program reaches the step it stands in, so it never runs as written. Unless that step is called from elsewhere, it can go.');
  const standard = ruleStandardHint(rc.stems);
  if (standard) return say('standard', standard.text);
  const tests = rc.tests;
  const values = tests.flatMap(valuesOf);
  const op = tests[0] ? operatorOf(tests[0]) : '=';
  if (tests.some((p) => (operatorOf(p) === 'CP' || operatorOf(p) === '=') && valuesOf(p).some((v) => /^(?:TEST|DUMMY|DEMO|XXX)/i.test(v)))) {
    return say('drop', `The values look like test data (${values.filter((v) => /^(?:TEST|DUMMY|DEMO|XXX)/i.test(v)).join(', ')}). If no such documents are created in production, the rule can go.`);
  }
  if (rc.valueFree) return say('keep', `${rc.reads391 ? 'The condition names no fixed value' : 'It fixes no value'}: data of the case itself decides. Nothing here belongs in configuration — keep it, unless the business now decides this differently.`);
  const numeric = tests.find((p) => isNumeric(valuesOf(p)[0] ?? '') && ['>', '>=', '<', '<='].includes(operatorOf(p)));
  if (numeric) {
    const v = numberWords(valuesOf(numeric)[0], rc.reads392);
    if (numeric.caveat && rc.stems.some((s) => MONEY.test(s))) {
      return say('change-value', `The code does not say in which currency ${v} is meant. State the limit with its currency — then keep it in configuration, so the business can adjust it.`, [range(numeric.lineStart, numeric.lineEnd)]);
    }
    return say('configure', `The limit ${v} can only change with a new version of the program. Kept in configuration, the business can adjust it itself.`, [range(numeric.lineStart, numeric.lineEnd)]);
  }
  if (rule.classes.includes('organisationseinheit')) {
    return say('configure', `${ucFirst(subject)} ${values.join(', ')} is fixed in the code. Kept in configuration, a further unit needs no program change.`);
  }
  const distinct = [...new Set(values)];
  if (distinct.length >= 3 && (op === '=' || op === '<>' || op === 'IN')) {
    return say('configure', `A list of ${distinct.length} values kept in the code. Kept in configuration, it can grow without a program change.`);
  }
  if (rule.classes.includes('datumsgrenze')) {
    return say('configure', 'A time limit written into the code. Kept in configuration, the business can adjust it itself.');
  }
  return say('keep', `It decides a business case by ${subject} as the code has it. Keep it, unless the business now decides this differently.`);
}

/* ---------------------------------------------------------------- baskets */

const TEST_DATA = /^(?:TEST|DUMMY|DEMO|XXX)/i;

/** A value the program writes into a field itself: `'X'`, `abap_true`, `space`. */
const WRITTEN_VALUE = /^(['`])([\s\S]*)\1$|^(abap_true|abap_false|space)$/i;

/**
 * The values the program assigns to each field from a literal, by field stem,
 * with the first line — `<fs_order>-action = 'SET_DELIVERY_BLOCK'` makes
 * `action` a marker the program sets and reads itself. Conditions are not assignments.
 */
/**
 * The field a marker is written to and read from, as a key. A variable by its
 * whole name; a component by its name and the declared type of what it is a
 * component of — `cs_customer-risk_class` written in a routine that changes
 * the customer and `gs_customer-risk_class` read later are one field of one
 * row type (`ty_customer`). Where that type is not declared, the owner's
 * own name. A variable and a component that only end alike (`lv_status`,
 * `ls_document-status`), or one component of two row types
 * (`ls_billing-status`, `ls_order-status`), are not one field.
 */
function markerKey(name: string | null | undefined, types: ReadonlyMap<string, string>): string {
  if (!name) return '';
  const clean = name.toLowerCase().replace(/\s+/g, '');
  const at = clean.search(/->|=>|-|~/);
  if (at < 0) return `v:${clean}`;
  const owner = clean.slice(0, at);
  const component = clean.split(/->|=>|-|~/).filter(Boolean).pop() ?? '';
  return `c:${types.get(owner) ?? owner}:${component}`;
}

/** The declared type of every name a statement declares with `TYPE`: data, field symbols, routine parameters. */
function declaredTypes(statements: readonly AbapStatement[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const s of statements) {
    if (!/^(?:DATA|STATICS|CLASS-DATA|FIELD-SYMBOLS|FORM|METHODS|CLASS-METHODS)$/i.test(s.keyword)) continue;
    for (const m of s.text.matchAll(/(<?[\w/]+>?)\s+TYPE\s+(?!(?:STANDARD|SORTED|HASHED|RANGE|TABLE|LINE)\b)(?:REF\s+TO\s+)?([\w/]+)/gi)) {
      const name = m[1].toLowerCase();
      if (!out.has(name)) out.set(name, m[2].toLowerCase());
    }
  }
  return out;
}

function writtenValues(statements: readonly AbapStatement[], demoRoutines: ReadonlySet<string>, types: ReadonlyMap<string, string>): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  let routine: string | null = null;
  for (const s of statements) {
    const keyword = s.keyword.toUpperCase();
    if (keyword === 'FORM' || keyword === 'METHOD') routine = (/^(?:FORM|METHOD)\s+([\w/~]+)/i.exec(s.text)?.[1] ?? '').toUpperCase();
    if (keyword === 'ENDFORM' || keyword === 'ENDMETHOD') routine = null;
    // The program's own demo data is not a marker it sets: a demo routine fills fields with test values.
    if (routine && demoRoutines.has(routine)) continue;
    if (/^(?:IF|ELSEIF|WHEN|CHECK|WHILE|CASE|DATA|CONSTANTS|TYPES|PARAMETERS|PARAMETER|SELECT-OPTIONS|STATICS|CLASS-DATA|FIELD-SYMBOLS)$/i.test(s.keyword)) continue;
    const m = /^([\w<>~-]+)\s*=\s*(\S+)$/.exec(s.text.trim().replace(/\.$/, ''));
    if (!m) continue;
    const v = WRITTEN_VALUE.exec(m[2]);
    if (!v) continue;
    const stem = markerKey(m[1], types);
    if (!stem) continue;
    const value = (v[2] ?? v[3] ?? '').toUpperCase();
    const held = out.get(stem) ?? new Map<string, number>();
    if (!held.has(value)) held.set(value, s.lineStart);
    out.set(stem, held);
  }
  return out;
}

/**
 * From 3.1.0: the fields a value can reach from outside the program — what a `SELECT` or `FETCH` fills whole
 * (`INTO x`, `INTO (a, b)`) and what an `IMPORT` lists, as `markerKey` prefixes: `v:<name>` for a variable,
 * `c:<type>:` for every component of a row. Not `INTO CORRESPONDING FIELDS` (a column the program adds to the row
 * is not read), not `INTO TABLE`, and not a `LOOP`/`READ TABLE` over a table the program builds itself.
 */
interface SourcedFields {
  /** Keys of the program's global fields, and of every row type. */
  global: Set<string>;
  /** Keys of a routine's own local fields, by routine: another routine's local of the same name is another field. */
  local: Map<string, Set<string>>;
  routines: Array<{ key: string; start: number; end: number }>;
}

/**
 * The formal parameters of each method a class or interface declares (`METHODS m IMPORTING a TYPE … CHANGING
 * VALUE(b) TYPE … RETURNING VALUE(r) TYPE …`), by `class|method` in lower case.
 */
function methodParameters(statements: readonly AbapStatement[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  let owner: string | null = null;
  for (const s of statements) {
    const keyword = s.keyword.toUpperCase();
    if (keyword === 'CLASS' || keyword === 'INTERFACE') {
      const name = /^(?:CLASS|INTERFACE)\s+([\w/]+)/i.exec(s.text.trim())?.[1]?.toLowerCase() ?? null;
      const declares = (keyword === 'INTERFACE' || /\bDEFINITION\b/i.test(s.text)) && !/\b(?:DEFERRED|LOAD)\b/i.test(s.text);
      owner = declares ? name : null;
    }
    if (keyword === 'ENDCLASS' || keyword === 'ENDINTERFACE') owner = null;
    if (!owner || (keyword !== 'METHODS' && keyword !== 'CLASS-METHODS')) continue;
    const m = /^(?:CLASS-)?METHODS\s+([\w/]+)\b([\s\S]*)$/i.exec(s.text.trim());
    if (!m) continue;
    const names = new Set<string>();
    for (const p of m[2].matchAll(/(?:VALUE|REFERENCE)\(\s*([\w/]+)\s*\)|([\w/]+)\s+(?:TYPE|LIKE)\b/gi)) names.add((p[1] ?? p[2]).toLowerCase());
    out.set(`${owner}|${m[1].toLowerCase()}`, names);
  }
  return out;
}

/**
 * The routines (FORM, METHOD) of the source with the names each declares for itself: DATA, STATICS, FIELD-SYMBOLS,
 * inline declarations, FORM parameters, and a METHOD's formal parameters from its class's or interface's declaration.
 */
function routineLocals(statements: readonly AbapStatement[]): Array<{ key: string; start: number; end: number; names: Set<string> }> {
  const out: Array<{ key: string; start: number; end: number; names: Set<string> }> = [];
  let open: { key: string; start: number; end: number; names: Set<string> } | null = null;
  const parameters = methodParameters(statements);
  let implementing: string | null = null;
  for (const s of statements) {
    const keyword = s.keyword.toUpperCase();
    if (keyword === 'CLASS') implementing = /^CLASS\s+([\w/]+)\s+IMPLEMENTATION\b/i.exec(s.text)?.[1]?.toLowerCase() ?? null;
    if (keyword === 'ENDCLASS') implementing = null;
    if (keyword === 'FORM' || keyword === 'METHOD') {
      const name = (/^(?:FORM|METHOD)\s+([\w/~]+)/i.exec(s.text)?.[1] ?? '').toLowerCase();
      open = { key: `${name}@${s.lineStart}`, start: s.lineStart, end: Infinity, names: new Set() };
      out.push(open);
      // `METHOD intf~m` is declared in the interface, `METHOD m` in the class being implemented.
      const [declaredIn, method] = name.includes('~') ? name.split('~') : [implementing, name];
      if (keyword === 'METHOD' && declaredIn) for (const p of parameters.get(`${declaredIn}|${method}`) ?? []) open.names.add(p);
    }
    if (!open) continue;
    if (keyword === 'ENDFORM' || keyword === 'ENDMETHOD') {
      open.end = s.lineEnd;
      open = null;
      continue;
    }
    if (/^(?:DATA|STATICS|FIELD-SYMBOLS|FORM)$/.test(keyword)) {
      for (const m of s.text.matchAll(/(<?[\w/]+>?)\s+(?:TYPE|LIKE)\b/gi)) open.names.add(m[1].toLowerCase());
    }
    for (const m of s.text.matchAll(/\b(?:DATA|FIELD-SYMBOL)\(\s*(<?[\w/]+>?)\s*\)/gi)) open.names.add(m[1].toLowerCase());
  }
  return out;
}

function sourcedKeys(statements: readonly AbapStatement[], types: ReadonlyMap<string, string>): SourcedFields {
  const routines = routineLocals(statements);
  const fields: SourcedFields = { global: new Set(), local: new Map(), routines: routines.map(({ key, start, end }) => ({ key, start, end })) };
  let routine: (typeof routines)[number] | null = null;
  const add = (raw: string) => {
    const name = raw.toLowerCase().replace(/^@/, '').replace(/^data\(|\)$/g, '').trim();
    if (!/^<?[\w/]+>?$/.test(name)) return;
    // A routine's own field is sourced in that routine only; a row type stays one field wherever it is declared.
    const own = routine && routine.names.has(name) ? routine.key : null;
    const into = own ? (fields.local.get(own) ?? fields.local.set(own, new Set()).get(own)!) : fields.global;
    into.add(`v:${name}`);
    (own && !types.has(name) ? into : fields.global).add(`c:${types.get(name) ?? name}:`);
  };
  for (const s of statements) {
    routine = routines.find((r) => s.lineStart >= r.start && s.lineStart <= r.end) ?? null;
    if (!/^(?:SELECT|FETCH|IMPORT)$/i.test(s.keyword)) continue;
    const text = s.text.replace(/\.\s*$/, '');
    for (const m of text.matchAll(/\bINTO\s*\(([^)]*)\)/gi)) for (const name of m[1].split(',')) add(name);
    for (const m of text.matchAll(/\bINTO\s+(?!CORRESPONDING\b|TABLE\b)(@?(?:DATA\()?<?[\w/]+>?)/gi)) add(m[1]);
    // `IMPORT p1 = dobj1 p2 TO dobj2 dobj3 FROM …`: only the local targets — `p1`, `p2` are the names the values were
    // stored under, not fields of this program; in the short form `dobj3` is both.
    const imported = /^IMPORT\s+([\s\S]*?)\s+FROM\b/i.exec(text)?.[1];
    if (imported) {
      const tokens = imported.replace(/=/g, ' = ').split(/\s+/).filter(Boolean);
      for (let i = 0; i < tokens.length; ) {
        if (tokens[i + 1] === '=' || /^TO$/i.test(tokens[i + 1] ?? '')) {
          if (tokens[i + 2]) add(tokens[i + 2]);
          i += 3;
        } else {
          add(tokens[i]);
          i += 1;
        }
      }
    }
  }
  return fields;
}

/**
 * Is this `markerKey`, tested on `line`, a field a value can reach from outside the program's own assignments
 * (`sourcedKeys`)? A routine's local field counts only where the read that fills it is in the same routine.
 */
function isSourced(key: string, line: number, sourced: SourcedFields): boolean {
  const routine = sourced.routines.find((r) => line >= r.start && line <= r.end);
  const sets = [sourced.global, ...(routine && sourced.local.has(routine.key) ? [sourced.local.get(routine.key)!] : [])];
  return sets.some((set) => set.has(key) || (key.startsWith('c:') && set.has(key.slice(0, key.lastIndexOf(':') + 1))));
}

interface BasketFacts {
  /** The program has demo cases of its own — a demo flag or a test data switch (`readDemoSwitches`). */
  hasDemo: boolean;
  written: Map<string, Map<string, number>>;
  /** From 3.1.0: the fields a read fills (`sourcedKeys`); null for an earlier engine. */
  sourced: SourcedFields | null;
  /** `declaredTypes` of the source: what makes two components one field. */
  types: ReadonlyMap<string, string>;
  ctx: PlainContext;
  hasInclude: boolean;
}

/** A selection parameter that is a checkbox or a flag — an option chosen when the program is started. */
function isRunOption(subject: string | null | undefined, ctx: PlainContext): boolean {
  const name = (subject ?? '').toLowerCase().replace(/[<>]/g, '');
  const selection = ctx.selections.get(name);
  return !!selection && !selection.selectOption && (selection.checkbox || ctx.flags.has(name));
}

/** A selection-screen parameter or select-option. */
function isSelectionField(subject: string | null | undefined, ctx: PlainContext): boolean {
  return ctx.selections.has((subject ?? '').toLowerCase().replace(/[<>]/g, ''));
}

function basketOf(rc: RuleContext & { holdsStop: boolean; emptyEnds: boolean }, technical: ExplainedSentence | null, topic: RuleTopic, bf: BasketFacts): RuleExplanation['basket'] {
  const anchors = [rc.anchor];
  const say = (kind: RuleBasket, text: string, at: SourceRange[] = anchors): RuleExplanation['basket'] => ({ kind, reason: { text, anchors: at } });
  if (technical) return say('technical', technical.text, technical.anchors);
  if (rc.uses.length > 0) {
    const value = valueWords(valuesOf(rc.rule.parameters[0])[0] ?? '', rc.reads392);
    const what = constantWhat(rc.uses);
    return say('business', `${ucFirst(rc.subject)} ${value} ${what} (${usesLines(rc.uses)}) — a value the business sets, so the business is asked.`, usesAnchors(rc.uses));
  }
  if (rc.declarationOnly) {
    const decl = rc.rule.parameters[0];
    return say(
      'undetermined',
      `No condition in this program reads ${rc.subject}, so what it is for is not determined from the code${bf.hasInclude ? ' — an include that is not part of this upload might read it' : ''}.`,
      decl ? [range(decl.lineStart, decl.lineEnd)] : anchors,
    );
  }
  if (rc.unreached) return say('undetermined', 'No entry point of the program reaches the step it stands in, so whether it still matters is not determined from the code.');
  const tests = rc.tests;
  const values = tests.flatMap(valuesOf);
  const testValues = values.filter((v) => TEST_DATA.test(v));
  // Test data only when every value it picks out is: `IN ('TEST-1', 'LIVE')` still picks out a live one.
  // And only in a program that has demo cases of its own (a demo flag or a test data switch): a prefix alone
  // proves nothing — `DEMO-ORDER` can be a live order type (owner decision 22.10.2026).
  if (bf.hasDemo && testValues.length > 0 && tests.every((p) => valuesOf(p).length === 0 || valuesOf(p).every((v) => TEST_DATA.test(v)))) {
    return say('technical', `It picks out test documents (${[...new Set(testValues)].join(', ')}) — test data, not a business decision.`);
  }
  // "No limit" written as a number on anything but money: a technical cap, whatever the field is called.
  // From engine 3.0.20, like the cap in `technicalOf`: a run of an older engine keeps its reading.
  if (rc.reads3020 && values.some(isSentinel) && !rc.stems.some((s) => MONEY.test(s)) && (!rc.reads310 || rc.rule.parameters.every(capOnly(isSentinel)))) {
    const v = values.find(isSentinel) ?? '';
    return say('technical', `${numberWords(v, rc.reads392)} is “no limit” written as a number — a technical cap, not a business limit.`);
  }
  // A check of what was entered on the selection screen, ending the run with a message: a plausibility check of the input.
  if (tests.length > 0 && tests.every((p) => isSelectionField(p.subject, bf.ctx)) && rc.holdsStop) {
    return say('technical', `It checks ${theSubject(rc.subject)} entered when the program is started and stops with a message if it is out of range — a plausibility check of the input, not a business rule.`);
  }
  if (tests.length > 0 && tests.every((p) => isRunOption(p.subject, bf.ctx))) {
    return say('technical', `It follows an option chosen when the program is started (${humaniseField(tests[0].subject ?? '', bf.ctx) || 'a run option'}), not a business value.`);
  }
  // A marker the program writes and reads back itself: every tested value is one it assigns. Only
  // for a status, an action, a class it works out — never for an organisational unit, a document
  // type, a partner, a material, an amount or a date: a program that copies a plant into a field
  // has not made the plant its own marker.
  const markerTopic = topic === 'status' || topic === 'credit' || topic === 'other';
  const marker = markerTopic && tests.length > 0 && tests.every((p) => {
    // From 3.1.0: a field a read also fills may hold the value from there — the program's assignment does not make it
    // a marker of its own.
    if (bf.sourced && isSourced(markerKey(p.subject, bf.types), p.lineStart, bf.sourced)) return false;
    const held = bf.written.get(markerKey(p.subject, bf.types));
    const vs = valuesOf(p).map((v) => v.toUpperCase());
    // Set by the program before it is tested: a value assigned only after the check was read, not set.
    return !!held && vs.length > 0 && vs.every((v) => held.has(v) && (held.get(v) ?? Infinity) < p.lineStart);
  });
  if (marker) {
    const p = tests[0];
    const v = valuesOf(p)[0] ?? '';
    const line = bf.written.get(markerKey(p.subject, bf.types))?.get(v.toUpperCase()) ?? p.lineStart;
    return say(
      'technical',
      `The program sets ${theSubject(rc.subject)} to ${valueWords(v, rc.reads392)} itself (line ${line}) and reads it back here — a marker of its own, not a value the business sets.`,
      [rc.anchor, range(line)],
    );
  }
  // From 3.9.0: only a missing entry that ends the case is a plausibility check; a comparison of two fields, a mark on
  // a record or a date decides about the case.
  if (tests.length > 0 && values.length === 0 && (!rc.valueFree || rc.emptyEnds)) {
    return say('technical', 'It checks that a value is there before the program goes on — a plausibility check, not a business rule.');
  }
  if (rc.valueFree && topic !== 'other') {
    return say('business', `${ucFirst(rc.subject)}: data of the case decides here, without a fixed value (${RULE_TOPIC_LABELS[topic].toLowerCase()}), so the business is asked.`);
  }
  if (topic === 'other') {
    return say('undetermined', `The code does not show which business subject ${theSubject(rc.subject)} belongs to, so whether the business sets it is not determined.`);
  }
  return say('business', `${ucFirst(rc.subject)}: a value the business sets (${RULE_TOPIC_LABELS[topic].toLowerCase()}), so the business is asked.`);
}

/* -------------------------------------------------------------- questions */

interface QuestionInput {
  rc: RuleContext;
  t: FirstTest | null;
  holds: string[];
  otherwise: string[];
  explanation: RuleExplanation;
}

const LIMIT_OPS = new Set(['>', '>=', '<', '<=']);
const isLimit = (t: FirstTest | null): boolean => !!t && !t.mixed && LIMIT_OPS.has(t.op) && t.values.length === 1 && isNumeric(t.values[0]);

/** "starts with Z9", "ends with -X", "contains DUMMY". */
function patternVerb(value: string): string {
  const v = value.replace(/^\*|\*$/g, '');
  if (value.startsWith('*') && value.endsWith('*')) return `contains ${v}`;
  if (value.endsWith('*')) return `starts with ${v}`;
  if (value.startsWith('*')) return `ends with ${v}`;
  return `matches ${value}`;
}

/** What the program does with a case where the rule holds, said for a business reader; null when nothing it does is worth saying. */
function outcomeWords(q: QuestionInput): string {
  // What a business reader cannot use is left out: a further test, a read, a list line, a figure worked out.
  const shown = q.holds
    .filter((e) => !/^leaves the decision|^reads data from the database|^prints a line|^works out/.test(e))
    // A flag set to 'X' is a mark on the case, not a value: "marks the case as “hold”", never "sets the hold to X".
    .map((e) => e.replace(/^sets the (.+) to X$/, 'marks the case as “$1”'))
    .slice(0, 2);
  const holdsEnd = endingOf(q.holds);
  const otherwiseEnd = endingOf(q.otherwise);
  // "goes on to “A” and “B”", not "goes on to “A” and goes on to “B”".
  if (shown.length === 2 && shown.every((e) => e.startsWith('goes on to '))) return `the program goes on to ${shown[0].slice(11)} and ${shown[1].slice(11)}`;
  if (shown.length) return `the program ${joinWords(shown)}`;
  if (holdsEnd === 'stop') return 'the program stops here';
  if (holdsEnd === 'skip') return 'the program skips the entry';
  if (otherwiseEnd === 'stop') return 'the program goes on; otherwise it stops here';
  if (otherwiseEnd === 'skip') return 'the program takes the entry further; otherwise it skips it';
  return 'the program handles the case in its own way';
}

/** "is above 500,000", "is ZOR, ZEXP or RE", "is not EUR", "starts with Z9". */
function conditionWords(t: FirstTest, reads391 = false, reads392 = false): string {
  const either = (list: readonly string[]) => joinWords(list.map((x) => valueWords(x, reads392))).replace(/ and ([^,]+)$/, ' or $1');
  if (isLimit(t)) return `is ${OPERATOR_WORDS[t.op]} ${numberWords(t.values[0], reads392)}`;
  if (t.op === '<>') return `is not ${either(t.values)}`;
  if (reads391 && t.op === 'CP') return t.values.map(patternPredicate).join(' or ');
  if (reads391 && t.op === 'NP') return t.values.map(patternPredicateNot).join(' and ');
  if (t.op === 'CP') return t.values.map(patternVerb).join(' or ');
  if (t.op === 'NP') return `does not ${t.values.map((v) => patternVerb(v).replace(/^(\w+?)s /, '$1 ')).join(' or ')}`;
  return `is ${either(t.values)}`;
}

const CURRENCY_STEM = /^(?:waers|waerk|currency|curr|hwaer|rwcur)$/;

/**
 * A limit on an amount in one currency — `waers = 'EUR' AND wrbtr > c_approval`
 * — as one test: "the document amount is above 250.00 EUR". Null for any
 * other condition, also one with a third part.
 */
function amountInCurrency(rc: RuleContext, ctx: PlainContext): { limit: RuleParameter; currency: string; subject: string } | null {
  if (rc.tests.length !== 2) return null;
  const limit = rc.tests.find((p) => LIMIT_OPS.has(operatorOf(p)) && valuesOf(p).length === 1 && isNumeric(valuesOf(p)[0]));
  const currency = rc.tests.find((p) => p !== limit && operatorOf(p) === '=' && CURRENCY_STEM.test(fieldStem(p.subject)) && valuesOf(p).length === 1);
  if (!limit || !currency || !/\sAND\s/i.test(conditionFor(rc.rule, limit))) return null;
  if (conditionFor(rc.rule, limit).split(/\s+(?:AND|OR)\s+/i).length !== 2) return null;
  return { limit, currency: valuesOf(currency)[0], subject: subjectWords(limit, ctx) };
}

/** How many comparisons one question names before it counts the rest. */
const COMPARISONS_SHOWN = 4;

function questionOf(group: QuestionInput[], ctx: PlainContext): RuleQuestion | null {
  const first = group[0];
  const ids = group.map((g) => g.explanation.id);
  const anchors = group.map((g) => g.rc.anchor);
  const weight = Math.max(...group.map((g) => g.explanation.impact.score));
  const base = { id: `Q-${ids[0]}`, ruleIds: ids, topic: first.explanation.topic, weight };
  const subject = first.t?.subject ?? first.rc.subject;
  const tests = group.map((g) => g.t);
  const conditionOf = (q: QuestionInput) => phraseOf(q.t ? conditionFor(q.rc.rule, q.t.p) : q.rc.rule.label, ctx, q.rc.anchor.lineStart);
  // From 3.9.0: the comparisons of one topic that name no value are one question.
  if (group.length > 1 && group.every((g) => g.rc.valueFree)) {
    const said = [...new Set(group.map(conditionOf))];
    const more = said.length - COMPARISONS_SHOWN;
    const list = more > 0 ? `${said.slice(0, COMPARISONS_SHOWN).join('; ')}; and ${more} more` : said.join('; ');
    return { ...base, shape: 'values', statement: { text: `The program treats a case differently by comparing its own data, without a fixed value: ${list}.`, anchors }, ask: 'Is that still right?' };
  }
  if (group.length === 1 && first.rc.records) {
    return { ...base, shape: 'values', statement: { text: `The program ${first.rc.records} only ${recordsOf(first.rc)} where ${recordsWords(first.rc, ctx)}.`, anchors }, ask: 'Is that still right?' };
  }
  // From 3.1.0: limits on one amount grouped across currencies keep each limit's currency.
  const monies = group.map((g) => amountInCurrency(g.rc, ctx));
  const money0 = monies.find((m) => m !== null);
  if (ctx.reads310 && group.length > 1 && money0 && group.every((g, k) => monies[k] !== null || isLimit(g.t))) {
    const limits = [...new Set(group.map((g, k) => {
      const m = monies[k];
      return m ? `${OPERATOR_WORDS[operatorOf(m.limit)]} ${numberWords(valuesOf(m.limit)[0], ctx.reads392)} ${m.currency}` : `${OPERATOR_WORDS[g.t!.op]} ${numberWords(g.t!.values[0], ctx.reads392)}`;
    }))];
    return {
      ...base,
      topic: 'amounts',
      shape: 'limits',
      statement: { text: `The program works with ${limits.length === 1 ? 'one limit' : `${limits.length} limits`} on ${theSubject(money0.subject)}: ${joinWords(limits)}.`, anchors },
      ask: 'Are these limits still right?',
    };
  }
  if (group.length > 1 && tests.every(isLimit)) {
    const limits = [...new Set(tests.map((t) => `${OPERATOR_WORDS[t!.op]} ${numberWords(t!.values[0], ctx.reads392)}`))];
    return {
      ...base,
      shape: 'limits',
      statement: { text: `The program works with ${limits.length === 1 ? 'one limit' : `${limits.length} limits`} on ${theSubject(subject)}: ${joinWords(limits)}.`, anchors },
      ask: 'Are these limits still right?',
    };
  }
  if (group.length > 1 && tests.every((t) => t && !t.mixed && (t.op === '=' || t.op === 'IN') && t.values.length > 0)) {
    const values = [...new Set(tests.flatMap((t) => t!.values))];
    return {
      ...base,
      shape: 'values',
      statement: { text: `The program handles ${theSubject(subject)} ${joinWords(values.map((x) => valueWords(x, ctx.reads392)))} each in its own way.`, anchors },
      ask: 'Are these still the right values?',
    };
  }
  // From 3.9.1 several rules on one subject that do not read as one list are asked about one by one.
  if (ctx.reads391 && group.length > 1) return null;
  // One rule — or several on one subject that do not read as one list: the weightiest speaks for them.
  const more = group.length > 1 ? ` The same subject is tested at ${group.length - 1} more ${group.length === 2 ? 'place' : 'places'}.` : '';
  // A constant that filters or sets (3.0.21): what it does, and whether that is still the business's choice.
  if (first.rc.uses.length > 0) {
    const filter = first.rc.uses.some((u) => u.kind === 'filter');
    const value = valueWords(valuesOf(first.rc.rule.parameters[0])[0] ?? '', ctx.reads392);
    return {
      ...base,
      shape: 'values',
      statement: constantDoes(first.rc, ctx),
      ask: filter ? `Only ${first.rc.subject} ${value} — is that still right?` : 'Is that still right?',
    };
  }
  const money = amountInCurrency(first.rc, ctx);
  if (money) {
    const v = valuesOf(money.limit)[0];
    return {
      ...base,
      topic: 'amounts',
      shape: 'limit',
      statement: { text: `When ${theSubject(money.subject)} is ${OPERATOR_WORDS[operatorOf(money.limit)]} ${numberWords(v, ctx.reads392)} ${money.currency}, ${outcomeWords(first)}.${more}`, anchors },
      ask: 'Is the limit still right?',
    };
  }
  const t = first.t;
  const caveat = t && isLimit(t) && t.p.caveat ? ' The code does not say in which currency or unit.' : '';
  const when = t && !t.mixed
    ? `When ${theSubject(subject)} ${conditionWords(t, ctx.reads391, ctx.reads392)}`
    : `When ${phraseOf(t ? conditionFor(first.rc.rule, t.p) : first.rc.rule.label, ctx, first.rc.anchor.lineStart)}`;
  return {
    ...base,
    shape: isLimit(t) ? 'limit' : 'values',
    statement: { text: `${when}, ${outcomeWords(first)}.${caveat}${more}`, anchors },
    ask: isLimit(t) ? 'Is the limit still right?' : 'Is that still right?',
  };
}

/** The business rules as questions: one per subject (topic and the field first tested), weightiest first. */
function questionsOf(inputs: readonly QuestionInput[], ctx: PlainContext): RuleQuestion[] {
  const numberOf = (id: string) => Number(id.replace(/\D/g, '')) || 0;
  const groups = new Map<string, QuestionInput[]>();
  for (const q of inputs) {
    // An amount in one currency is asked about the amount: the currency only says what it is counted in.
    const money = amountInCurrency(q.rc, ctx);
    const stem = fieldStem(money ? money.limit.subject : q.t?.p.subject ?? q.rc.first?.subject);
    const key = q.rc.valueFree ? `${q.explanation.topic}|no fixed value|` : `${money ? 'amounts' : q.explanation.topic}|${stem || q.explanation.id}`;
    groups.set(key, [...(groups.get(key) ?? []), q]);
  }
  return [...groups.values()]
    .flatMap((g) => {
      const sorted = [...g].sort((a, b) => b.explanation.impact.score - a.explanation.impact.score || numberOf(a.explanation.id) - numberOf(b.explanation.id));
      const together = questionOf(sorted, ctx);
      return together ? [together] : sorted.flatMap((one) => questionOf([one], ctx) ?? []);
    })
    .sort((a, b) => b.weight - a.weight || RULE_TOPICS.indexOf(a.topic) - RULE_TOPICS.indexOf(b.topic) || numberOf(a.ruleIds[0]) - numberOf(b.ruleIds[0]));
}

/** The `sy-subrc` tests of a rule that begins with a read (3.9.5, `readWithItsAnswer`); empty for every other rule. */
const answerOf = (rule: BusinessRule): RuleParameter[] =>
  (rule.parameters.some((p) => p.origin === 'where')
    ? rule.parameters.filter((p) => /^(?:if|check)$/.test(p.origin) && /^sy-subrc$/i.test(p.subject ?? ''))
    : []);

/**
 * The explanation of every rule of a set. `facts` are the statements, the
 * nesting and the branches the rule set was derived from (`buildProcessFacts`).
 */
export function explainBusinessRules(
  source: string,
  set: BusinessRuleSet,
  facts: ExplainFacts,
  /** The engine the explanation is read for (`ENGINE_READS_3020_FROM`). */
  engineVersion: string | null = APP_VERSION,
  /** 3.1.0 (H5b): the project's customer texts — the first source of words, each title and question that says one marked. */
  customerTexts?: CustomerTexts | null,
): RuleSetExplanation {
  const reads3020 = engineReads3020Apply(engineVersion);
  const reads3021 = engineReads3021Apply(engineVersion);
  const run = runFactsOf(source, engineVersion);
  const texts = engineReads310Apply(engineVersion) && customerTexts ? customerTexts : null;
  const ctx: PlainContext = { ...plainContext(source, { engineVersion, ...(texts ? { customerTexts: texts } : {}) }), reads393: engineReads393Apply(engineVersion) };
  const hasInclude = facts.statements.some((s) => s.keyword.toUpperCase() === 'INCLUDE' && !/^INCLUDE\s+(?:TYPE|STRUCTURE)\b/i.test(s.text));
  // The values the code tests one field against, across rules — for "handled by another rule".
  const siblings = new Map<string, string[]>();
  for (const rule of set.rules) {
    for (const p of testsOf(rule)) {
      const stem = fieldStem(p.subject);
      if (!stem) continue;
      const list = siblings.get(stem) ?? [];
      for (const v of valuesOf(p)) if (!list.includes(v)) list.push(v);
      siblings.set(stem, list);
    }
  }
  const demoIds = new Set((set.demoCases?.rules ?? []).map((d) => d.id));
  const demoRoutines = new Set((set.demoCases ? readDemoSwitches(source, engineVersion)?.routines ?? [] : []).map((r) => r.toUpperCase()));
  const types = declaredTypes(facts.statements);
  const hasDemo = hasDemoCases(source, engineVersion);
  const basketFacts: BasketFacts = {
    written: writtenValues(facts.statements, demoRoutines, types),
    sourced: engineReads310Apply(engineVersion) ? sourcedKeys(facts.statements, types) : null,
    types,
    ctx,
    hasInclude,
    hasDemo,
  };
  const asked: QuestionInput[] = [];
  const words = ctx.words;
  const explain = (derived: BusinessRule, ask = true): RuleExplanation => {
    const rule = words ? { ...derived, parameters: derived.parameters.map((p) => straightened(statesCurrency(p, words) ? { ...p, caveat: undefined } : p)) } : derived;
    const rc = contextOf(rule, facts, ctx, reads3020, reads3021, run, engineReads391Apply(engineVersion));
    const technical = technicalOf(rc, demoIds.has(rule.id));
    const sides = sidesOf(rc, facts, ctx);
    const { where, parents } = whereOf(rc, facts, ctx);
    const businessTopic = topicFromStems(rc.stems, rule);
    // The side on which every tested field is empty ends the case: a missing entry, not a decision.
    const asks = (op: string) => rc.tests.length > 0 && rc.tests.every((p) => p.operator.toUpperCase() === op);
    const emptyEnds = (asks('IS INITIAL') && endingOf(sides?.holdsEffects ?? []) !== null) || (asks('IS NOT INITIAL') && endingOf(sides?.otherwiseEffects ?? []) !== null);
    const basket = basketOf({ ...rc, emptyEnds, holdsStop: (sides?.holdsEffects ?? []).some((x) => STOPS.test(x)) }, technical, businessTopic, basketFacts);
    // The topic stays what it was — the reading order, and the sentences' places in it, do not move;
    // `basketTopics` groups by basket for the register and the flow.
    const topic: RuleTopic = technical ? 'technical' : businessTopic;
    const explanation: RuleExplanation = {
      id: rule.id,
      headline: headlineOf(rc, technical !== null, ctx, (sides?.holdsEffects ?? []).some((x) => STOPS.test(x))),
      topic,
      technical,
      impact: impactOf(rc, technical !== null, sides),
      protects: protectsOf(rc, sides?.holdsEffects ?? [], sides?.otherwiseEffects ?? [], ctx),
      example: exampleOf(rc, siblings, ctx),
      sides: sides ? { holds: sides.holds, otherwise: sides.otherwise } : null,
      where,
      parents,
      proposal: proposalOf(rc, technical !== null, hasInclude),
      basket,
    };
    if (ask && basket.kind === 'business') {
      asked.push({ rc, t: firstTestOf(rc, ctx), holds: sides?.holdsEffects ?? [], otherwise: sides?.otherwiseEffects ?? [], explanation });
    }
    return explanation;
  };
  const explained = set.rules.map((rule) => {
    const answer = engineReads395Apply(engineVersion) ? answerOf(rule) : [];
    if (!answer.length) return explain(rule);
    // 3.9.5: a read and the question whether it found something are one rule: which record counts, then what follows.
    const read = explain({ ...rule, parameters: rule.parameters.filter((p) => !answer.includes(p)) });
    const found = explain({ ...rule, parameters: answer }, false);
    const [more, less] = found.impact.score > read.impact.score ? [found, read] : [read, found];
    return {
      ...read,
      protects: { text: `${read.protects.text} ${found.protects.text}`, anchors: [...read.protects.anchors, ...found.protects.anchors] },
      impact: { ...more.impact, reasons: [...new Set([...more.impact.reasons, ...less.impact.reasons])] },
      sides: found.sides ?? read.sides,
    };
  });
  // From engine 3.9.0 a date constant reads as a date, not as the number 20,201,231 (`date-values.ts`).
  const scalarTypes = engineReads390Apply(engineVersion) ? declaredScalarTypes(facts.statements) : null;
  const datesOf = new Map(scalarTypes ? set.rules.map((r) => [r.id, dateValuesOf(r, scalarTypes)] as const) : []);
  const rules = explained.map((r) => datesInWords(r, datesOf.get(r.id) ?? []));

  const byId = new Map(rules.map((r) => [r.id, r]));
  const numberOf = (id: string) => Number(id.replace(/\D/g, '')) || 0;
  const topics = RULE_TOPICS
    .map((topic) => {
      const ids = rules
        .filter((r) => r.topic === topic)
        .sort((a, b) => b.impact.score - a.impact.score || numberOf(a.id) - numberOf(b.id))
        .map((r) => r.id);
      const impact = ids.reduce((max, id) => Math.max(max, byId.get(id)?.impact.score ?? 0), 0);
      return { topic, label: RULE_TOPIC_LABELS[topic], lead: RULE_TOPIC_LEADS[topic], ruleIds: ids, impact };
    })
    .filter((t) => t.ruleIds.length > 0);
  // Business topics by their weightiest rule; technical settings always last.
  const ordered = [
    ...topics.filter((t) => t.topic !== 'technical').sort((a, b) => b.impact - a.impact || RULE_TOPICS.indexOf(a.topic) - RULE_TOPICS.indexOf(b.topic)),
    ...topics.filter((t) => t.topic === 'technical'),
  ];
  const order = ordered.flatMap((t) => t.ruleIds);
  const baskets: Record<RuleBasket, string[]> = { business: [], technical: [], undetermined: [] };
  for (const id of order) baskets[byId.get(id)!.basket.kind].push(id);
  const questions = questionsOf(asked, ctx).map((q) => datesInWords(q, q.ruleIds.flatMap((id) => datesOf.get(id) ?? [])));
  if (!texts) return { rules, order, topics: ordered, baskets, questions };
  // 3.1.0 (H5b): a title or a question that says a customer text carries its provenance.
  const markedRules = rules.map((r) => {
    const customerText = customerTextProvenance([r.headline ?? '', r.protects.text].join(' | '), texts);
    return customerText ? { ...r, customerText } : r;
  });
  const markedQuestions = questions.map((q) => {
    const customerText = customerTextProvenance(q.statement.text, texts);
    return customerText ? { ...q, customerText } : q;
  });
  return { rules: markedRules, order, topics: ordered, baskets, questions: markedQuestions };
}

/**
 * The topics grouped by basket (owner decision 21.10.2026) — what the rule
 * register and its flow show: the business rules by their topics, in reading
 * order; then every technical rule under *Technical rules — stay as coded*;
 * then every undetermined rule under *Not determined*. Each rule once, in the
 * reading order within its group.
 */
export function basketTopics(explanation: Pick<RuleSetExplanation, 'rules' | 'topics' | 'order'>): RuleSetExplanation['topics'] {
  const byId = new Map(explanation.rules.map((r) => [r.id, r]));
  const basketOfId = (id: string) => byId.get(id)?.basket.kind ?? 'business';
  const business = explanation.topics
    .filter((t) => t.topic !== 'technical')
    .map((t) => ({ ...t, ruleIds: t.ruleIds.filter((id) => basketOfId(id) === 'business') }))
    .filter((t) => t.ruleIds.length > 0);
  const apart = (topic: 'technical' | 'undetermined') => {
    const ids = explanation.order.filter((id) => basketOfId(id) === topic);
    const impact = ids.reduce((max, id) => Math.max(max, byId.get(id)?.impact.score ?? 0), 0);
    return ids.length ? [{ topic, label: RULE_TOPIC_LABELS[topic], lead: RULE_TOPIC_LEADS[topic], ruleIds: ids, impact }] : [];
  };
  return [...business, ...apart('technical'), ...apart('undetermined')];
}

/** Every sentence of an explanation, for a reader (or a check) that walks them all. */
export function explanationSentences(e: RuleExplanation): ExplainedSentence[] {
  return [
    e.protects,
    ...(e.example ? [e.example] : []),
    ...(e.sides ? [e.sides.holds, e.sides.otherwise] : []),
    e.where,
    e.proposal.reason,
    ...(e.technical ? [e.technical] : []),
    e.basket.reason,
  ];
}
