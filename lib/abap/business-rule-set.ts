import { afterKeyword, parsedSourceOf, type AbapStatement, type SourceRange } from './statement-reader';
import { containerAt, type BlockKind, type Container } from './block-structure';
import type { Branch } from './control-flow';
import { buildProcessFactsFor, sourceOfFacts, type ProcessFacts } from './process-facts';
import { readDecisionTable } from './decision-table';
import { isDemoSubject, readDemoSwitches, type DemoSwitches } from './demo-switches';
import { APP_VERSION } from '../version';
import { engineReads390Apply } from './engine-reads-390-gate';
import { engineReads391Apply } from './engine-reads-391-gate';
import { engineReads392Apply } from './engine-reads-392-gate';
import { engineReads393Apply } from './engine-reads-393-gate';
import { engineReads395Apply } from './engine-reads-395-gate';
import { onlyPassedOn, runFactsOf, type RunFacts } from './constant-uses';
import { sourceForEngine } from './input-hygiene';
import { readReachability, type Unreached } from './reachability';
import { readHeaderRules, type HeaderRuleCandidate } from './header-rules';
import { meaningKey, type TableRow, type ValueFlow } from './deciding-conditions';
import {
  buildProcessSkeletonFrom,
  type ProcessSkeleton,
  type SkeletonNode,
  type SkeletonNodeKind,
} from './process-skeleton';
import {
  CURRENCY_CAVEAT,
  readBusinessRulesFrom,
  statementsByKind,
  type DeclaredConstant,
  type RuleCandidate,
  type RuleClass,
  type RuleOrigin,
  type StatedCurrency,
  type SubjectKind,
} from './business-rules';

/**
 * Business rules `BR-nnn` — roadmap 3.4.
 *
 * Step 2.8 found 140 numbers in the eight example programs that somebody decided
 * and nobody wrote down: `lv_dev_pct > 5`, `cs_customer-land1 <> 'DE' AND … 'AT'
 * AND … 'CH'`, `c_critical_score VALUE 80`. Each is a *candidate* — one literal,
 * one place. A person deciding what to keep does not decide literals, though; they
 * decide rules. This file turns the candidates into rules: numbered, written out
 * in sentences, each sentence pointing at the lines it is made of, typed as a rule
 * or a control, placed in its program and routine, and tied to the elements of
 * the process skeleton (2.3) where it takes effect.
 *
 * **One rule, several places.** Candidates that are one rule become one rule with
 * several anchors, never several rules with one anchor each. Four things join
 * them, and nothing else does:
 *
 *   1. **one condition** — `gv_emergency = abap_true AND gv_amount <= '50000.00'`
 *      is one test, however many literals it holds;
 *   2. **one value list** — the `valueSetId` of 2.8: three countries on one field,
 *      the `WHEN` values of one `CASE`, an `IF`/`ELSEIF` chain grading one field;
 *   3. **one constant** — its declaration and every condition that reads it;
 *   4. **the same test written again** — identical condition text (case outside
 *      literals ignored), and in routines the skeleton reads as copies of one
 *      another (`notDrawn.clones`) also when only a variable's number differs:
 *      `lv_ernam_001 = 'DDIC'` … `lv_ernam_014 = 'DDIC'` is one rule copied, not
 *      fourteen rules. A value that differs is never normalised away — two
 *      copies with different thresholds are two rules.
 *
 * From engine 3.9.0 the arms of one `COND` or `SWITCH` are joined as well, and a
 * constant no condition names is folded into the rule its value reaches through
 * a field (`withReachedConstants`); it gives no rule of its own then.
 *
 * Two thresholds on one field stay two rules (`GE c_critical_score` and `GE
 * c_medium_score`): each is a number somebody may want to change on its own.
 *
 * From engine 3.9.1 that holds for the branches as well: joins 2 and 3 bring
 * conditions together only when they test the same fixed values. `waers = 'EUR'
 * AND diff > gc_tol_eur` and `ELSEIF waers = 'USD' AND diff > gc_tol_usd` are two
 * limits, so two rules with a decision each. A constant several rules read is
 * declared in each of them. Two things stay one rule: the filters (`WHERE`) that
 * read one constant, and the arms of one `COND` or `SWITCH`, which fill one field.
 *
 * From engine 3.9.3 the arms stay one rule only where they are one table: every arm asks one test of the same field. An
 * expression whose arms ask different fields, or join several tests, is a rule per arm. Two expressions that ask the same
 * (`waers = 'EUR'`) no longer become one rule unless they are written alike, and a constant an arm gives belongs to that arm.
 *
 * **Rule or control, read off the code.** A test is a *control* when the code
 * ends the flow on it: the branch where it holds leaves the routine (`RETURN`,
 * `EXIT` outside a loop), stops (`STOP`, `LEAVE PROGRAM`), raises, or sends an
 * error message (`MESSAGE` of type E, A or X); or the `ELSE` of a plain `IF …
 * ELSE` does that; or it is a `CHECK` outside a loop. Everything else — a branch
 * that sets a value, calls a step, picks a path, and lets the flow go on — is a
 * *rule*. The statement that ends the flow is anchored, so the type is a claim
 * with a line, not a label. Names play no part: a routine called `reject` that
 * only sets a flag makes nothing a control.
 *
 * **Nothing is written without an anchor.** Every sentence carries at least one
 * range and the verbatim lines of it (`quote`). A sentence that would have none
 * is not written — the builder drops it rather than emit it — and no sentence
 * says anything the lines do not: no currency (2.8's caveat is rendered, never
 * resolved), no business meaning, no name that is not a token of the source. The
 * sentences are English (`DESIGN.md` §3, ADR-009); code stands in them verbatim,
 * as `code` parts, so no Markdown is needed to mark it.
 *
 * **Derived, not stored.** Nothing here writes anywhere. The same source gives
 * the same rules with the same numbers, so a view or step 3.5 derives them from
 * the source of the signed run (its `sourceSha256`) whenever it needs them. The
 * numbers are stable per source, not across revisions of it: a rule inserted
 * above another renumbers it. Across engine versions they are stable where the
 * rule is: 3.9.0 finds more rules and numbers them after those of 3.8.0, and a
 * number whose rule was folded into another stays unused, because answers are
 * recorded against `BR-nnn`. 3.9.1 does the same with the numbers of 3.9.0.
 *
 * **One name collision, on purpose not resolved here.** 2.1 numbers *branches*
 * `BR-001…` (`control-flow.ts`), and 2.8 and the skeleton carry that number as
 * `branchId`. `DESIGN.md` §3 and the mockups reserve `BR-nnn` for business rules.
 * The rules below link to skeleton nodes by node id (`nd-…`) and never expose a
 * branch number, so the two cannot be mixed up through this API; renaming the
 * branch ids is a change to 2.1 and its specs, not to this step.
 */

/* ------------------------------------------------------------------ types */

export type BusinessRuleType = 'rule' | 'control';

/**
 * Why a rule has the type it has.
 *
 *   - `ends-flow`: the branch in which the test holds ends the flow.
 *   - `else-ends-flow`: in a plain `IF … ELSE`, the `ELSE` ends the flow.
 *   - `check-leaves`: a `CHECK` outside a loop leaves its processing block.
 *   - `flow-continues`: nothing in the branch ends the flow.
 *   - `skips-iteration`: a `CHECK` inside a loop skips one pass and goes on.
 *   - `loop-condition`: a `WHILE` bounds a loop and goes on after it.
 *   - `sets-value`: an arm of a `COND` or `SWITCH`, which gives a value (3.9.0).
 *   - `assert-ends`: an `ASSERT` ends the program with a runtime error where it does not hold (3.9.3).
 *   - `selects-records`: a `WHERE` that says which records are processed (3.9.0).
 *   - `declaration-only`: a constant no condition reads.
 */
export type TypeBasisKind =
  | 'ends-flow'
  | 'else-ends-flow'
  | 'check-leaves'
  | 'flow-continues'
  | 'skips-iteration'
  | 'loop-condition'
  | 'selects-records'
  | 'sets-value'
  | 'assert-ends'
  | 'declaration-only';

export interface RuleAnchor extends SourceRange {
  /** The lines of the range, each trimmed, joined with `\n`. Verbatim otherwise. */
  quote: string;
}

export type SentencePart =
  | { kind: 'text'; value: string }
  /** A token out of the source, verbatim (routine names upper-cased, as 2.1 does). */
  | { kind: 'code'; value: string };

export type SentenceKey =
  | 'declaration'
  | 'condition-if'
  | 'condition-elseif'
  | 'condition-case'
  | 'condition-check'
  | 'condition-check-loop'
  | 'condition-while'
  /** 3.9.0: a `WHERE` that says which records are processed. */
  | 'condition-where'
  /** 3.9.1: where the range table of such a `WHERE` gets its fixed values. */
  | 'range-filled'
  /** 3.9.0: an arm of a `COND` or `SWITCH` and the value it gives. */
  | 'condition-expression'
  /** 3.9.3: what a `COND` or `SWITCH` gives where none of its arms holds. */
  | 'expression-otherwise'
  /** 3.9.3: an `ASSERT`. */
  | 'condition-assert'
  /** 3.9.3: the row a table expression picks. */
  | 'condition-row'
  | 'repeated'
  | 'repeated-copies'
  | 'branch-body'
  | 'case-body'
  /** Roadmap 3.0.7 (e): a constant that is the value of a decision-table row. */
  | 'decision-value'
  /** 3.9.0: a fixed value that reaches the condition through a field. */
  | 'value-set'
  | 'loop-body'
  | 'ends-flow'
  | 'else-ends-flow'
  | 'currency-not-stated'
  /** 3.9.3: the currency an amount is meant in, and what in the code says so. */
  | 'currency-stated'
  | 'unit-not-stated'
  | 'caveat'
  | 'subject-not-named';

export interface RuleSentence {
  /** Which template wrote it — for a later translation, not for display. */
  key: SentenceKey;
  /** The sentence as plain text: the parts joined. */
  text: string;
  parts: SentencePart[];
  /** Never empty. */
  anchors: RuleAnchor[];
}

export interface RuleSource {
  /** `REPORT`/`PROGRAM`/`FUNCTION-POOL`/`CLASS-POOL` name, else the class or interface a class/interface source defines, upper-cased; null when the source names none. */
  program: string | null;
  /**
   * Always null. This source is read as one text: an `INCLUDE` names another
   * source whose text is not here (the skeleton notes it as `include-not-read`),
   * so nothing found here stands in an include.
   */
  include: null;
  /** Upper-cased FORM, method, module or event block; null at program level. */
  routine: string | null;
  routineKind: Container['kind'] | null;
  /** The local class around a method, upper-cased. */
  className: string | null;
}

/** One value of the rule — a 2.8 candidate, without its branch bookkeeping. */
export interface RuleParameter extends SourceRange {
  /** `RC-nnn` of 2.8. */
  candidateId: string;
  origin: RuleOrigin;
  conditionText: string;
  valueOffset: number;
  subject: string | null;
  subjectKind: SubjectKind;
  operator: string;
  literal: string;
  values: string[];
  ruleClass: RuleClass;
  /** The constant the value reached the condition through. */
  viaConstant?: string;
  /** 2.8's caveat, verbatim. */
  caveat?: string;
  /** 3.9.3: the currency the code states for an amount; then there is no caveat. */
  currency?: StatedCurrency;
  /** 3.9.0: what an arm of a `COND` or `SWITCH` gives, and to which field; a null value is the truth value of an `xsdbool`. */
  gives?: { target: string; value: string | null };
  /** 3.9.3: the arm of a `COND`, `SWITCH` or `xsdbool` with the arms before it and what is given where none holds. */
  arm?: { value: string | null; earlier: string[]; otherwise: string | null; last: boolean };
  /** 3.9.3: the table a table expression picks a row of, and what happens without such a row. */
  row?: TableRow;
  /** 3.9.3: the checkpoint group an `ASSERT` is switched on by. */
  checkpoint?: string;
}

export type ProcessRelation =
  /** The gateway (or loop) whose condition states the rule. */
  | 'condition'
  /** A node inside the branch (or loop body) the rule decides about. */
  | 'branch'
  /**
   * Roadmap 3.0.7 (e): the gateway of a decision table whose rows set a field
   * to this constant — the constant is the outcome there, not a test.
   */
  | 'value';

export interface RuleProcessElement extends SourceRange {
  nodeId: string;
  kind: SkeletonNodeKind;
  label: string;
  region: string;
  relation: ProcessRelation;
}

export type NoProcessElementReason =
  /** A constant no condition reads. */
  | 'declaration-only'
  /** The routine is not reached from any entry point (`notDrawn.unreached`). */
  | 'unreached'
  /** The routine has no effect of its own and is folded into its callers. */
  | 'technical-helper'
  /** The place lies in nothing the skeleton draws — a method, for instance. */
  | 'not-in-skeleton';

/**
 * One business rule. It has no line range of its own on purpose: a rule copied
 * into fourteen routines stands at fourteen places, and a range from the first
 * to the last would claim the nine hundred lines between them.
 */
export interface BusinessRule {
  /** `BR-001`, in order of the first place the rule stands. Stable per source. */
  id: string;
  /** The first condition as written, or `name VALUE literal`. Code, not a business name. */
  label: string;
  /** `lib/rule-property.ts`: the value stands in the ABAP source. */
  property: 'hard-coded';
  type: BusinessRuleType;
  /** The places that decide the type, grouped by why. Anchored like sentences. */
  typeBasis: Array<{ basis: TypeBasisKind; anchors: RuleAnchor[] }>;
  sentences: RuleSentence[];
  /** The sentences joined — the rule text. */
  text: string;
  /** 2.8's classes of the parameters, distinct, in order. */
  classes: RuleClass[];
  parameters: RuleParameter[];
  sources: RuleSource[];
  processElements: RuleProcessElement[];
  /** Set exactly when `processElements` is empty. */
  withoutProcessElement?: { reason: NoProcessElementReason; detail: string };
}

/**
 * Roadmap 3.0.7 (e) — a classification the source writes as an `IF`/`ELSEIF`
 * chain or a `CASE` whose arms only set one field (`decision-table.ts`): one
 * table, one row per arm, condition on the left, value on the right, all of it
 * verbatim. It is not a rule of its own — its conditions are already rules
 * where they hold a number somebody decided (`ruleIds`), and a rule number is
 * what a reader's confirmation is stored against.
 */
export interface DecisionTable {
  /** `DT-001`, in source order. Stable per source. */
  id: string;
  /** The field every arm sets, as the source writes it: `gt_list-light`. */
  field: string;
  /** The `CASE` selector; `null` for an `IF` chain. */
  selector: string | null;
  /** The whole construct, `IF` to `ENDIF`. */
  anchor: RuleAnchor;
  source: RuleSource;
  rows: Array<{
    /** The condition as written; `null` for `ELSE`/`WHEN OTHERS` — "otherwise". */
    condition: string | null;
    /** The value as written: `c_rot`, `'X'`. */
    value: string;
    /** Set when the value is a constant this source declares — its rule counts it as used. */
    constant?: string;
    /** The assignment. */
    anchor: RuleAnchor;
  }>;
  /** The gateway the skeleton draws for it (`detail.decisionTable`), when it draws one. */
  nodeId: string | null;
  /** The rules whose conditions or constants stand in the table, in id order. */
  ruleIds: string[];
}

/**
 * Roadmap 3.0.13 (SD review CR-A3): a register entry that is a demo-case
 * switch — an arm of the `CASE` on the demo case, a check on the demo
 * parameters, or a constant naming demo data. Not a business rule; listed
 * apart with its number, its condition and its first lines.
 */
export interface DemoCaseEntry {
  id: string;
  label: string;
  routine: string | null;
  anchor: RuleAnchor;
}

export interface BusinessRuleSet {
  program: string | null;
  rules: BusinessRule[];
  /**
   * Roadmap 3.0.13. The demo switches of a program that runs on its own demo
   * data (`demo-switches.ts`): kept out of `rules`, counted here. Present only
   * when the source has some, so every other reading stays byte for byte what
   * it was.
   */
  demoCases?: { flag: string; selectors: string[]; rules: DemoCaseEntry[] };
  /**
   * Roadmap 3.0.13 (CR-A2). Rules and bounds the header comment states
   * (`header-rules.ts`) — what the author says, not what the engine read.
   * Present only when the header states some.
   */
  headerRules?: HeaderRuleCandidate[];
  /**
   * Roadmap 3.0.7 (e). Present only when the source holds one, so the reading
   * of a source without any stays byte for byte what it was.
   */
  decisionTables?: DecisionTable[];
  counts: {
    candidates: number;
    rules: number;
    byType: Record<BusinessRuleType, number>;
    withProcessElement: number;
    withoutProcessElement: Record<NoProcessElementReason, number>;
    sentences: number;
  };
}

/* --------------------------------------------------------------- entry points */

/** Derive the business rules of one ABAP source. No model, no network. */
export function deriveBusinessRules(source: string, engineVersion: string | null = APP_VERSION): BusinessRuleSet {
  const facts = buildProcessFactsFor(source, engineVersion);
  return deriveBusinessRulesFrom(source, facts, buildProcessSkeletonFrom(facts, { engineVersion }), engineVersion);
}

/**
 * The same derivation, for a caller that already holds the facts and the
 * skeleton. Both must come from `source` — the statement indexes of the
 * skeleton's anchors are only meaningful against the facts they were built from.
 */
export function deriveBusinessRulesFrom(
  source: string,
  facts: ProcessFacts,
  skeleton: ProcessSkeleton,
  /** The engine the demo switches are read for (`readDemoSwitches`, 3.0.20 shapes 4 and 5). */
  engineVersion: string | null = APP_VERSION,
): BusinessRuleSet {
  const demo = readDemoSwitches(source, engineVersion);
  let before = engineReads391Apply(engineVersion) ? new RuleSetBuilder(source, facts, skeleton, demo, '3.9.0').numbers() : null;
  if (engineReads392Apply(engineVersion)) before = new RuleSetBuilder(source, facts, skeleton, demo, '3.9.1', before).numbers();
  if (engineReads393Apply(engineVersion)) before = new RuleSetBuilder(source, facts, skeleton, demo, '3.9.2', before).numbers();
  if (engineReads395Apply(engineVersion)) before = new RuleSetBuilder(source, facts, skeleton, demo, '3.9.4', before).numbers();
  return new RuleSetBuilder(source, facts, skeleton, demo, engineVersion, before).build();
}

/**
 * Is this rule a demo switch? Every value it holds is tested on the demo flag
 * or a demo-case selector — or it is a constant nothing tests whose value
 * names demo data (`'DEMO-SD-20261012-R01'`).
 */
function isDemoRule(rule: BusinessRule, demo: DemoSwitches): boolean {
  if (!rule.parameters.length) return false;
  if (rule.parameters.every((p) => isDemoSubject(demo, p.subject))) return true;
  const declarationOnly = rule.typeBasis.length > 0 && rule.typeBasis.every((t) => t.basis === 'declaration-only');
  return declarationOnly && rule.parameters.every((p) => p.origin === 'constant' && /DEMO/i.test(p.literal));
}

function demoCaseOf(rule: BusinessRule): DemoCaseEntry {
  const anchor = rule.sentences[0]?.anchors[0] ?? { lineStart: 0, lineEnd: 0, quote: '' };
  return { id: rule.id, label: rule.label, routine: rule.sources[0]?.routine ?? null, anchor: { ...anchor } };
}

/** Every rule that names this skeleton node — the reverse of `processElements`. */
export function rulesForElement(set: BusinessRuleSet, nodeId: string): BusinessRule[] {
  return set.rules.filter((rule) => rule.processElements.some((e) => e.nodeId === nodeId));
}

/* ------------------------------------------------------------------ helpers */

const LOOP_KINDS = new Set<BlockKind>(['loop', 'do', 'while', 'select', 'provide']);

const PROGRAM_KEYWORDS = new Set(['REPORT', 'PROGRAM', 'FUNCTION-POOL', 'CLASS-POOL', 'INTERFACE-POOL']);

/** What a statement does with the records its `WHERE` selects; everything not listed reads them. */
const RECORDS_VERB: Readonly<Record<string, string>> = {
  LOOP: 'the loop goes through', DELETE: 'the code deletes', UPDATE: 'the code changes', MODIFY: 'the code changes',
};

const UNIT_CAVEAT = 'the unit of the quantity';

type EndKind = 'return' | 'exit' | 'stop' | 'leave-program' | 'raise' | 'error-message';

const text = (value: string): SentencePart => ({ kind: 'text', value });
const code = (value: string): SentencePart => ({ kind: 'code', value });

/** `A`, `A and B`, `A, B and C` — each item a code part. */
function codeList(items: string[]): SentencePart[] {
  const out: SentencePart[] = [];
  items.forEach((item, i) => {
    if (i > 0) out.push(text(i === items.length - 1 ? ' and ' : ', '));
    out.push(code(item));
  });
  return out;
}

/**
 * The comparison key of a condition: case ignored outside literals, and — only
 * inside a group of copied routines — the digits a copy renumbers in a name.
 * Digits standing on their own (`100000`) and everything inside a literal are
 * left as they are: a copy with another threshold is another rule.
 */
function conditionKey(conditionText: string, renumbered: boolean): string {
  return conditionText
    .split(/('(?:[^']|'')*'|`(?:[^`]|``)*`|\|[^|]*\|)/)
    .map((segment, i) => {
      if (i % 2 === 1) return segment;
      const upper = segment.toUpperCase();
      return renumbered ? upper.replace(/([A-Z_])\d+/g, '$1#') : upper;
    })
    .join('');
}

/**
 * The key a `CHECK`/`WHILE` candidate is looked up by: its keyword, the line it
 * stands on and its condition as written. Unambiguous — neither of the two
 * keywords nor a line number can hold a `|`, so the two separators are always
 * the first two.
 */
/**
 * Roadmap 3.0.7 (MM case review) — the `WHEN` arms of a `CASE`
 * with more than two arms stand apart: **one rule per arm.** Joined as one
 * value list, `CASE r_ucomm` with `'&IC1'`, `'DONE'` and `'DATE'` became one
 * rule whose three function codes "run" the step of the first arm — three
 * different actions read as one. Two arms stay one rule (a `CASE` that only
 * tells one value from another, the old join 2); a `WHEN 'A' OR 'B'` arm is
 * one arm, so its values stay together. `WHEN OTHERS` holds no value and
 * yields no rule of its own, but counts as an arm.
 */
function armsStandApart(occurrence: Occurrence): boolean {
  return occurrence.origin === 'when' && occurrence.branch?.kind === 'case' && occurrence.branch.arms.length > 2;
}

function guardKey(keyword: string, lineStart: number, condition: string): string {
  return `${keyword}|${lineStart}|${condition}`;
}

/**
 * Every `CHECK` and `WHILE` of the source under that key, in one pass.
 *
 * This used to be a `statements.find(…)` per candidate — one walk over every
 * statement of the source for every `CHECK` the program writes, so the work
 * grew with the square of the source. Counted on a 172 kB program with 400 such
 * routines: 2 273 811 reads of the statement list, 471 per statement, the
 * number doubling every time the source did; 15 839 now, 3.3 per statement,
 * flat. The first statement written under a key wins, so the map answers with
 * the statement `find` returned: the first one in source order.
 */
function guardStatements(statements: AbapStatement[]): Map<string, AbapStatement> {
  const out = new Map<string, AbapStatement>();
  for (const i of statementsByKind(statements).guards) {
    const statement = statements[i];
    const key = guardKey(statement.keyword, statement.lineStart, afterKeyword(statement));
    if (!out.has(key)) out.set(key, statement);
  }
  return out;
}

function endKindOf(statement: AbapStatement, inLoop: boolean): EndKind | null {
  const t = statement.text;
  switch (statement.keyword) {
    case 'RETURN': return 'return';
    case 'EXIT': return inLoop ? null : 'exit';
    case 'STOP': return 'stop';
    case 'RAISE': return 'raise';
    case 'LEAVE': return /^LEAVE\s+PROGRAM\b/i.test(t) ? 'leave-program' : null;
    case 'MESSAGE':
      return /^MESSAGE\s+[eax]\d/i.test(t) || /^MESSAGE\b[\s\S]*\bTYPE\s+'[eax]'/i.test(t)
        ? 'error-message'
        : null;
    default: return null;
  }
}

/* ------------------------------------------------------------------ builder */

/** One place a rule stands: one condition, one `WHEN`, one declaration. */
interface Occurrence extends SourceRange {
  origin: RuleOrigin;
  conditionText: string;
  container: string | null;
  /** Candidate indexes in the 2.8 report. */
  members: number[];
  branch?: Branch;
  armIndex?: number;
  statement?: AbapStatement;
  /** Set for condition occurrences: the text-identity key (join rule 4). */
  sameTestKey?: string;
  /** From engine 3.9.1: the same test in other words (`a = b`, `b EQ a`) has the same key; it stands in for `sameTestKey` once the rules are numbered. */
  meaningKey?: string;
}

/** A rule before it is written: its number, its places, and the constants whose value reaches it through a field. */
interface NumberedGroup { number: number; group: Occurrence[]; reached: Occurrence[] }

/** The numbers an earlier engine gave: the last one, and the number at each place (`placeOf`). */
interface EarlierNumbers { last: number; at: ReadonlyMap<string, number> }

const placeOf = (o: Occurrence, candidate: RuleCandidate): string =>
  [o.origin, o.lineStart, o.origin === 'when' || o.origin === 'constant' ? candidate.subject : '', o.conditionText.replace(/\s+/g, '')].join('|').toUpperCase();

interface TypeReading {
  basis: TypeBasisKind;
  control: boolean;
  anchor: SourceRange;
  endKind?: EndKind;
}

/**
 * The lookups this builder does once per candidate, each built once instead.
 *
 * Every one of them used to be a `find` or a `filter` over a list that grows
 * with the source — the branches of 2.1, the nodes of the skeleton, the
 * containers of the block structure — so the work grew with the square of the
 * source, against a 1 MB cap on the field that carries the code. Measured on
 * generated ABAP, `deriveBusinessRules` with its facts and skeleton: 1.1 MB
 * 5450 ms → 1358 ms, 2.2 MB 18 911 ms → 4396 ms; under a profiler the builder's
 * own share of a 1.1 MB reading fell from 4891 ms to 667 ms. The maps answer
 * the same questions with the same answers: where a list was searched, the
 * first entry written under a key wins, which is the entry `find` returned.
 */
interface RuleSetIndex {
  branchById: Map<string, Branch>;
  /** The gateway of a branch, by `detail.branchId`. */
  gatewayOfBranch: Map<string, SkeletonNode>;
  /** The gateway a `CHECK` opens, by the statement it stands on. */
  gatewayOfCheck: Map<number, SkeletonNode>;
  /** The loop node of a `WHILE`, by the statement it stands on. */
  loopOfStatement: Map<number, SkeletonNode>;
  /** The nodes anchored at a statement — the read or the loop a `WHERE` belongs to (3.9.0). */
  nodesOfStatement: Map<number, SkeletonNode[]>;
  /**
   * Per region, its anchored nodes ordered by statement, each with the place it
   * holds in `skeleton.nodes` — `nodesBetween` gives its window back in that
   * order, which is the order a filter over the whole list gave it.
   */
  nodesOfRegion: Map<string, Array<{ at: number; pos: number; node: SkeletonNode }>>;
  /** The `class` containers, in source order. A source has a handful at most. */
  classContainers: Container[];
}

function buildIndex(facts: ProcessFacts, skeleton: ProcessSkeleton): RuleSetIndex {
  const index: RuleSetIndex = {
    branchById: new Map(),
    gatewayOfBranch: new Map(),
    gatewayOfCheck: new Map(),
    loopOfStatement: new Map(),
    nodesOfStatement: new Map(),
    nodesOfRegion: new Map(),
    classContainers: facts.structure.containers.filter((c) => c.kind === 'class'),
  };
  for (const branch of facts.control.branches) {
    if (!index.branchById.has(branch.id)) index.branchById.set(branch.id, branch);
  }
  skeleton.nodes.forEach((node, pos) => {
    if (node.anchor) {
      const same = index.nodesOfStatement.get(node.anchor.statementIndex);
      if (same) same.push(node);
      else index.nodesOfStatement.set(node.anchor.statementIndex, [node]);
      const region = index.nodesOfRegion.get(node.region);
      const entry = { at: node.anchor.statementIndex, pos, node };
      if (region) region.push(entry);
      else index.nodesOfRegion.set(node.region, [entry]);
    }
    if (node.kind === 'gateway') {
      const branchId = node.detail?.branchId;
      // A branch id is a string; a `detail` holding anything else under that
      // name never matched the comparison this map replaces either.
      if (typeof branchId === 'string' && !index.gatewayOfBranch.has(branchId)) {
        index.gatewayOfBranch.set(branchId, node);
      }
      const at = node.anchor?.statementIndex;
      if (node.detail?.source === 'CHECK' && at !== undefined && !index.gatewayOfCheck.has(at)) {
        index.gatewayOfCheck.set(at, node);
      }
    }
    if (node.kind === 'loop') {
      const at = node.anchor?.statementIndex;
      if (at !== undefined && !index.loopOfStatement.has(at)) index.loopOfStatement.set(at, node);
    }
  });
  for (const nodes of index.nodesOfRegion.values()) nodes.sort((a, b) => a.at - b.at || a.pos - b.pos);
  return index;
}

class RuleSetBuilder {
  private lines: string[];
  private candidates: RuleCandidate[];
  private constants: DeclaredConstant[];
  /** The fixed values that reach a condition through a field (3.9.0; empty for an earlier engine). */
  private flows: ValueFlow[];
  private screenRows: ReadonlySet<number>;
  /** From engine 3.9.1: what a condition asks, in one wording; empty before. */
  private meanings: ReadonlyMap<string, string>;
  private program: string | null;
  private unreached: Set<string>;
  /** From engine 3.9.0: why no run reaches a line (`reachability.ts`); null before. */
  private unreachedAt: ((line: number) => Unreached | null) | null;
  private helpers: Set<string>;
  /** From engine 3.9.1: a condition that tests other fixed values is a rule of its own. */
  private valuesApart: boolean;
  /** From engine 3.9.2 (`engine-reads-392-gate.ts`). */
  private reads392: boolean;
  /** From engine 3.9.3 (`engine-reads-393-gate.ts`). */
  private reads393: boolean;
  /** From engine 3.9.5 (`engine-reads-395-gate.ts`). */
  private reads395: boolean;
  private runFacts: RunFacts | null = null;
  private cloneOf = new Map<string, number>();
  private index: RuleSetIndex;

  constructor(
    private source: string,
    private facts: ProcessFacts,
    private skeleton: ProcessSkeleton,
    /** The demo switches of `source`, read for the engine of the derivation. */
    private demo: DemoSwitches | null,
    private engineVersion: string | null,
    /** From engine 3.9.1: the numbers of the engine before (3.9.0, then 3.9.1), which its rules keep. */
    private earlier: EarlierNumbers | null = null,
  ) {
    this.lines = source.split(/\r?\n/);
    const text = engineReads390Apply(engineVersion) ? sourceOfFacts(facts) : undefined;
    const report = readBusinessRulesFrom(facts.statements, facts.structure, facts.control, engineVersion, text === undefined ? null : parsedSourceOf(text));
    this.candidates = report.candidates;
    this.constants = report.constants;
    this.flows = report.flows ?? [];
    this.screenRows = report.screenRows ?? new Set();
    this.meanings = report.meanings ?? new Map();
    this.program = this.readProgram();
    this.index = buildIndex(facts, skeleton);
    this.unreached = new Set(skeleton.notDrawn.unreached.map((u) => u.name));
    this.unreachedAt = engineReads390Apply(engineVersion) ? readReachability(sourceForEngine(source, engineVersion)).at : null;
    this.valuesApart = engineReads391Apply(engineVersion);
    this.reads392 = engineReads392Apply(engineVersion);
    this.reads393 = engineReads393Apply(engineVersion);
    this.reads395 = engineReads395Apply(engineVersion);
    this.helpers = new Set(skeleton.notDrawn.technicalHelpers.map((h) => h.name));
    skeleton.notDrawn.clones.forEach((group, i) => {
      for (const name of group.names) this.cloneOf.set(name, i);
    });
  }

  /**
   * The numbers this engine gives, for a later one to keep — the ones left unused as well (`withReachedConstants`), so
   * the constant they belong to keeps them and draws no number of its own that would stay unused again.
   */
  numbers(): EarlierNumbers {
    const occurrences = this.readOccurrences();
    const groups = this.joinedGroups(occurrences);
    const at = new Map<string, number>();
    for (const { number, group } of groups) {
      for (const o of group) {
        const place = placeOf(o, this.candidates[o.members[0]]);
        if (!at.has(place)) at.set(place, number);
      }
    }
    let last = Math.max(0, ...groups.map((g) => g.number));
    // The rules 3.9.1 set apart have numbers of their own, given after those above.
    if (this.valuesApart) {
      for (const { number, group } of this.apart(occurrences, groups)) {
        last = Math.max(last, number);
        for (const o of group) if (o.origin !== 'constant') at.set(placeOf(o, this.candidates[o.members[0]]), number);
      }
    }
    return { last, at };
  }

  build(): BusinessRuleSet {
    const groups = this.numberedGroups(this.readOccurrences());

    this.readDecisionTables();
    // A constant whose only use is the value of a decision-table row is not a
    // rule (3.0.7 follow-up): `c_rot TYPE c VALUE '1'` is a code the table
    // writes, not a decision, and as a rule it was read out as a case of its
    // own — "c_rot VALUE '1' → handled separately in START-OF-SELECTION". It
    // stays counted as used: the table's row names it (`rows[].constant`).
    // A constant a condition reads stays part of that condition's rule, and one
    // nothing uses at all stays a rule of its own (`declaration-only`).
    //
    // The numbers are given before the drop, so every other rule keeps the
    // number a reader's confirmation is stored against (`numbered` above); the
    // dropped ones leave a gap rather than move a confirmation onto another rule.
    const tableValues = new Set(
      this.tables.flatMap(({ table }) => table.rows.flatMap((r) => (r.constant ? [r.constant.toUpperCase()] : []))),
    );
    const numberedRules = groups.flatMap(({ number, group, reached }) =>
      this.onlyTableValues(group, tableValues) || this.onlyScreen(group) || this.onlyPassedOn(group) ? [] : [this.rule(`BR-${String(number).padStart(3, '0')}`, group, reached)],
    );
    // Roadmap 3.0.13 (SD review CR-A3): the arms of a demo-case switch and the
    // checks on the demo parameters are test data, not rules a business keeps
    // or drops. Counted apart, numbered first like the table values above, so
    // every other rule keeps the number a confirmation is stored against.
    const demo = this.demo;
    const demoRules = demo ? numberedRules.filter((rule) => isDemoRule(rule, demo)) : [];
    const rules = demoRules.length ? numberedRules.filter((rule) => !demoRules.includes(rule)) : numberedRules;
    // The rules the header comment states (CR-A2) — candidates, never code facts.
    const headerRules = readHeaderRules(this.source);
    const decisionTables = this.finishDecisionTables(rules);

    const withoutProcessElement: Record<NoProcessElementReason, number> = {
      'declaration-only': 0,
      unreached: 0,
      'technical-helper': 0,
      'not-in-skeleton': 0,
    };
    for (const rule of rules) {
      if (rule.withoutProcessElement) withoutProcessElement[rule.withoutProcessElement.reason] += 1;
    }

    return {
      program: this.program,
      rules,
      ...(decisionTables.length ? { decisionTables } : {}),
      ...(demoRules.length && demo
        ? { demoCases: { flag: demo.flag.name, selectors: demo.selectors, rules: demoRules.map(demoCaseOf) } }
        : {}),
      ...(headerRules.length ? { headerRules } : {}),
      counts: {
        candidates: this.candidates.length,
        rules: rules.length,
        byType: {
          rule: rules.filter((r) => r.type === 'rule').length,
          control: rules.filter((r) => r.type === 'control').length,
        },
        withProcessElement: rules.filter((r) => r.processElements.length > 0).length,
        withoutProcessElement,
        sentences: rules.reduce((sum, r) => sum + r.sentences.length, 0),
      },
    };
  }

  /* ---------------- reading ---------------- */

  private readProgram(): string | null {
    for (const statement of this.facts.statements) {
      if (!PROGRAM_KEYWORDS.has(statement.keyword)) continue;
      const name = /^\S+\s+([\w/]+)/.exec(statement.text)?.[1];
      if (name) return name.toUpperCase();
    }
    // A class or interface source names itself by its definition (03.10.2026):
    // `CLASS zcl_x DEFINITION` — not a `DEFINITION DEFERRED`/`LOAD`, which only
    // announces a class defined elsewhere, and not a local test class `FOR
    // TESTING` — or `INTERFACE zif_x` (not `DEFERRED`/`LOAD`). The `PUBLIC`
    // one is the global class or interface of the source; otherwise the first.
    const named: Array<{ name: string; public: boolean }> = [];
    for (const statement of this.facts.statements) {
      const text = statement.text;
      const cls = statement.keyword === 'CLASS'
        ? /^CLASS\s+([\w/]+)\s+DEFINITION\b(?![\s\S]*\b(?:DEFERRED|LOAD|FOR\s+TESTING)\b)/i.exec(text)
        : null;
      const intf = statement.keyword === 'INTERFACE'
        ? /^INTERFACE\s+([\w/]+)(?![\s\S]*\b(?:DEFERRED|LOAD)\b)/i.exec(text)
        : null;
      const name = (cls ?? intf)?.[1];
      if (name) named.push({ name: name.toUpperCase(), public: /\bPUBLIC\b/i.test(text) });
    }
    return (named.find((n) => n.public) ?? named[0])?.name ?? null;
  }

  private anchor(range: SourceRange): RuleAnchor {
    return {
      lineStart: range.lineStart,
      lineEnd: range.lineEnd,
      quote: this.lines
        .slice(range.lineStart - 1, range.lineEnd)
        .map((line) => line.trim())
        .join('\n'),
    };
  }

  /**
   * The places. Candidates of one condition share a place; a `WHEN` is a place of
   * its own; so is a declaration.
   */
  private readOccurrences(): Occurrence[] {
    const byPlace = new Map<string, Occurrence>();
    const guards = guardStatements(this.facts.statements);
    const withWhere = statementsByKind(this.facts.statements).filters.map((i) => this.facts.statements[i]);
    const filters = new Map(withWhere.map((st) => [st.lineStart, st]));

    this.candidates.forEach((candidate, index) => {
      const key = [
        candidate.origin, candidate.branchId ?? '', candidate.lineStart, candidate.lineEnd,
        candidate.conditionText,
        // 3.9.3: two expressions on one line may ask the same.
        ...(this.reads393 && candidate.arm ? [candidate.arm.expression] : []),
      ].join('|');
      const known = byPlace.get(key);
      if (known) {
        known.members.push(index);
        return;
      }

      const occurrence: Occurrence = {
        origin: candidate.origin,
        conditionText: candidate.conditionText,
        container: candidate.container ?? null,
        members: [index],
        lineStart: candidate.lineStart,
        lineEnd: candidate.lineEnd,
      };

      if (candidate.branchId) {
        const branch = this.index.branchById.get(candidate.branchId);
        const armIndex = branch?.arms.findIndex(
          // 3.9.0: an arm of a CASE that compares with data is written as the test it makes (`gs-status = lv_expected`).
          (arm) => arm.header.lineStart === candidate.lineStart
            && (arm.condition === candidate.conditionText || (candidate.origin === 'if' && candidate.deciding === true && arm.kind === 'when')),
        ) ?? -1;
        if (branch && armIndex >= 0) {
          occurrence.branch = branch;
          occurrence.armIndex = armIndex;
        }
      } else if (candidate.origin === 'check' || candidate.origin === 'while') {
        const keyword = candidate.origin === 'check' ? 'CHECK' : 'WHILE';
        occurrence.statement = guards.get(
          guardKey(keyword, candidate.lineStart, candidate.conditionText),
        );
      } else if (candidate.origin === 'assert') {
        occurrence.statement = this.facts.statements.find((st) => st.keyword === 'ASSERT' && st.lineStart === candidate.lineStart);
      } else if (candidate.origin === 'where' && candidate.row) {
        occurrence.statement = this.facts.statements.find((st) => st.lineStart <= candidate.lineStart && candidate.lineStart <= st.lineEnd && /\[\s/.test(st.text));
      } else if (candidate.origin === 'where') {
        // 3.9.0: two statements with a WHERE on one line — the one that has this condition.
        const bare = (t: string) => t.replace(/\s+/g, '').toUpperCase();
        occurrence.statement = (this.unreachedAt
          ? withWhere.find((st) => st.lineStart === candidate.lineStart && bare(st.text).includes(bare(candidate.conditionText)))
          : undefined) ?? filters.get(candidate.lineStart);
      }

      if (candidate.origin !== 'constant') {
        const renumbered = occurrence.container !== null && this.cloneOf.has(occurrence.container);
        const scope = renumbered ? `copies-${this.cloneOf.get(occurrence.container as string)}` : 'any';
        const body = candidate.origin === 'when'
          ? `when:${conditionKey(candidate.subject ?? '', renumbered)}:${conditionKey(candidate.conditionText, renumbered)}`
          : `cond:${conditionKey(candidate.conditionText, renumbered)}`;
        occurrence.sameTestKey = `${scope}|${body}`;
        // `CASE x. WHEN 'A'.` asks what `IF x = 'A'` asks.
        const oneValue = this.meanings.size > 0 && candidate.origin === 'when' && candidate.subject && /^'[^']*'$/.test(candidate.conditionText.trim());
        const meaning = oneValue
          ? `${candidate.subject!.toUpperCase()} = ${candidate.conditionText.trim()}`
          : this.meanings.get(meaningKey(candidate.lineStart, candidate.conditionText));
        // An entry an earlier engine numbered is never split: `sy-subrc` keeps its place in the text there.
        if (meaning && !renumbered && (candidate.deciding || !/\bsy-subrc\b/i.test(candidate.conditionText))) occurrence.meaningKey = `any|${meaning}`;
      }

      byPlace.set(key, occurrence);
    });

    return [...byPlace.values()];
  }

  /**
   * Roadmap 3.0.7 — the order the rules are numbered in, so that splitting a
   * `CASE` into one rule per arm (`armsStandApart`) renumbers nothing that
   * existed before. A reader's confirmation is stored against `BR-nnn`
   * (`lib/rules-editor.ts`); had the arms simply taken their places in source
   * order, every rule after the first split `CASE` would have moved up and
   * carried somebody else's confirmation. So the numbering of the joins
   * without the split (`legacy`) is kept: each of its groups keeps its number
   * for the group that holds its first candidate, and the arms split off it
   * are numbered after all of them, in source order.
   */
  private numbered(groups: Occurrence[][], legacy: Occurrence[][]): Occurrence[][] {
    if (groups.length === legacy.length) return groups;
    const firstOf = (group: Occurrence[]) => Math.min(...group.flatMap((o) => o.members));
    const byFirst = new Map(groups.map((group) => [firstOf(group), group]));
    const kept = legacy.map((group) => byFirst.get(firstOf(group)));
    // Every legacy group's first candidate leads a group of its own after the
    // split too (the split only takes arms away from a group); should that ever
    // not hold, source order is the honest fallback.
    if (kept.some((group) => !group)) return groups;
    const keptSet = new Set(kept);
    return [...(kept as Occurrence[][]), ...groups.filter((group) => !keptSet.has(group))];
  }

  /**
   * Every rule with its number, in the order of the numbers. From engine 3.9.0 the conditions without a fixed number
   * are rules too: the rules an earlier engine found keep the number an answer is stored against, a rule that now
   * joins two of them keeps the lower one (a condition's before a constant's), and the new rules are numbered after all of them.
   */
  private numberedGroups(occurrences: Occurrence[]): NumberedGroup[] {
    const joined = this.joinedGroups(occurrences);
    const groups = this.withReachedConstants(this.valuesApart ? this.apart(occurrences, joined) : joined);
    return (this.reads395 ? this.readWithItsAnswer(groups) : groups).sort((a, b) => a.number - b.number);
  }

  /**
   * From engine 3.9.5: a read with a condition and the question directly behind it whether it found something
   * (`SELECT SINGLE … WHERE …. IF sy-subrc <> 0.`) are one rule: which record counts, and what follows from it. They were
   * two entries that told a reader half of it each. The rule keeps the lower number, the other number stays unused. A
   * question that asks more than the return code is a rule of its own, and so is one behind a read whose rule covers other
   * reads nobody asks about: one organisation read at four places does not stop where one of them finds nothing.
   */
  private readWithItsAnswer(groups: NumberedGroup[]): NumberedGroup[] {
    const statements = this.facts.statements;
    const filterAt = new Map<number, NumberedGroup>();
    for (const entry of groups) for (const o of entry.group) if (o.origin === 'where' && o.statement && !this.candidates[o.members[0]].row) filterAt.set(o.statement.index, entry);
    const readAt = (o: Occurrence): number | null => {
      const at = o.branch && o.armIndex === 0 ? o.branch.arms[0].headerIndex : o.origin === 'check' ? o.statement?.index : undefined;
      if (at === undefined || !/^(?:NOT\s+)?sy-subrc\s*(?:=|<>|EQ|NE)\s*0$/i.test(o.conditionText.trim())) return null;
      let from = at - 1;
      if (statements[from]?.keyword === 'ENDSELECT') while (from >= 0 && statements[from].keyword !== 'SELECT') from -= 1;
      return statements[from]?.keyword === 'SELECT' && filterAt.has(from) ? from : null;
    };
    const asked = new Set(groups.flatMap(({ group }) => group.flatMap((o) => readAt(o) ?? [])));
    const readBefore = (o: Occurrence): NumberedGroup | null => {
      const at = readAt(o);
      const read = at === null ? null : filterAt.get(at)!;
      return read?.group.every((x) => x.origin === 'constant' || (x.origin === 'where' && !!x.statement && asked.has(x.statement.index))) ? read : null;
    };
    // One wording of the question can stand behind several reads: each read takes its own.
    const answers = new Map<NumberedGroup, Array<{ number: number; o: Occurrence }>>();
    const left = groups.map((entry) => {
      const rest = entry.group.filter((o) => {
        const read = readBefore(o);
        if (!read || read === entry) return true;
        answers.set(read, [...(answers.get(read) ?? []), { number: entry.number, o }]);
        return false;
      });
      return { entry, rest };
    });
    return left.filter(({ rest }) => rest.length > 0).map(({ entry, rest }) => {
      const own = answers.get(entry) ?? [];
      // The number of a question that stands behind other statements too stays with it there.
      const free = own.filter(({ number }) => !left.some((l) => l.entry.number === number && l.rest.length > 0)).map((a) => a.number);
      return own.length || rest.length < entry.group.length ? { ...entry, number: Math.min(entry.number, ...free), group: [...rest, ...own.map((a) => a.o)] } : entry;
    });
  }

  /**
   * From engine 3.9.1: the groups with every other set of tested values standing apart. The number of a rule 3.9.0 joined
   * stays with the condition it was named after; the others are numbered after all of them, in source order. From 3.9.2 a
   * rule 3.9.1 set apart keeps the number it got there, so no answer stands beside another rule.
   */
  private apart(occurrences: Occurrence[], joined: NumberedGroup[]): NumberedGroup[] {
    const leads = new Map(joined.map(({ number, group }) => [group.find((o) => o.origin !== 'constant') ?? group[0], number]));
    const earlier = this.reads392 ? this.earlier : null;
    let next = earlier ? earlier.last : Math.max(0, ...joined.map((g) => g.number));
    const named = (o: Occurrence) => (this.candidates[o.members[0]].subject ?? '').toUpperCase();
    const read = new Set(occurrences.flatMap((o) => this.constantsReadBy(o)));
    const groups = this.join(occurrences, true, true).filter((group) => group.some((o) => o.origin !== 'constant' || !read.has(named(o))));
    const kept = new Map<Occurrence[], number>();
    if (earlier) {
      const given = new Set<number>();
      for (const group of groups) {
        const tested = group.filter((o) => o.origin !== 'constant');
        const own = (tested.length ? tested : group).flatMap((o) => earlier.at.get(placeOf(o, this.candidates[o.members[0]])) ?? []).filter((n) => !given.has(n));
        if (!own.length) continue;
        kept.set(group, Math.min(...own));
        given.add(Math.min(...own));
      }
    }
    return groups.map((group): NumberedGroup => {
      const known = earlier ? [kept.get(group) ?? []].flat() : group.flatMap((o) => leads.get(o) ?? []);
      // Every rule says where the constants it reads are declared.
      const own = new Set(group.flatMap((o) => this.constantsReadBy(o)));
      const declared = occurrences.filter((o) => o.origin === 'constant' && own.has(named(o)));
      return {
        number: known.length ? Math.min(...known) : (next += 1),
        group: [...declared, ...group].sort((a, b) => Math.min(...a.members) - Math.min(...b.members)),
        reached: [],
      };
    });
  }

  /** The constants whose value a condition tests, upper-cased. */
  private constantsReadBy(occurrence: Occurrence): string[] {
    return occurrence.members.flatMap((m) => this.candidates[m].viaConstant?.name.toUpperCase() ?? []);
  }

  private joinedGroups(occurrences: Occurrence[]): NumberedGroup[] {
    const isNew = (o: Occurrence) => o.members.every((m) => this.candidates[m].deciding);
    const before = occurrences.filter((o) => !isNew(o));
    const numbered = this.numbered(this.join(before, true), this.join(before, false));
    if (before.length === occurrences.length && !this.flows.length && !this.earlier) return numbered.map((group, i) => ({ number: i + 1, group, reached: [] }));
    const earlier = this.earlier;
    const numberOf = new Map(earlier
      ? occurrences.flatMap((o) => o.members.map((m) => [m, earlier.at.get(placeOf(o, this.candidates[o.members[0]]))] as const))
      : numbered.flatMap((group, i) => group.flatMap((o) => o.members.map((m) => [m, i + 1] as const))));
    let next = earlier?.last ?? numbered.length;
    const given = new Set<number>();
    // The numbers were given over the texts, so they do not move; the rules are joined over what the texts mean.
    for (const o of occurrences) o.sameTestKey = o.meaningKey ?? o.sameTestKey;
    const groups = this.join(occurrences, true).map((group): NumberedGroup => {
      const numbersOf = (of: Occurrence[]) => of.flatMap((o) => o.members.flatMap((m) => numberOf.get(m) ?? []));
      const tested = numbersOf(group.filter((o) => o.origin !== 'constant'));
      const known = (tested.length ? tested : numbersOf(group)).filter((n) => !given.has(n));
      const number = known.length ? Math.min(...known) : (next += 1);
      if (earlier) given.add(number);
      return { number, group, reached: [] };
    });
    return groups;
  }

  /**
   * From engine 3.9.0: a constant no condition names belongs to the rule its value reaches — the condition that reads
   * the field it is put into (`lv_limit = gc_limit_ch`, `IF ls_item-netwr > lv_limit`), else the condition it is
   * written under (`IF kunnr-land1 = 'CH'. lv_form = gc_form_ch.`), whose consequence it is. It gives no entry of its
   * own then. Its number stays unused, so no other rule moves.
   */
  private withReachedConstants(groups: NumberedGroup[]): NumberedGroup[] {
    const at = new Map<number, NumberedGroup>();
    for (const entry of groups) {
      for (const o of entry.group) if (o.origin !== 'constant' && !at.has(o.lineStart)) at.set(o.lineStart, entry);
    }
    return groups.filter((entry) => {
      if (entry.group.some((o) => o.origin !== 'constant')) return true;
      const flows = this.flows.filter((f) => entry.group.some((o) => this.declares(o, f)));
      if (this.reads393) {
        // The value of an arm goes to the rule of that arm; a constant several rules give is said in each of them.
        const own = flows.flatMap((f) => (f.arm === undefined || f.readers.some((r) => at.has(r)) ? [] : groups.find((g) => g.group.some((o) => o.origin === 'expression' && o.lineStart === f.under[0] && o.conditionText === f.arm)) ?? []));
        if (own.length) {
          for (const rule of new Set(own)) rule.reached.push(...entry.group);
          return false;
        }
      }
      const rowOf = (of: ValueFlow[]) => [...of.flatMap((f) => f.readers), ...of.flatMap((f) => f.under)].find((r) => at.has(r));
      const row = rowOf(flows);
      // From 3.9.1 constants of one name in several routines each go to the rule their own value reaches.
      if (row !== undefined && this.valuesApart) {
        for (const o of entry.group) at.get(rowOf(flows.filter((f) => this.declares(o, f))) ?? row)!.reached.push(o);
      } else if (row !== undefined) at.get(row)!.reached.push(...entry.group);
      // Named by a call or an output alone: neither a rule nor "declared, not used".
      return row === undefined && (!flows.length || flows.some((f) => f.target !== null));
    });
  }

  /** Whether this declaration is the constant of the flow — by its line and its name, for one line can declare several. */
  private declares(occurrence: Occurrence, flow: ValueFlow): boolean {
    return occurrence.lineStart === flow.declaredAt
      && occurrence.members.some((m) => flow.value.toUpperCase().split(/[-~>]/).pop() === (this.candidates[m].subject ?? '').toUpperCase());
  }

  /** Union of the four joins in the header. Returns the groups in source order. */
  private join(occurrences: Occurrence[], splitArms: boolean, valuesApart = false): Occurrence[][] {
    const parent = occurrences.map((_, i) => i);
    const find = (i: number): number => {
      while (parent[i] !== i) {
        parent[i] = parent[parent[i]];
        i = parent[i];
      }
      return i;
    };
    const union = (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
    };

    // From 3.9.1 a constant joins the filters that read it, and the branches that test the same fixed values; `apart` adds
    // where it is declared.
    const testedBy = (o: Occurrence): string => [...new Set(o.members.flatMap((m) => this.candidates[m].values))].sort().join('\u0000');
    const linkConstant = (name: string, occurrence: Occurrence, o: number) => {
      const apart = !valuesApart || occurrence.origin === 'constant' ? '' : occurrence.origin === 'where' ? '|where' : `|${testedBy(occurrence)}`;
      link(`const:${name.toUpperCase()}${apart}`, o);
    };

    const firstBy = new Map<string, number>();
    const link = (key: string, o: number) => {
      const first = firstBy.get(key);
      if (first === undefined) firstBy.set(key, o);
      else union(first, o);
    };

    occurrences.forEach((occurrence, o) => {
      const inTable = this.reads393 && valuesApart && this.isTable(occurrence, occurrences);
      // 1. one condition — already one occurrence.
      for (const member of occurrence.members) {
        const candidate = this.candidates[member];
        // 2. one value list — except the arms of a CASE with more than two:
        // roadmap 3.0.7, one rule per arm (`armsStandApart`).
        if (candidate.valueSetId && !valuesApart && !(splitArms && armsStandApart(occurrence))) link(`set:${candidate.valueSetId}`, o);
        // 3. one constant: the declaration and every reader.
        if (candidate.origin === 'constant' && candidate.subject) linkConstant(candidate.subject, occurrence, o);
        // 3.9.0: the arms of one COND or SWITCH.
        if (candidate.arm && (inTable || !(this.reads393 && valuesApart))) link(`expression:${candidate.arm.expression}`, o);
        if (candidate.viaConstant && !inTable) linkConstant(candidate.viaConstant.name, occurrence, o);
      }
      // 4. the same test written again.
      // From 3.9.1 the arms of one COND or SWITCH stay one rule without drawing the branches that test one arm's value into it.
      const inExpression = valuesApart && occurrence.members.some((m) => this.candidates[m].arm);
      const alike = this.reads393 && inExpression ? `${this.candidates[occurrence.members[0]].arm?.chain?.signature ?? ''}|` : '';
      // 3.9.3: a row picked from one table is not the same test on another.
      const table = this.candidates[occurrence.members[0]].row?.table.toUpperCase();
      if (occurrence.sameTestKey) link(`test:${inExpression ? 'arm|' : ''}${alike}${table ? `${table}|` : ''}${occurrence.sameTestKey}`, o);
    });

    const groups = new Map<number, Occurrence[]>();
    occurrences.forEach((occurrence, o) => {
      const root = find(o);
      groups.set(root, [...(groups.get(root) ?? []), occurrence]);
    });

    const firstMember = (group: Occurrence[]) => Math.min(...group.flatMap((o) => o.members));
    return [...groups.values()]
      .map((group) => group.sort((a, b) => Math.min(...a.members) - Math.min(...b.members)))
      .sort((a, b) => firstMember(a) - firstMember(b));
  }

  /**
   * From engine 3.9.3: several arms of one `COND` or `SWITCH` that each ask one test of the same field are one table, read
   * row by row. Arms that ask different fields, or several tests at once, are decisions of their own.
   */
  private isTable(occurrence: Occurrence, occurrences: readonly Occurrence[]): boolean {
    const expression = this.candidates[occurrence.members[0]].arm?.expression;
    if (expression === undefined) return false;
    const arms = occurrences.filter((o) => this.candidates[o.members[0]].arm?.expression === expression);
    if (arms.length < 2) return false;
    const subjects = new Set(arms.flatMap((o) => o.members.map((m) => (this.candidates[m].subject ?? `?${m}`).toUpperCase())));
    return subjects.size === 1 && arms.every((o) => !/\bAND\b/i.test(o.conditionText.replace(/'(?:[^']|'')*'/g, "''")));
  }

  /* ---------------- one rule ---------------- */

  private rule(id: string, group: Occurrence[], reached: Occurrence[] = []): BusinessRule {
    const members = group.flatMap((o) => o.members).sort((a, b) => a - b);
    const parameters = [...members, ...reached.flatMap((o) => o.members)].map((m) => this.parameter(this.candidates[m]));
    const declarations = group.filter((o) => o.origin === 'constant');
    const conditions = group.filter((o) => o.origin !== 'constant');

    const readings = conditions.map((o) => ({ occurrence: o, reading: this.typeOf(o) }));
    const controls = readings.filter((r) => r.reading.control);
    const type: BusinessRuleType = controls.length ? 'control' : 'rule';
    const basisFrom = controls.length ? controls : readings;
    const typeBasis: BusinessRule['typeBasis'] = [];
    for (const { reading } of basisFrom) {
      const entry = typeBasis.find((t) => t.basis === reading.basis);
      const anchor = this.anchor(reading.anchor);
      if (entry) {
        if (!entry.anchors.some((a) => a.lineStart === anchor.lineStart && a.lineEnd === anchor.lineEnd)) {
          entry.anchors.push(anchor);
        }
      } else {
        typeBasis.push({ basis: reading.basis, anchors: [anchor] });
      }
    }
    if (!conditions.length) {
      typeBasis.push({ basis: 'declaration-only', anchors: declarations.map((d) => this.anchor(d)) });
    }

    const sentences = new SentenceWriter();
    this.writeDeclarations(sentences, declarations);
    this.writeConditions(sentences, conditions, readings);
    // Roadmap 3.0.7 (e): a constant that is the value of a decision-table row
    // is used — as the outcome, not as a test.
    const asValue = this.decisionValuesOf(declarations);
    this.writeDecisionValues(sentences, asValue);
    this.writeReachingValues(sentences, conditions, reached);
    this.writeCaveats(sentences, members);

    const processElements = this.processElementsOf(conditions);
    for (const use of asValue) {
      const node = use.table.nodeId ? this.skeleton.nodes.find((n) => n.id === use.table.nodeId) : undefined;
      const element = node ? this.element(node, 'value') : null;
      if (element && !processElements.some((e) => e.nodeId === element.nodeId && e.relation === 'value')) {
        processElements.push(element);
      }
    }

    return {
      id,
      label: this.labelOf(group),
      property: 'hard-coded',
      type,
      typeBasis,
      sentences: sentences.out,
      text: sentences.out.map((s) => s.text).join(' '),
      classes: [...new Set(parameters.map((p) => p.ruleClass))],
      parameters,
      // From 3.9.1 the step of a rule is where it is tested, not where a constant it reads is declared.
      sources: this.sourcesOf(this.valuesApart && conditions.length ? conditions : group),
      processElements,
      ...(processElements.length
        ? {}
        : { withoutProcessElement: this.whyNoElement(conditions, declarations) }),
    };
  }

  /* ---------------- decision tables (3.0.7 e) ---------------- */

  private tables: Array<{ table: DecisionTable; branch: Branch }> = [];

  /** Every branch of 2.1 that reads as a decision table, numbered in source order. */
  private readDecisionTables(): void {
    const declared = new Map(this.constants.map((c) => [c.written.toUpperCase(), c.written]));
    const branches = [...this.facts.control.branches].sort((a, b) => a.openIndex - b.openIndex);
    for (const branch of branches) {
      const reading = readDecisionTable(branch, this.facts.statements, this.reads392);
      if (!reading) continue;
      const opener = this.facts.statements[branch.openIndex];
      const closer = this.facts.statements[Math.min(branch.closeIndex, this.facts.statements.length - 1)];
      const container = branch.container ?? null;
      const table: DecisionTable = {
        id: `DT-${String(this.tables.length + 1).padStart(3, '0')}`,
        field: reading.field,
        selector: reading.selector,
        anchor: this.anchor({ lineStart: opener.lineStart, lineEnd: closer.lineEnd }),
        source: this.sourcesOf([{
          origin: 'if', conditionText: '', container, members: [],
          lineStart: opener.lineStart, lineEnd: closer.lineEnd,
        }])[0],
        rows: reading.rows.map((row) => {
          const constant = declared.get(row.value.trim().toUpperCase());
          return {
            condition: row.condition,
            value: row.value,
            ...(constant ? { constant } : {}),
            anchor: this.anchor({ lineStart: row.lineStart, lineEnd: row.lineEnd }),
          };
        }),
        nodeId: this.index.gatewayOfBranch.get(branch.id)?.id ?? null,
        ruleIds: [],
      };
      this.tables.push({ table, branch });
    }
  }

  /** A group of declarations alone, every one of them the value of a decision-table row. */
  private onlyTableValues(group: Occurrence[], tableValues: ReadonlySet<string>): boolean {
    if (!tableValues.size || group.some((o) => o.origin !== 'constant')) return false;
    return group.every((o) => {
      const name = this.candidates[o.members[0]]?.subject?.toUpperCase();
      return !!name && tableValues.has(name);
    });
  }

  /** From engine 3.9.2: constants alone, none of them used for a decision, a filter, a change or a calculation. */
  private onlyPassedOn(group: Occurrence[]): boolean {
    if (!this.reads392 || group.some((o) => o.origin !== 'constant')) return false;
    const run = (this.runFacts ??= runFactsOf(this.source, this.engineVersion));
    return !!run && group.every((o) => {
      const constant = this.candidates[o.members[0]];
      return !!constant?.subject && onlyPassedOn(this.facts.statements, constant.subject, constant.lineStart, run);
    });
  }

  /** From engine 3.9.0: every condition of the rule asks which button was pressed or sets up a screen field. */
  private onlyScreen(group: Occurrence[]): boolean {
    const conditions = group.filter((o) => o.origin !== 'constant');
    if (!conditions.length || !conditions.every((o) => this.screenRows.has(o.lineStart))) return false;
    // From 3.9.1 `screen-group1 = 'VAL' AND status <> gc_new` states a rule about the status.
    return !this.valuesApart || !conditions.some((o) => /\bSCREEN-/i.test(o.conditionText) && o.members.some((m) => {
      const subject = this.candidates[m].subject;
      return !!subject && !/^SCREEN-/i.test(subject);
    }));
  }

  /** The rows whose value is one of these declared constants. */
  private decisionValuesOf(declarations: Occurrence[]): Array<{ table: DecisionTable; row: DecisionTable['rows'][number]; name: string }> {
    if (!this.tables.length || !declarations.length) return [];
    const names = new Set(declarations
      .map((d) => this.candidates[d.members[0]]?.subject?.toUpperCase())
      .filter((n): n is string => !!n));
    const out: Array<{ table: DecisionTable; row: DecisionTable['rows'][number]; name: string }> = [];
    for (const { table } of this.tables) {
      for (const row of table.rows) {
        if (row.constant && names.has(row.constant.toUpperCase())) out.push({ table, row, name: row.constant });
      }
    }
    return out;
  }

  private writeDecisionValues(
    sentences: SentenceWriter,
    uses: Array<{ table: DecisionTable; row: DecisionTable['rows'][number]; name: string }>,
  ): void {
    for (const { table, row, name } of uses) {
      // An IF/ELSEIF chain is read first match first: a later row applies only
      // where no earlier row held, and saying "where x > 10 holds" after a row
      // for "x > 0" would name a case the code never reaches that way. CASE
      // rows are disjoint, so they keep the plain sentence.
      const later = table.selector === null && table.rows.indexOf(row) > 0;
      sentences.add('decision-value', [
        code(table.field), text(' is set to '), code(name),
        ...(row.condition
          ? [text(later ? ' where no earlier row holds and ' : ' where '), code(row.condition), text(' holds')]
          : [text(' where no earlier row holds')]),
        text(` (decision table ${table.id}).`),
      ], [row.anchor]);
    }
  }

  /** The fixed values behind the fields a rule reads, each with the line that sets it and, for a constant, its declaration (3.9.0). */
  private writeReachingValues(sentences: SentenceWriter, conditions: Occurrence[], reached: Occurrence[]): void {
    if (!this.flows.length) return;
    const rows = new Set(conditions.map((o) => o.lineStart));
    // One sentence per field, each value once, with every line that sets it.
    const said = new Map<string, { target: string | null; values: Map<string, SentencePart[]>; anchors: RuleAnchor[] }>();
    for (const flow of this.flows) {
      const own = reached.some((o) => this.declares(o, flow));
      if (!own && !(flow.target && flow.readers.some((r) => rows.has(r)))) continue;
      // 3.9.3: the value of another arm is said in that arm's rule.
      if (this.reads393 && flow.arm !== undefined && !flow.readers.some((r) => rows.has(r))
        && !conditions.some((o) => o.origin === 'expression' && o.lineStart === flow.under[0] && o.conditionText === flow.arm)) continue;
      const constant = flow.declaredAt !== null ? this.constants.find((c) => c.lineStart === flow.declaredAt && flow.value.toUpperCase().endsWith(c.name)) : undefined;
      const key = (flow.target ?? '').toUpperCase();
      const entry = said.get(key) ?? said.set(key, { target: flow.target, values: new Map(), anchors: [] }).get(key)!;
      entry.values.set(flow.value.toUpperCase(), [code(flow.value), ...(constant ? [text(' ('), code(constant.literal), text(')')] : [])]);
      for (const at of [{ lineStart: flow.row, lineEnd: flow.endRow }, ...(constant ? [constant] : [])]) {
        if (!entry.anchors.some((x) => x.lineStart === at.lineStart)) entry.anchors.push(this.anchor(at));
      }
    }
    for (const { target, values, anchors } of said.values()) {
      const list = [...values.values()].flatMap((v, i) => [...(i === 0 ? [] : [text(i === values.size - 1 ? ' or ' : ', ')]), ...v]);
      sentences.add('value-set', target
        ? [code(target), text(' takes its value from '), ...list, text('.')]
        : [text('The code uses the fixed value '), ...list, text(' here.')], anchors);
    }
  }

  /** Ties each table to the rules standing in it, once every rule has its number. */
  private finishDecisionTables(rules: BusinessRule[]): DecisionTable[] {
    for (const { table, branch } of this.tables) {
      const constants = new Set(table.rows.map((r) => r.constant?.toUpperCase()).filter(Boolean));
      table.ruleIds = rules
        .filter((rule) => rule.parameters.some((p) => p.origin === 'constant'
          ? constants.has((p.subject ?? '').toUpperCase())
          : p.lineStart >= branch.lineStart && p.lineEnd <= branch.lineEnd))
        .map((rule) => rule.id);
    }
    return this.tables.map(({ table }) => table);
  }

  private parameter(candidate: RuleCandidate): RuleParameter {
    return {
      candidateId: candidate.id,
      origin: candidate.origin,
      conditionText: candidate.conditionText,
      valueOffset: candidate.valueOffset,
      subject: candidate.subject,
      subjectKind: candidate.subjectKind,
      operator: candidate.operator,
      literal: candidate.literal,
      values: candidate.values,
      ruleClass: candidate.ruleClass,
      ...(candidate.viaConstant ? { viaConstant: candidate.viaConstant.name } : {}),
      ...(candidate.caveat ? { caveat: candidate.caveat } : {}),
      ...(candidate.currency ? { currency: candidate.currency } : {}),
      ...(candidate.arm?.target ? { gives: { target: candidate.arm.target, value: candidate.arm.value } } : {}),
      ...(candidate.arm?.chain ? { arm: { value: candidate.arm.value, earlier: candidate.arm.chain.earlier, otherwise: candidate.arm.chain.otherwise, last: candidate.arm.chain.last } } : {}),
      ...(candidate.row ? { row: candidate.row } : {}),
      ...(candidate.checkpoint ? { checkpoint: candidate.checkpoint } : {}),
      lineStart: candidate.lineStart,
      lineEnd: candidate.lineEnd,
    };
  }

  private labelOf(group: Occurrence[]): string {
    const first = group.find((o) => o.origin !== 'constant');
    if (!first) {
      const candidate = this.candidates[group[0].members[0]];
      return `${candidate.subject ?? ''} VALUE ${candidate.literal}`;
    }
    if (first.origin !== 'when') return first.conditionText;
    const values = group
      .filter((o) => o.origin === 'when' && o.branch === first.branch)
      .flatMap((o) => o.members.map((m) => this.candidates[m].literal));
    return `CASE ${first.branch?.selector ?? ''}: ${values.join(', ')}`;
  }

  private sourcesOf(group: Occurrence[]): RuleSource[] {
    const out: RuleSource[] = [];
    for (const occurrence of group) {
      const routine = occurrence.container;
      const className = this.index.classContainers
        .filter((c) => c.lineStart <= occurrence.lineStart && c.lineEnd >= occurrence.lineEnd)
        .map((c) => c.name)
        .pop() ?? null;
      const source: RuleSource = {
        program: this.program,
        include: null,
        routine,
        routineKind: routine
          ? containerAt(this.facts.structure.containers, occurrence.lineStart)?.kind ?? null
          : null,
        className,
      };
      if (!out.some((s) => s.routine === source.routine && s.className === source.className)) out.push(source);
    }
    return out;
  }

  /* ---------------- rule or control ---------------- */

  private inLoop(statementIndex: number): boolean {
    return (this.facts.structure.enclosing[statementIndex] ?? []).some((b) => LOOP_KINDS.has(b.kind));
  }

  /** The body of one arm as a statement index range, both ends inclusive. */
  private armBody(branch: Branch, armIndex: number): [number, number] {
    const next = branch.arms[armIndex + 1];
    return [branch.arms[armIndex].headerIndex + 1, (next ? next.headerIndex : branch.closeIndex) - 1];
  }

  /** The first statement directly in the arm that ends the flow. */
  private endIn(branch: Branch, armIndex: number): { statement: AbapStatement; kind: EndKind } | null {
    const [from, to] = this.armBody(branch, armIndex);
    const inLoop = this.inLoop(branch.openIndex);
    for (let i = from; i <= to; i++) {
      const enclosing = this.facts.structure.enclosing[i] ?? [];
      // Directly in this arm: a RETURN inside a nested IF ends the flow only sometimes.
      if (enclosing[enclosing.length - 1]?.openIndex !== branch.openIndex) continue;
      const statement = this.facts.statements[i];
      const kind = endKindOf(statement, inLoop);
      if (kind) return { statement, kind };
    }
    return null;
  }

  private typeOf(occurrence: Occurrence): TypeReading {
    const { branch, armIndex, statement } = occurrence;
    if (occurrence.origin === 'check' && statement) {
      return this.inLoop(statement.index)
        ? { basis: 'skips-iteration', control: false, anchor: statement }
        : { basis: 'check-leaves', control: true, anchor: statement };
    }
    if (occurrence.origin === 'assert') {
      // With a checkpoint group it ends the program only while the group is switched on: no control in every run.
      return { basis: 'assert-ends', control: !this.candidates[occurrence.members[0]].checkpoint, anchor: statement ?? occurrence };
    }
    if (occurrence.origin === 'where') {
      return { basis: 'selects-records', control: false, anchor: occurrence };
    }
    if (occurrence.origin === 'expression') {
      return { basis: 'sets-value', control: false, anchor: occurrence };
    }
    if (occurrence.origin === 'while' && statement) {
      return { basis: 'loop-condition', control: false, anchor: statement };
    }
    if (branch && armIndex !== undefined) {
      const end = this.endIn(branch, armIndex);
      if (end) return { basis: 'ends-flow', control: true, anchor: end.statement, endKind: end.kind };
      const plainElse = branch.kind === 'if' && branch.arms.length === 2 && armIndex === 0
        && branch.arms[1].kind === 'else';
      if (plainElse) {
        const elseEnd = this.endIn(branch, 1);
        if (elseEnd) {
          return { basis: 'else-ends-flow', control: true, anchor: elseEnd.statement, endKind: elseEnd.kind };
        }
      }
      const arm = branch.arms[armIndex];
      return { basis: 'flow-continues', control: false, anchor: arm };
    }
    return { basis: 'flow-continues', control: false, anchor: occurrence };
  }

  /* ---------------- sentences ---------------- */

  private writeDeclarations(sentences: SentenceWriter, declarations: Occurrence[]): void {
    for (const declaration of declarations) {
      const candidate = this.candidates[declaration.members[0]];
      const constant = this.constants.find(
        (c) => c.lineStart === declaration.lineStart && c.written === candidate.subject,
      );
      sentences.add('declaration', [
        code(candidate.subject ?? ''),
        text(' is declared as a constant'),
        ...(constant?.type ? [text(' of type '), code(constant.type)] : []),
        text(' with the value '),
        code(candidate.literal),
        text('.'),
      ], [this.anchor(declaration)]);
    }
  }

  private where(container: string | null): SentencePart[] {
    return container ? [text('In '), code(container), text(', ')] : [text('At program level, ')];
  }

  private writeConditions(
    sentences: SentenceWriter,
    conditions: Occurrence[],
    readings: Array<{ occurrence: Occurrence; reading: TypeReading }>,
  ): void {
    const writtenCases = new Set<Branch>();
    const writtenTests = new Set<string>();

    const readingOf = (o: Occurrence) => readings.find((r) => r.occurrence === o)?.reading;

    for (const occurrence of conditions) {
      if (occurrence.origin === 'when') {
        this.writeCase(sentences, occurrence, conditions, writtenCases);
        this.writeEnds(sentences, [occurrence], readingOf);
        continue;
      }
      const key = occurrence.sameTestKey ?? '';
      if (writtenTests.has(key)) continue;
      writtenTests.add(key);
      const same = conditions.filter((o) => o.sameTestKey === key);
      this.writeTest(sentences, occurrence);
      this.writeRepeated(sentences, same);
      this.writeEnds(sentences, same, readingOf);
    }
  }

  private writeTest(sentences: SentenceWriter, occurrence: Occurrence): void {
    const where = this.where(occurrence.container);
    const at = [this.anchor(occurrence)];
    const condition = code(occurrence.conditionText);
    switch (occurrence.origin) {
      case 'if':
        sentences.add('condition-if', [...where, text('the code tests '), condition, text('.')], at);
        break;
      case 'elseif':
        sentences.add('condition-elseif', [
          ...where, text('if no earlier condition of the same IF holds, the code tests '), condition, text('.'),
        ], at);
        break;
      case 'check':
        if (occurrence.statement && this.inLoop(occurrence.statement.index)) {
          sentences.add('condition-check-loop', [
            ...where, code('CHECK'), text(' '), condition,
            text(' skips the rest of the loop pass unless the test holds.'),
          ], at);
        } else {
          sentences.add('condition-check', [
            ...where, code('CHECK'), text(' '), condition, text(' lets processing go on only if the test holds.'),
          ], at);
        }
        return;
      case 'while':
        sentences.add('condition-while', [...where, text('a loop repeats while '), condition, text(' holds.')], at);
        this.writeLoopBody(sentences, occurrence);
        return;
      case 'assert': {
        const group = this.candidates[occurrence.members[0]].checkpoint;
        sentences.add('condition-assert', [
          ...where, code('ASSERT'), text(' '), condition,
          ...(group === undefined
            ? [text(' lets processing go on only if the test holds. If it does not, the program ends with a runtime error.')]
            : [text(' is checked only while the checkpoint group '), code(group), text(' is switched on.')]),
        ], at);
        return;
      }
      case 'where': {
        const row = this.candidates[occurrence.members[0]].row;
        if (row) {
          sentences.add('condition-row', [
            ...where, text(row.missing === 'exists' ? 'the code asks whether ' : 'the code picks the row of '), code(row.table),
            text(row.missing === 'exists' ? ' has a row for which ' : ' for which '), condition, text(' holds.'),
          ], at);
          return;
        }
        sentences.add('condition-where', [
          ...where, text(`${RECORDS_VERB[occurrence.statement?.keyword.toUpperCase() ?? ''] ?? 'the code reads'} only the records for which `),
          condition, text(' holds.'),
        ], at);
        this.writeRanges(sentences, occurrence);
        return;
      }
      case 'expression': {
        const arm = this.candidates[occurrence.members[0]].arm;
        const raises = arm?.chain && /^THROW\b/i.test(arm.value ?? '');
        sentences.add('condition-expression', [
          ...where, ...(raises ? [] : [arm?.target ? code(arm.target) : text('a value')]),
          ...(raises ? [text('the expression raises an exception where ')] : arm?.value ? [text(' is '), code(arm.value), text(' where ')] : [text(' says whether ')]),
          ...(arm?.chain?.earlier.length && !this.sameField(occurrence) ? [text('no earlier condition of the expression holds and ')] : []),
          condition, text(' holds.'),
        ], at);
        if (arm?.chain?.last && arm.value) {
          sentences.add('expression-otherwise', [
            text(arm.chain.earlier.length ? 'If none of the conditions of the expression holds, ' : 'If it does not hold, '),
            arm.target ? code(arm.target) : text('the value'),
            ...(!arm.chain.otherwise ? [text(' is initial.')] : /^THROW\b/i.test(arm.chain.otherwise) ? [text(' is not set: the expression raises an exception.')] : [text(' is '), code(arm.chain.otherwise), text('.')]),
          ], at);
        }
        return;
      }
      default:
        return;
    }

    const { branch, armIndex } = occurrence;
    if (branch && armIndex !== undefined) {
      const body = this.bodyRange(branch, armIndex);
      if (body) sentences.add('branch-body', [text('If it holds, the code of this branch runs.')], [this.anchor(body)]);
    }
  }

  /** Does this arm ask for one value of the field every earlier arm asks for another value of? Then no earlier arm can hold with it. */
  private sameField(occurrence: Occurrence): boolean {
    const [own, ...more] = occurrence.members.map((m) => this.candidates[m]);
    if (more.length || !own.subject || own.operator !== '=' || own.values.length !== 1) return false;
    const start = `${own.subject} = `.toUpperCase();
    return own.arm?.chain?.earlier.every((e) => e.toUpperCase().startsWith(start) && !/\s(?:AND|OR)\s/i.test(e) && !e.includes(own.literal)) ?? false;
  }

  /** From 3.9.1: the lines that write the fixed values of a range table into it. */
  private writeRanges(sentences: SentenceWriter, occurrence: Occurrence): void {
    for (const range of this.candidates[occurrence.members[0]].ranges ?? []) {
      sentences.add('range-filled', [
        text('The code writes these values into the range table '), code(range.name),
        text(range.onlyUnder === null ? '.' : `, but only under the condition on line ${range.onlyUnder}; while the table is empty, it leaves no record out.`),
      ], range.lines.map((l) => this.anchor(l)));
    }
  }

  private writeCase(
    sentences: SentenceWriter,
    occurrence: Occurrence,
    conditions: Occurrence[],
    written: Set<Branch>,
  ): void {
    const branch = occurrence.branch;
    if (!branch || written.has(branch)) return;
    written.add(branch);
    const arms = conditions.filter((o) => o.origin === 'when' && o.branch === branch);
    const literals = arms.flatMap((o) => o.members.map((m) => this.candidates[m].literal));
    // One arm of several (`armsStandApart`): say which of how many, so the rule
    // does not read as if the CASE knew only this value.
    const apart = arms.length === 1 && armsStandApart(arms[0]);
    sentences.add('condition-case', [
      ...this.where(occurrence.container),
      code('CASE'), text(' '), code(branch.selector ?? ''),
      ...(apart
        ? [text(` has ${branch.arms.length} branches; this one is for `), ...codeList(literals), text('.')]
        : [text(' has a branch of its own for '), ...codeList(literals), text('.')]),
    ], [
      this.anchor(this.facts.statements[branch.openIndex]),
      ...arms.map((o) => this.anchor(o)),
    ]);
    for (const arm of arms) {
      if (arm.armIndex === undefined) continue;
      const body = this.bodyRange(branch, arm.armIndex);
      if (!body) continue;
      sentences.add('case-body', [
        text('For '), ...codeList(arm.members.map((m) => this.candidates[m].literal)),
        text(', the code of this branch runs.'),
      ], [this.anchor(body)]);
    }
  }

  private writeLoopBody(sentences: SentenceWriter, occurrence: Occurrence): void {
    const statement = occurrence.statement;
    if (!statement) return;
    const block = this.facts.structure.blocks.find((b) => b.openIndex === statement.index);
    if (!block || block.closeIndex - block.openIndex < 2) return;
    const first = this.facts.statements[block.openIndex + 1];
    const last = this.facts.statements[block.closeIndex - 1];
    sentences.add('loop-body', [text('While it holds, the body of the loop runs.')], [
      this.anchor({ lineStart: first.lineStart, lineEnd: last.lineEnd }),
    ]);
  }

  private writeRepeated(sentences: SentenceWriter, same: Occurrence[]): void {
    if (same.length < 2) return;
    const names = [...new Set(same.map((o) => o.container))];
    const routines: SentencePart[] = [];
    names.forEach((name, i) => {
      if (i > 0) routines.push(text(i === names.length - 1 ? ' and ' : ', '));
      routines.push(name ? code(name) : text('program level'));
    });
    const copies = same.every((o) => o.container !== null && this.cloneOf.has(o.container))
      && new Set(same.map((o) => this.cloneOf.get(o.container as string))).size === 1;
    const renamed = new Set(same.map((o) => o.conditionText)).size > 1;
    const count = text(String(same.length));
    const anchors = same.map((o) => this.anchor(o));
    if (copies) {
      sentences.add('repeated-copies', [
        text(renamed ? 'The same test, with renamed variables, stands in ' : 'The same test stands in '),
        count, text(' places, in routines the process skeleton reads as copies of one another: '),
        ...routines, text('.'),
      ], anchors);
    } else {
      sentences.add('repeated', [
        text('The same test stands in '), count, text(' places, in '), ...routines, text('.'),
      ], anchors);
    }
  }

  /**
   * One sentence per way the flow ends, anchored at every statement that ends it.
   * `CHECK` gets none: its own sentence already says that it leaves.
   */
  private writeEnds(
    sentences: SentenceWriter,
    occurrences: Occurrence[],
    readingOf: (o: Occurrence) => TypeReading | undefined,
  ): void {
    const ways = new Map<string, { reading: TypeReading; containers: Set<string | null>; anchors: RuleAnchor[] }>();
    for (const occurrence of occurrences) {
      const reading = readingOf(occurrence);
      if (!reading?.control || !reading.endKind) continue;
      const key = `${reading.basis}|${reading.endKind}`;
      const way = ways.get(key) ?? { reading, containers: new Set<string | null>(), anchors: [] };
      way.containers.add(occurrence.container);
      way.anchors.push(this.anchor(reading.anchor));
      ways.set(key, way);
    }
    for (const { reading, containers, anchors } of ways.values()) {
      const negated = reading.basis === 'else-ends-flow';
      const [only] = [...containers];
      const routine = containers.size === 1 && only ? code(only) : text('its routine');
      const phrase: Record<EndKind, SentencePart[]> = {
        return: [text('the code leaves '), routine, text(' here.')],
        exit: [text('the code leaves '), routine, text(' here.')],
        stop: [text('the code stops processing here.')],
        'leave-program': [text('the program ends here.')],
        raise: [text('the code raises an exception here.')],
        'error-message': [text('the code sends an error message here.')],
      };
      sentences.add(negated ? 'else-ends-flow' : 'ends-flow', [
        text(negated ? 'If the test does not hold, ' : 'If the test holds, '),
        ...phrase[reading.endKind as EndKind],
      ], anchors);
    }
  }

  private writeCaveats(sentences: SentenceWriter, members: number[]): void {
    const seen = new Map<string, RuleAnchor[]>();
    const order: Array<{ key: SentenceKey; parts: SentencePart[]; id: string }> = [];
    for (const member of members) {
      const candidate = this.candidates[member];
      const notes: Array<{ key: SentenceKey; parts: SentencePart[] }> = [];
      if (candidate.currency) {
        const { code: currency, by, from } = candidate.currency;
        notes.push({ key: 'currency-stated', parts: by === 'name'
          ? [text('Only the name '), code(from), text(' says that the amount '), code(candidate.literal), text(` is in ${currency}.`)]
          : [text('The same condition asks that '), code(from), text(` is ${currency}; nothing else in the code states the currency of the amount `), code(candidate.literal), text('.')] });
      } else if (candidate.caveat === CURRENCY_CAVEAT && !members.some((m) => this.candidates[m].currency && this.candidates[m].viaConstant?.name.toUpperCase() === candidate.subject?.toUpperCase())) {
        notes.push({ key: 'currency-not-stated', parts: [
          text('The code does not state the currency of the amount '), code(candidate.literal), text('.'),
        ] });
      } else if (candidate.caveat === UNIT_CAVEAT) {
        notes.push({ key: 'unit-not-stated', parts: [
          text('The code does not state the unit of the quantity '), code(candidate.literal), text('.'),
        ] });
      } else if (candidate.caveat && candidate.caveat !== CURRENCY_CAVEAT) {
        notes.push({ key: 'caveat', parts: [text('Not stated in the code: '), text(candidate.caveat), text('.')] });
      }
      // A comparison of two calculations names no value to say it about.
      if (candidate.subject === null && candidate.values.length > 0) {
        notes.push({ key: 'subject-not-named', parts: [
          text('The code compares '), code(candidate.literal), text(' with an expression, not with a named field.'),
        ] });
      }
      for (const note of notes) {
        const id = `${note.key}|${note.parts.map((p) => p.value).join('')}`;
        const anchor = this.anchor(candidate);
        const known = seen.get(id);
        if (known) {
          if (!known.some((a) => a.lineStart === anchor.lineStart)) known.push(anchor);
          continue;
        }
        seen.set(id, [anchor]);
        order.push({ ...note, id });
      }
    }
    for (const note of order) sentences.add(note.key, note.parts, seen.get(note.id) ?? []);
  }

  private bodyRange(branch: Branch, armIndex: number): SourceRange | null {
    const [from, to] = this.armBody(branch, armIndex);
    if (to < from) return null;
    return { lineStart: this.facts.statements[from].lineStart, lineEnd: this.facts.statements[to].lineEnd };
  }

  /* ---------------- process elements ---------------- */

  private element(node: SkeletonNode, relation: ProcessRelation): RuleProcessElement | null {
    if (!node.anchor) return null;
    return {
      nodeId: node.id,
      kind: node.kind,
      label: node.label,
      region: node.region,
      relation,
      lineStart: node.anchor.lineStart,
      lineEnd: node.anchor.lineEnd,
    };
  }

  /**
   * Nodes of `region` whose statement lies strictly between `after` and
   * `before`, in the order a walk over `skeleton.nodes` would meet them.
   *
   * The window is cut out of the region's own nodes, ordered by statement, so
   * the cost follows the size of the answer rather than the size of the source.
   */
  private nodesBetween(region: string, after: number, before: number): SkeletonNode[] {
    const nodes = this.index.nodesOfRegion.get(region);
    if (!nodes) return [];
    let lo = 0;
    let hi = nodes.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (nodes[mid].at <= after) lo = mid + 1;
      else hi = mid;
    }
    const window: Array<{ pos: number; node: SkeletonNode }> = [];
    for (let i = lo; i < nodes.length && nodes[i].at < before; i++) window.push(nodes[i]);
    return window.sort((a, b) => a.pos - b.pos).map((entry) => entry.node);
  }

  private processElementsOf(conditions: Occurrence[]): RuleProcessElement[] {
    const out: RuleProcessElement[] = [];
    const taken = new Set<string>();
    const push = (node: SkeletonNode, relation: ProcessRelation) => {
      if (taken.has(`${node.id}|${relation}`)) return;
      taken.add(`${node.id}|${relation}`);
      const element = this.element(node, relation);
      if (element) out.push(element);
    };

    for (const occurrence of conditions) {
      const { branch, armIndex, statement } = occurrence;
      if (branch && armIndex !== undefined) {
        const gateway = this.index.gatewayOfBranch.get(branch.id);
        if (!gateway) continue;
        push(gateway, 'condition');
        const next = branch.arms[armIndex + 1];
        const before = next ? next.headerIndex : branch.closeIndex;
        for (const node of this.nodesBetween(gateway.region, branch.arms[armIndex].headerIndex, before)) {
          push(node, 'branch');
        }
      } else if (statement && occurrence.origin === 'check') {
        const gateway = this.index.gatewayOfCheck.get(statement.index);
        if (gateway) push(gateway, 'condition');
      } else if (statement && occurrence.origin === 'where') {
        for (const node of this.index.nodesOfStatement.get(statement.index) ?? []) push(node, 'condition');
      } else if (statement && occurrence.origin === 'while') {
        const loop = this.index.loopOfStatement.get(statement.index);
        if (!loop) continue;
        push(loop, 'condition');
        const block = this.facts.structure.blocks.find((b) => b.openIndex === statement.index);
        if (block) {
          for (const node of this.nodesBetween(loop.region, block.openIndex, block.closeIndex)) push(node, 'branch');
        }
      }
    }
    return out.sort((a, b) => a.lineStart - b.lineStart || (a.relation === b.relation ? 0 : a.relation === 'condition' ? -1 : 1));
  }

  private whyNoElement(
    conditions: Occurrence[],
    declarations: Occurrence[],
  ): { reason: NoProcessElementReason; detail: string } {
    const first = conditions[0];
    if (!first) {
      const name = this.candidates[declarations[0]?.members[0] ?? 0]?.subject ?? 'The constant';
      return {
        reason: 'declaration-only',
        detail: `${name} is declared, but no IF, CASE, CHECK or WHILE in this source reads it.`,
      };
    }
    const routine = first.container;
    const locked = this.unreachedAt && conditions.every((c) => this.unreachedAt!(c.lineStart)) ? this.unreachedAt(first.lineStart) : null;
    if (locked && !(routine && this.unreached.has(routine))) {
      return {
        reason: 'unreached',
        detail: locked.kind === 'routine'
          ? `${locked.routine} is not reached from any entry point of this source, so the process skeleton does not draw it.`
          : locked.kind === 'after'
          ? `No run comes here: the program always leaves on line ${locked.line} (${locked.statement}), so the process skeleton does not draw it.`
          : `No run comes here: the condition on line ${locked.line} never lets it${locked.constants.length ? ` (${locked.constants.join(', ')} ${locked.constants.length === 1 ? 'is' : 'are'} fixed in the code)` : ''}, so the process skeleton does not draw it.`,
      };
    }
    if (routine && this.unreached.has(routine)) {
      return {
        reason: 'unreached',
        detail: `${routine} is not reached from any event block in this source, so the process skeleton does not draw it.`,
      };
    }
    if (routine && this.helpers.has(routine)) {
      return {
        reason: 'technical-helper',
        detail: `${routine} has no effect of its own and is folded into its callers, so the process skeleton draws no element inside it.`,
      };
    }
    const kind = containerAt(this.facts.structure.containers, first.lineStart)?.kind;
    return {
      reason: 'not-in-skeleton',
      detail: kind === 'method'
        ? `${routine ?? 'This method'} is a method; the process skeleton draws event blocks and FORMs, not methods.`
        : 'The process skeleton draws no element at this place.',
    };
  }
}

/** Writes a sentence only when it has an anchor. */
class SentenceWriter {
  out: RuleSentence[] = [];

  add(key: SentenceKey, parts: SentencePart[], anchors: RuleAnchor[]): void {
    if (!anchors.length) return;
    this.out.push({ key, text: parts.map((p) => p.value).join(''), parts, anchors });
  }
}
