import type { Block } from '../engine4/blocks';
import type { ParsedSource } from '../engine4/parsed-source';
import type { Statement } from '../engine4/statements';
import { baseName, classScopeKey, lookup, symbols, typeOfPath, type SymbolEntry, type SymbolTable } from '../engine4/symbols';
import type { Token } from '../engine4/tokens';
import { filledRanges, rangeCondition, type FilledRange } from './filled-ranges';
import type { SourceRange } from './statement-reader';
import { engineReads391Apply } from './engine-reads-391-gate';
import { engineReads392Apply } from './engine-reads-392-gate';
import { engineReads393Apply } from './engine-reads-393-gate';
import { engineReads395Apply } from './engine-reads-395-gate';

/**
 * The deciding conditions without a fixed number — engine 5 (3.9.0, ADR-151).
 *
 * `business-rules.ts` finds a rule by its literal: `lv_dev_pct > 5`. A rule needs none: "received above ordered"
 * (`ls_gr-menge > ls_po-menge`), "after the delivery date" (`ls_ekes-eindt < sy-datum`) and "not for a blocked
 * vendor" (`ls_lfa1-sperr IS NOT INITIAL`) decide a case as well, and so does the `WHERE` that says which records
 * are processed at all. This reader names them, one entry per condition, over the statements and symbols of engine 4.
 *
 * **What is technical and stays out**, each for a reason the language gives:
 *
 *   - a test of `sy-subrc` alone, or of a return code: it asks whether the statement before it worked — the rule, if
 *     there is one, stands in that statement;
 *   - every other system field that describes the run of the program (`sy-tabix`, `sy-dbcnt`). The date, the time, the
 *     user, the system and "runs in the background" are facts of the case and count;
 *   - the function code of a button and the attributes of `LOOP AT SCREEN`: how the program is operated;
 *   - whether an internal table, a range, a reference, a field symbol or an optional parameter is there at all;
 *   - counters, lengths and `MOD` — how the program loops, not what it decides;
 *   - an on/off variable of the program itself: it repeats what an earlier condition decided. A selection-screen field
 *     or a parameter of a function module (the user's or the caller's choice) and a field of a record (the data's own
 *     state) are not such a variable;
 *   - a test for zero in front of a division by the same field;
 *   - a constant tested for blank, zero or on (`IF gc_live_probe <> 'X'`): a switch in the code, the same in every run;
 *   - in a `WHERE`, everything that only finds the matching record (`vbeln = ls_vbak-vbeln`), repeats the user's
 *     selection (`werks IN s_werks`), finds the record valid on a day (`datab <= d AND datbi >= d`), skips a blank mark
 *     (`loekz = space`) or asks for the type of a message: a filter decides where it names a fixed value, the date of
 *     the run or a limit.
 *
 * **From engine 3.9.3** three more places decide: an `ASSERT` (the program ends with a runtime error where it does not
 * hold), the selecting condition of a table expression (`itab[ bukrs = 'DE01' belnr = p ]`) that names a fixed value,
 * and every test of an arm of a `COND`, not its first alone. An arm carries the arms before it and what is given where
 * none holds, so its engine case can be computed (`testing-rule-cases.ts`).
 */

export type ConditionOrigin = 'if' | 'elseif' | 'check' | 'where' | 'expression' | 'assert';

/** One test that decides. */
export interface DecidingTest {
  /** What it is about, as written; null for a calculation or a call. */
  subject: string | null;
  /**
   * The comparison, upper-cased: `>`, `IS INITIAL`; empty for a predicate call. A `NOT` before it is resolved into it
   * (`NOT a < b` is `>=`), a list is the equality with each of its values (`IN ( … )` is `=`, `NOT IN` is `<>`), and
   * a `LIKE` pattern is `CP`.
   */
  operator: string;
  /** The fixed values it names, as written — literals, and constants with the row of their declaration; empty where it compares with data. */
  values: Array<{ text: string; declaredAt: number | null }>;
  /** Offset of the first of them in `text`, else of the test itself. */
  at: number;
}

export interface DecidingCondition {
  /** Index in `ParsedSource.statements`. */
  statement: number;
  origin: ConditionOrigin;
  /** The condition as written, white space collapsed. */
  text: string;
  /** For a condition its first deciding test, for a `WHERE` every one of them. Never empty. */
  tests: DecidingTest[];
  /** The arm of a `CASE` that compares with data: `CASE a. WHEN b.` asks what `IF a = b.` asks, and `text` says it so. */
  when?: true;
  /** For one arm of a `COND`, `SWITCH`, `xsdbool` or `boolc`: where the arm stands and what it gives. */
  arm?: {
    row: number;
    endRow: number;
    /** The field the expression is written into, as written, or null. */
    target: string | null;
    /** The value of the arm as written; null for a truth value. */
    value: string | null;
    /** The same for every arm of one expression. */
    expression: string;
    /** From engine 3.9.3: the other arms this one stands among. */
    chain?: ArmChain;
  };
  /** From engine 3.9.3, for the condition in the brackets of a table expression: the table, and what happens without such a row. */
  row?: TableRow;
  /** From engine 3.9.3, for an `ASSERT ID …`: the checkpoint group that switches it on. */
  checkpoint?: string;
  /** From engine 3.9.1: the range tables of a `WHERE` the code fills with fixed values; `text` and `tests` name the values. */
  ranges?: RangeFill[];
}

export interface ArmChain {
  /** The conditions of the arms before this one, as written; only where none of them holds is this one asked. */
  earlier: string[];
  /** What the expression gives where no arm holds, as written; null without an `ELSE`. */
  otherwise: string | null;
  last: boolean;
  /** Every arm and value of the expression in one text: two expressions written alike have the same. */
  signature: string;
}

export interface TableRow {
  table: string;
  missing: 'assign' | 'exists' | 'index' | 'optional' | 'default' | 'error';
}

/** Where a range table gets the fixed values a filter reads. */
export interface RangeFill {
  name: string;
  /** The lines that write its rows. */
  lines: SourceRange[];
  /** The line of the condition every including row is written under; null where the table is always filled. */
  onlyUnder: number | null;
}

export interface Unit {
  text: string;
  up: string;
  kind: 'name' | 'literal' | 'number' | 'other';
  token: Token;
  /** Offset just behind the unit. */
  end: number;
  /** `lt_x[]`: the body of an internal table. */
  body?: boolean;
}

const JOINERS = new Set(['-', '~', '->', '=>']);
const LITERALS = new Set(['textLiteral', 'stringLiteral', 'template']);

export function unitsOf(tokens: readonly Token[]): Unit[] {
  const out: Unit[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    // The host mark of ABAP SQL says where a value comes from, not what it is.
    if (t.text === '@' || t.text === '!') continue;
    if (t.kind === 'word' || t.kind === 'fieldSymbol') {
      let text = t.text;
      while (JOINERS.has(tokens[i + 1]?.text) && !tokens[i + 1].spaceBefore && tokens[i + 2] && !tokens[i + 2].spaceBefore && /^(?:word|fieldSymbol|number)$/.test(tokens[i + 2].kind)) {
        text += tokens[i + 1].text + tokens[i + 2].text;
        i += 2;
      }
      const last = tokens[i];
      const body = tokens[i + 1]?.text === '[' && !tokens[i + 1].spaceBefore && tokens[i + 2]?.text === ']';
      out.push({ text, up: text.toUpperCase(), kind: 'name', token: t, end: last.offset + last.text.length, ...(body ? { body } : {}) });
      if (body) i += 2;
    } else {
      const kind = LITERALS.has(t.kind) ? 'literal' : t.kind === 'number' ? 'number' : 'other';
      out.push({ text: t.text, up: t.text.toUpperCase(), kind, token: t, end: t.offset + t.text.length });
    }
  }
  return out;
}

/** One test of a condition: `a > b`, `x IS INITIAL`, `is_valid( )`. */
interface Test { units: Unit[]; negated: boolean }

const isWord = (u: Unit | undefined, re: RegExp): boolean => !!u && u.kind === 'name' && re.test(u.up);

/** The tests of a condition: cut at `AND`, `OR` and `EQUIV` outside a call's brackets, the grouping brackets and `NOT` taken off. */
function testsOf(units: readonly Unit[]): Test[] {
  const out: Test[] = [];
  let part: Unit[] = [];
  let call = 0;
  let between = false;
  const flush = () => {
    let negated = false;
    const depth = () => part.reduce((d, u) => d + (u.text === '(' ? 1 : u.text === ')' ? -1 : 0), 0);
    for (;;) {
      if (isWord(part[0], /^NOT$/)) { negated = !negated; part = part.slice(1); } 
      else if (part[0]?.text === '(' && depth() > 0) part = part.slice(1);
      else if (part[part.length - 1]?.text === ')' && depth() < 0) part = part.slice(0, -1);
      else break;
    }
    // `( a > b )`: the brackets close around the whole test.
    while (part[0]?.text === '(' && part[part.length - 1]?.text === ')' && closes(part, 0) === part.length - 1) part = part.slice(1, -1);
    if (part.length) out.push({ units: part, negated });
    part = [];
  };
  for (const u of units) {
    if (u.text === '(' && (call > 0 || (part.length > 0 && !u.token.spaceBefore))) call += 1;
    else if (u.text === ')' && call > 0) call -= 1;
    if (call === 0 && isWord(u, /^BETWEEN$/)) between = true;
    if (call === 0 && isWord(u, /^(?:AND|OR|EQUIV)$/)) {
      if (between && u.up === 'AND') between = false;
      else { flush(); continue; }
    }
    part.push(u);
  }
  flush();
  return out;
}

export function closes(units: readonly Unit[], from: number): number {
  let depth = 0;
  for (let i = from; i < units.length; i += 1) {
    if (units[i].text === '(') depth += 1;
    else if (units[i].text === ')' && (depth -= 1) === 0) return i;
  }
  return -1;
}

const COMPARISON = /^(?:=|<>|><|<|>|<=|>=|EQ|NE|LT|GT|LE|GE|CP|NP|CS|NS|CA|NA|CO|CN|LIKE|IN|BETWEEN|IS)$/;
const ORDERING = /^(?:<|>|<=|>=|LT|GT|LE|GE|BETWEEN)$/;

interface Parts { left: Unit[]; op: string; right: Unit[]; negated: boolean }

/** A test cut at its comparison; without one it is a predicate call (`op` empty). */
function partsOf(test: Test): Parts {
  let depth = 0;
  for (let i = 0; i < test.units.length; i += 1) {
    const u = test.units[i];
    if (u.text === '(') depth += 1;
    else if (u.text === ')') depth -= 1;
    if (depth > 0 || i === 0) continue;
    const op = u.up;
    if (!COMPARISON.test(op)) continue;
    let left = test.units.slice(0, i);
    let negated = test.negated;
    if (isWord(left[left.length - 1], /^NOT$/)) { left = left.slice(0, -1); negated = !negated; }
    let right = test.units.slice(i + 1);
    if (op === 'IS' && isWord(right[0], /^NOT$/)) { right = right.slice(1); negated = !negated; }
    if (op === 'IS') return { left, op: `IS ${negated ? 'NOT ' : ''}${right[0]?.up ?? ''}`, right: [], negated };
    return { left, op, right, negated };
  }
  return { left: test.units, op: '', right: [], negated: test.negated };
}

/* ------------------------------------------------------------- what a name is */

/** Facts of the case, not of the program run: the date, the time, the user, the transaction, the system and client, in the background or not. */
const CASE_FACT = /^(?:SY|SYST)-(?:DATUM|DATLO|UZEIT|TIMLO|UNAME|BATCH|SYSID|MANDT|TCODE)$/;
const RUN_DATE = /^(?:SY|SYST)-(?:DATUM|DATLO|UZEIT|TIMLO)$/;
const SYSTEM = /^(?:SY|SYST)-/;
/** Counters, positions, lengths and return codes, by the words of the name's last segment. */
const COUNTING = /(?:^|_)(?:SUBRC|RC|RETCODE|TABIX|INDEX|IDX|COUNTER|COUNT|CNT|LINES|NLINES|LEN|LENGTH|OFFSET|POS|LOOP|ITER)(?:_|$)/;
const COUNTING_CALL = /^(?:LINES|STRLEN|XSTRLEN|NUMOFCHAR|LINE_EXISTS|LINE_INDEX)$/;
const TRUTH = /^(?:ABAP_TRUE|ABAP_FALSE|ABAP_ON|ABAP_OFF|SPACE)$/;
const NOTHING = /^['`](?:X|x|-|\s*)['`]$/;
const ZERO = /^['`]?0+(?:[.,]0+)?['`]?$/;

const lastPart = (name: string): string => name.split(/->|=>|-|~/).pop() ?? name;

export interface Known {
  table: SymbolTable;
  /** Base names the source uses as an internal table (`LOOP AT x`, `READ TABLE x`, `INTO TABLE x`, `x[]`), whatever their type. */
  itabs: Set<string>;
  /** The readings of 3.9.1 (`engine-reads-391-gate.ts`). */
  reads391: boolean;
}

function usedAsTable(list: readonly Statement[]): Set<string> {
  const out = new Set<string>();
  for (const s of list) {
    const u = unitsOf(s.tokens);
    u.forEach((unit, i) => {
      if (unit.kind !== 'name') return;
      const before = u[i - 1]?.up;
      const named = unit.body
        || (before === 'AT' && u[i - 2]?.up === 'LOOP')
        || (before === 'TABLE' && /^(?:READ|INTO|SORT|MODIFY|INSERT|DELETE|APPENDING)$/.test(u[i - 2]?.up ?? ''))
        || (before === 'IN' && u[i - 2]?.up === 'ENTRIES')
        || (i === 1 && s.kind === 'Sort')
        || (before === 'TO' && u[0].up === 'APPEND');
      if (named && !/^(?:TABLE|GROUP|SCREEN)$/.test(unit.up)) out.add(unit.up);
    });
  }
  return out;
}

/** An internal table, a range or a reference: whether it is filled says nothing about the case. */
function isContainer(known: Known, name: string, at: number): boolean {
  if (known.itabs.has(name.toUpperCase())) return true;
  const entry = lookup(known.table, baseName(name), at);
  if (entry?.kind === 'selectOption' || entry?.kind === 'ranges') return !name.includes('-');
  const type = typeOfPath(known.table, name, at);
  if (!type) return false;
  if (type.table || type.kind === 'ref') return true;
  for (const scope of known.table.types.values()) if (type.name && scope.get(type.name)?.type.table) return true;
  return false;
}

/** A plain variable of the program: no record field, no selection-screen field, no constant, no parameter of the screen. */
function isOwnVariable(known: Known, name: string, at: number): boolean {
  if (/[-~]/.test(name.replace(/^ME->/i, ''))) return false;
  const kind = lookup(known.table, name.toUpperCase().replace(/^ME->/, ''), at)?.kind;
  // What the caller of a function module chooses is a choice as much as a field of the selection screen.
  return kind !== 'parameter' && kind !== 'selectOption' && kind !== 'constant' && kind !== 'functionParameter';
}

/** A fixed value a test names: a literal that is neither blank nor zero, or a constant. */
function valued(known: Known, u: Unit, at: number): boolean {
  if (u.kind === 'literal' || u.kind === 'number') return !NOTHING.test(u.text) && !ZERO.test(u.text);
  return u.kind === 'name' && constantOf(known, u.up, at) !== null;
}

const COMMAND_TYPE = /^(?:(?:SY|SYST|SSCRFIELDS)-UCOMM|SYUCOMM|SY_UCOMM|SALV_DE_FUNCTION|UI_FUNC)$/;

/**
 * The screen the user works on: the function code of a button or key (a field typed like `sy-ucomm`), and the
 * attributes of `LOOP AT SCREEN`. Which button does what is how the program is operated, not a rule about a case.
 */
function isScreenField(known: Known, name: string, at: number): boolean {
  const up = name.toUpperCase();
  if (/^SCREEN-/.test(up) || COMMAND_TYPE.test(up)) return true;
  const type = typeOfPath(known.table, up, at);
  return !!type?.name && COMMAND_TYPE.test(type.name);
}

const only = (units: readonly Unit[]): Unit | null => (units.length === 1 ? units[0] : null);

/** Is this test one a business could want to know, or one about how the program runs? */
function decides(known: Known, test: Test, at: number, divided: ReadonlySet<string>): boolean {
  const { left, op, right } = partsOf(test);
  const names = test.units.filter((u) => u.kind === 'name');
  if (!names.length || names.some((u) => (SYSTEM.test(u.up) && !CASE_FACT.test(u.up)) || isScreenField(known, u.up, at))) return false;
  if (names.some((u) => COUNTING_CALL.test(u.up) && test.units[test.units.indexOf(u) + 1]?.text === '(')) return false;
  if (/^IS (?:NOT )?(?:BOUND|ASSIGNED|SUPPLIED|REQUESTED|INSTANCE)$/.test(op)) return false;
  if (test.units.some((u) => u.up === 'MOD')) return false;
  if (!op) return true;
  const l = only(left);
  const r = only(right);
  if ([l, r].some((u) => u?.kind === 'name' && COUNTING.test(lastPart(u.up)))) return false;
  const zero = (u: Unit | null): boolean => !!u && ZERO.test(u.text);
  const blank = (u: Unit | null): boolean => !!u && (TRUTH.test(u.up) || NOTHING.test(u.text));
  // `'X' = lv_flag` asks what `lv_flag = 'X'` asks.
  const [subject, value] = l && r && (blank(l) || zero(l)) ? [r, l] : [l, r];
  if (subject?.kind !== 'name') return true;
  // A constant tested for blank, on or empty (`gc_live_probe <> 'X'`) holds in every run or in none: it decides no case.
  if (constantOf(known, subject.up, at) && (/INITIAL$/.test(op) || blank(value) || zero(value))) return false;
  if (!/INITIAL$/.test(op) && !blank(value) && !zero(value)) return true;
  if (subject.body || isContainer(known, subject.up, at)) return false;
  // A zero tested before a division by the same field keeps the program from failing, no more.
  if (divided.has(subject.up)) return false;
  // Above or below zero is a statement about an amount; empty or not, on or off, about the program's own mark.
  if (!isOwnVariable(known, subject.up, at)) return true;
  if (!zero(value)) return false;
  // From 3.9.1 an amount the program worked out counts when it is asked for zero too (`IF lv_sum <> 0.`): debit and credit differ.
  return ORDERING.test(op) || (known.reads391 && !REPORTED.test(lastPart(subject.up)) && !/^['`]0{8}['`]$/.test(value!.text));
}

/**
 * The names the statements the test guards divide by: the arm of an `IF`, the rest of the block after a `CHECK`. With
 * `wholeRoutine` everything after the test in its routine.
 */
function divisorsAfter(parsed: ParsedSource, s: Statement, wholeRoutine = false): Set<string> {
  const out = new Set<string>();
  const list = parsed.statements;
  const own = parsed.tree.owner[s.index];
  for (let i = s.index + 1; i < list.length; i += 1) {
    if (wholeRoutine) { if (ROUTINE_EDGE.test(list[i].kind)) break; }
    else if (/^(?:EndIf|ElseIf|Else)$/.test(list[i].kind) && parsed.tree.owner[i] === own) break;
    if (s.kind === 'Check' && /^(?:EndForm|EndMethod|EndFunction|EndModule|EndLoop|EndSelect|Form)$/.test(list[i].kind)) break;
    if (s.kind === 'Check' && !wholeRoutine && i > s.index + 12) break;
    const units = unitsOf(list[i].tokens);
    units.forEach((u, k) => {
      if ((u.text === '/' || u.up === 'DIV' || u.up === '/=') && units[k + 1]) out.add(units[units[k + 1].text === '(' ? k + 2 : k + 1].up);
    });
  }
  return out;
}

const ROUTINE_EDGE = /^(?:Form|EndForm|Method|EndMethod|Function|EndFunction|Module|EndModule)$/;

/** A return code or a message of SAP: what a call reported, not a value somebody decided. */
const REPORTED = /(?:^|_)(?:SUBRC|RC|RETCO|RETCODE|RETURN_CODE|MSG|MSGID|MSGNO|MSGTY|MSGTYP|MSGV\d|SIGN|OPTION)$/;

/**
 * Does the branch of this test give a field a fixed value written in the code (3.9.1)? Then the test decides that
 * value, whatever it asks itself: `IF sy-subrc <> 0. lv_limit = 150.`, `IF gv_plant IS INITIAL. gv_plant = '1000'.`
 */
function settles(parsed: ParsedSource, known: Known, s: Statement): boolean {
  const block = parsed.tree.blocks[parsed.tree.owner[s.index]];
  const own = block?.branches.find((b) => b.head === s.index);
  if (!own) return false;
  const others = block.branches.filter((b) => b !== own);
  const arms = [own, ...(others.length === 1 && others[0].head !== null && parsed.statements[others[0].head].kind === 'Else' ? others : [])];
  return arms.some((arm) => arm.children.some((node) => {
    if (node.type !== 'statement') return false;
    const given = assignmentOf(parsed.statements[node.index]);
    const value = given && only(given.right);
    if (!given || !value || !valued(known, value, node.index)) return false;
    return !REPORTED.test(lastPart(given.target.up)) && !COUNTING.test(lastPart(given.target.up)) && !SYSTEM.test(given.target.up)
      && !isScreenField(known, given.target.up, node.index);
  }));
}

/** Does the statement after the test put the plain 1 into the tested field, which the routine then divides by? */
function raisedToOne(parsed: ParsedSource, s: Statement, name: string): boolean {
  const given = parsed.statements[s.index + 1] && assignmentOf(parsed.statements[s.index + 1]);
  return !!given && given.target.up === name && /^['`]?1(?:[.,]0+)?['`]?$/.test(only(given.right)?.text ?? '')
    && divisorsAfter(parsed, s, true).has(name);
}

/** `sy-subrc` read right after a `SELECT`: whether the record exists — a fact of the case, unlike the result of a call. */
function asksForRecord(parsed: ParsedSource, s: Statement): boolean {
  return /^(?:Select|EndSelect)$/.test(parsed.statements[s.index - 1]?.kind ?? '');
}

/** The first test of a condition that decides a value given in its branch, though none decides on its own (3.9.1). */
/** A `SELECT` on a table of the customer's own namespace. */
const OWN_TABLE = /\bFROM\s+(?:[ZY]|\/\w+\/)/i;

/**
 * From engine 3.9.2: the program goes on only for a case whose record exists, or only for one whose record does not.
 * That is a rule where a `CHECK` asks it, and where the record is an entry the customer keeps in a table of its own (a
 * release, an exception, a setting). An `IF` on a record of SAP's own tables mostly tests the input and stays out; so
 * does a `CHECK` on the way from one record to the next (`CHECK sy-subrc = 0. SELECT SINGLE …`), where the last record
 * of the way is the one asked for, and a test that guards a division.
 */
function recordAsked(parsed: ParsedSource, s: Statement, tests: readonly Test[], divided: ReadonlySet<string>): Test | undefined {
  if (!/^(?:Check|If)$/.test(s.kind) || !asksForRecord(parsed, s)) return undefined;
  const read = parsed.source.slice(parsed.statements[s.index - 1].tokens[0].offset, s.tokens[0].offset);
  if (!/^SELECT\s+SINGLE\b/i.test(read)) return undefined;
  if (!OWN_TABLE.test(read) && (s.kind === 'If' || parsed.statements[s.index + 1]?.kind === 'Select')) return undefined;
  if (tests.some((t) => t.units.some((u) => divided.has(u.up)))) return undefined;
  return tests.find((t) => t.units.some((u) => /^(?:SY|SYST)-SUBRC$/.test(u.up)));
}

/** From engine 3.9.5: `IF line_exists( gt_released[ matnr = ls_item-matnr ] )` — whether the case is in a list the program keeps. */
const asksForRow = (test: Test): boolean => test.units[0]?.up === 'LINE_EXISTS' && test.units[1]?.text === '(' && test.units.some((u) => u.text === '=');

/** From engine 3.9.5: `sy-subrc = 1` right behind a lock request is SAP's answer that another user works on the object. */
function lockedByOther(parsed: ParsedSource, s: Statement, test: Test): boolean {
  const call = parsed.statements[s.index - 1];
  const { left, op, right } = partsOf(test);
  return call?.kind === 'CallFunction' && /^['`]ENQUEUE_/i.test(call.tokens[2]?.text ?? '')
    && /^(?:SY|SYST)-SUBRC$/.test(only(left)?.up ?? '') && /^(?:=|EQ)$/.test(op) && only(right)?.text === '1';
}

/** `nmin( val1 = a val2 = 100 )` and `nmax( … )` with two values: the name of the function and what it compares. */
function boundsOf(units: readonly Unit[]): Array<{ at: number; least: boolean; values: [Unit[], Unit[]] }> {
  return units.flatMap((u, i) => {
    if (!/^N(?:MIN|MAX)$/.test(u.up) || units[i + 1]?.text !== '(') return [];
    const end = closes(units, i + 1);
    const own = (name: string) => units.findIndex((x, k) => k > i + 1 && k < end && x.up === name && units[k + 1]?.text === '=' && balanced(units.slice(i + 2, k)));
    const second = own('VAL2');
    if (end < 0 || second < 0 || units[i + 2]?.up !== 'VAL1' || units[i + 3]?.text !== '=' || own('VAL3') > 0) return [];
    const values: [Unit[], Unit[]] = [units.slice(i + 4, second), units.slice(second + 2, end)];
    return values.every((v) => v.length > 0) ? [{ at: i, least: u.up === 'NMIN', values }] : [];
  });
}

function settling(parsed: ParsedSource, known: Known, s: Statement, tests: readonly Test[], divided: ReadonlySet<string>): Test | undefined {
  if (!settles(parsed, known, s)) return undefined;
  return tests.find((test) => {
    const names = test.units.filter((u) => u.kind === 'name');
    // `IF lv_days = 0. lv_days = 1.` keeps the program from dividing by zero.
    if (names.some((u) => raisedToOne(parsed, s, u.up))) return false;
    if (names.some((u) => isScreenField(known, u.up, s.index) || divided.has(u.up))) return false;
    if (names.some((u) => /^(?:SY|SYST)-SUBRC$/.test(u.up))) return asksForRecord(parsed, s);
    const { left, op } = partsOf(test);
    const subject = only(left);
    if (names.some((u) => SYSTEM.test(u.up) && !/-DBCNT$/.test(u.up))) return false;
    if (/^IS (?:NOT )?(?:BOUND|ASSIGNED|SUPPLIED|REQUESTED|INSTANCE)$/.test(op)) return false;
    return !(subject?.kind === 'name' && (subject.body || isContainer(known, subject.up, s.index) || constantOf(known, subject.up, s.index)
      || /(?:^|_)(?:SUBRC|RC|RETCODE)$/.test(lastPart(subject.up))));
  });
}

const LIST_OUTPUT = /^(?:Write|Format|Skip|Uline|NewLine|NewPage|Position|Hide)$/;

/**
 * Does the test only say how a list looks, or where a click leads (3.9.1)? An on/off mark whose branches do nothing but
 * write to the list (`IF p_test = 'X'. WRITE 'Test run'.`) repeats what was decided before; a branch that hands over a
 * key and calls the display (`SET PARAMETER ID … . CALL TRANSACTION … .`) is how the program is operated.
 */
function onlyShows(parsed: ParsedSource, s: Statement, tests: readonly Test[]): boolean {
  const block = parsed.tree.blocks[parsed.tree.owner[s.index]];
  const kindsOf = (b: Block['branches'][number]) => parsed.statements.slice((b.head ?? b.first - 1) + 1, b.last + 1).map((x) => x.kind).filter((k) => k !== 'EndIf' && k !== 'EndCase');
  const own = block?.branches.find((b) => b.head === s.index);
  if (!own) return false;
  const steps = kindsOf(own);
  if (steps.includes('SetParameter') && steps.includes('CallTransaction') && steps.every((k) => k === 'SetParameter' || k === 'CallTransaction')) return true;
  const mark = tests.length > 0 && tests.every((test) => {
    const { op, right } = partsOf(test);
    return /^(?:=|<>|EQ|NE)$/.test(op) && /^(?:['`]X['`]|ABAP_TRUE|ABAP_FALSE)$/i.test(only(right)?.text ?? '');
  });
  const all = block.branches.flatMap(kindsOf);
  return mark && all.length > 0 && all.every((k) => LIST_OUTPUT.test(k) || k === 'If' || k === 'ElseIf' || k === 'Else');
}

/**
 * From engine 3.9.5: a branch that only says how a value is shown — every arm of a `CASE` on a status sets its colour
 * (`FORMAT COLOR …`) and nothing else; an `IF` that marks an amount over a limit states that limit and stays a rule — or that only takes the sign off an amount (`IF lv_diff < 0. lv_diff = - lv_diff. ENDIF.`).
 */
function onlyFormats(parsed: ParsedSource, s: Statement): boolean {
  const block = parsed.tree.blocks[parsed.tree.owner[s.index]];
  if (!block?.branches.length || !/^(?:If|ElseIf|When)$/.test(s.kind)) return false;
  const inside = block.branches.flatMap((b) => parsed.statements.slice((b.head ?? b.first - 1) + 1, b.last + 1)).filter((x) => !/^(?:When|Else|EndIf|EndCase)$/.test(x.kind));
  if (!inside.length) return false;
  if (s.kind === 'When' && inside.every((x) => x.kind === 'Format')) return true;
  const given = s.kind === 'If' && inside.length === 1 ? assignmentOf(inside[0]) : null;
  const asked = given ? /^IF(\S+?)(?:<|LT)0$/.exec(bare(parsed.source.slice(s.tokens[0].offset, s.tokens[s.tokens.length - 1].offset + s.tokens[s.tokens.length - 1].text.length)).replace(/\.$/, ''))?.[1] : undefined;
  if (!given || !asked || given.target.up !== asked) return false;
  const right = given.right.map((u) => u.up).join('');
  return [`-${asked}`, `0-${asked}`, `${asked}*-1`, `-1*${asked}`, `${asked}*(-1)`, `ABS(${asked})`].includes(right);
}

/** The end of a `WHERE`: the next clause of the statement. */
const CLAUSE = /^(?:ORDER|GROUP|INTO|APPENDING|HAVING|UNION|INTERSECT|EXCEPT|BYPASSING|UP|OFFSET|CLIENT|ASSIGNING|REFERENCE|FROM|SET)$/;

function whereUnits(units: readonly Unit[], reads391: boolean): Unit[] | null {
  const from = units.findIndex((u) => u.kind === 'name' && u.up === 'WHERE');
  if (from < 0) return null;
  // `FOR x IN lt WHERE ( … ) LET …`: in an expression the condition is the bracket (3.9.1).
  const bracket = reads391 && units.slice(0, from).some((u) => u.up === 'FOR' && u.kind === 'name') && units[from + 1]?.text === '(' ? closes(units, from + 1) : -1;
  if (bracket > from + 2 && !isWord(units[bracket + 1], /^(?:AND|OR|EQUIV)$/)) return units.slice(from + 2, bracket);
  let depth = 0;
  for (let i = from + 1; i < units.length; i += 1) {
    if (units[i].text === '(') depth += 1;
    else if (units[i].text === ')') { depth -= 1; if (depth < 0) return units.slice(from + 1, i); }
    else if (depth === 0 && units[i].kind === 'name' && CLAUSE.test(units[i].up)) return units.slice(from + 1, i);
  }
  return units.slice(from + 1);
}

/**
 * The tests of a `WHERE` that decide which records are processed, rather than find the matching one: a column against
 * a fixed value or a limit. A blank mark (`loekz = space`) reads what is not deleted or closed and names no value;
 * `datab <= d AND datbi >= d` finds the record valid on a day; a message type says whether a call worked. From 3.9.2
 * (`ownPeriod`) that period decides where the table is the customer's own: a rate, a limit, an exception counts from a day
 * to a day.
 */
function filtersOf(known: Known, tests: readonly Test[], at: number, filled: (test: Test) => boolean = () => false, marksCount = false, ownPeriod = false): Test[] {
  const parts = tests.map(partsOf);
  const fixed = (u: Unit): boolean => u.kind === 'literal' || u.kind === 'number' || RUN_DATE.test(u.up)
    || (u.kind === 'name' && constantOf(known, u.up, at) !== null);
  const written = (units: readonly Unit[]): string => units.map((u) => u.up).join(' ');
  const upTo = new Set(parts.filter((p) => /^(?:<|<=|LT|LE)$/.test(p.op)).map((p) => written(p.right)));
  const from = new Set(parts.filter((p) => /^(?:>|>=|GT|GE)$/.test(p.op)).map((p) => written(p.right)));
  return tests.filter((_, i) => {
    const { left, op, right } = parts[i];
    if (only(left)?.kind !== 'name') return false;
    if (/^(?:TYPE|MSGTY|MSGTYP)$/.test(lastPart(left[0].up)) && right.every((u) => /^['`][AEISWX]+['`]$/i.test(u.text))) return false;
    if (filled(tests[i])) return true;
    if (op === 'BETWEEN') return true;
    if (ORDERING.test(op) && ownPeriod && /^(?:<|<=|LT|LE)$/.test(op)) return true;
    if (ORDERING.test(op)) return !(upTo.has(written(right)) && from.has(written(right)));
    if (op === 'IN') return right[0]?.text === '(' && right.some(fixed) && !right.some((u) => u.up === 'SELECT');
    const value = only(right);
    // `land1 = i_land1 OR land1 = space` falls back to the general entry; the blank is no mark there.
    if (marksCount && value && (NOTHING.test(value.text) || TRUTH.test(value.up))) return parts.filter((p) => written(p.left) === written(left)).length === 1;
    return !!value && fixed(value) && !NOTHING.test(value.text);
  });
}

/**
 * A database read that collects the records to work on (3.9.1): into an internal table or record by record in a loop.
 * There a blank or set mark (`loekz = space`, `active = 'X'`) says which records are processed at all. A single record,
 * a total and the records that belong to a list already read are looked up, not collected.
 */
function collectsRecords(s: Statement, units: readonly Unit[]): boolean {
  if (s.kind !== 'SelectLoop' && s.kind !== 'Select') return false;
  const has = (re: RegExp) => units.some((u) => u.kind === 'name' && re.test(u.up));
  const upTo = units.findIndex((u, i) => u.up === 'UP' && units[i + 1]?.up === 'TO');
  if (has(/^(?:SINGLE|ENTRIES)$/) || (upTo >= 0 && units[upTo + 2]?.text === '1') || units.some((u, i) => /^(?:COUNT|SUM|MAX|MIN|AVG)$/.test(u.up) && units[i + 1]?.text === '(')) return false;
  return s.kind === 'SelectLoop' || units.some((u, i) => u.up === 'TABLE' && /^(?:INTO|APPENDING|OF)$/.test(units[i - 1]?.up ?? ''));
}

const textOf = (units: readonly Unit[], source: string): string =>
  source.slice(units[0].token.offset, units[units.length - 1].end).replace(/\s+/g, ' ');

const OPPOSITE: Readonly<Record<string, string>> = {
  '=': '<>', '<>': '=', '<': '>=', '>=': '<', '>': '<=', '<=': '>', CP: 'NP', NP: 'CP', CS: 'NS', NS: 'CS', CA: 'NA', NA: 'CA', CO: 'CN', CN: 'CO',
};
const SPELLED: Readonly<Record<string, string>> = { EQ: '=', NE: '<>', '><': '<>', LT: '<', LE: '<=', GT: '>', GE: '>=', IN: '=', LIKE: 'CP' };

function comparisonOf(op: string, negated: boolean): string {
  const plain = SPELLED[op] ?? op;
  return negated ? OPPOSITE[plain] ?? `NOT ${plain}`.trim() : plain;
}

/* ------------------------------------------------ values that reach a condition */

/**
 * A fixed value and the conditions it belongs to: `lv_limit = gc_limit_ch`, then `IF ls_item-netwr > lv_limit` — the
 * limit is the constant's value, the condition only names the field. Or the condition it is used under:
 * `IF kna1-land1 = 'CH'. lv_form = gc_form_ch.` — there the value is the consequence.
 */
export interface ValueFlow {
  /** The field the value is put into, as written; null where a statement only uses the constant (a call, a condition). */
  target: string | null;
  /** The constant or the literal, as written. */
  value: string;
  /** For a constant the row of its declaration; null for a literal. */
  declaredAt: number | null;
  /** The statement that uses the value. */
  row: number;
  endRow: number;
  /** The rows of the conditions that read the value, in source order. */
  readers: number[];
  /** The rows of the branch headers the statement stands under, innermost first; an `ELSE` gives the header before it, a `COND` its arms. */
  under: number[];
  /** From engine 3.9.3: the condition of the arm of a `COND` or `SWITCH` the value stands in (the last arm for its `ELSE`). */
  arm?: string;
}

/** The declaration of the constant a name stands for: `gc_limit`, or `gc_level-team` of a constant structure; else null. */
export function constantOf(known: Known, name: string, at: number): SymbolEntry | null {
  // `lcl_cockpit=>gc_max_days`: the constant that class declares (3.9.1).
  const ofClass = known.reads391 ? /^([^=~>-]+)=>([^=~>-]+)$/.exec(name.toUpperCase()) : null;
  if (ofClass) {
    const declared = known.table.byScope.get(classScopeKey(ofClass[1]))?.get(ofClass[2]);
    return declared?.kind === 'constant' ? declared : null;
  }
  const entry = lookup(known.table, baseName(name), at);
  if (entry?.kind !== 'constant') return null;
  if (!name.includes('-') || name.startsWith('ME->')) return entry;
  const component = lookup(known.table, lastPart(name), at);
  return component?.kind === 'constant' ? component : null;
}

/** What an assignment writes to and the units of its right side; null for any other statement. */
export function assignmentOf(s: Statement): { target: Unit; right: Unit[] } | null {
  const u = unitsOf(s.tokens);
  if (s.kind === 'Move') {
    const to = u.findIndex((x) => x.up === 'TO');
    return to > 1 && u[to + 1]?.kind === 'name' ? { target: u[to + 1], right: u.slice(1, to) } : null;
  }
  if (s.kind !== 'Assignment') return null;
  const inline = /^(?:DATA|FINAL)$/.test(u[0].up) && u[1]?.text === '(' && u[3]?.text === ')';
  const target = inline ? u[2] : u[0];
  const op = u.findIndex((x) => /^(?:=|\+=|-=|\*=|\/=)$/.test(x.text));
  return target?.kind === 'name' && op > 0 ? { target, right: u.slice(op + 1) } : null;
}

/** Section and position of every actual parameter of a `PERFORM`. */
function actualsOf(units: readonly Unit[]): Map<string, Unit[]> {
  const out = new Map<string, Unit[]>();
  let section = '';
  for (const u of units.slice(2)) {
    if (u.kind === 'name' && /^(?:TABLES|USING|CHANGING)$/.test(u.up)) { section = u.up; continue; }
    if (section && u.kind !== 'other') out.set(section, [...(out.get(section) ?? []), u]);
  }
  return out;
}

function valueFlows(parsed: ParsedSource, known: Known, reads393 = false): ValueFlow[] {
  const list = parsed.statements;
  // One key per data object: a local field of one routine is not the field of the same name in another.
  const keyOf = (name: string, at: number): string => `${lookup(known.table, baseName(name), at)?.scope ?? 'global'}|${name.toUpperCase().replace(/^ME->/, '')}`;
  const readers = new Map<string, number[]>();
  /** Per field, the fields worked out from it: `lv_limit = lv_expected * lv_tol / 100` carries the tolerance on. */
  const carried = new Map<string, Array<{ name: string; at: number }>>();
  const performs = new Map<string, Statement[]>();
  for (const s of list) {
    if (s.context !== 'abap') continue;
    const units = unitsOf(s.tokens);
    if (s.kind === 'Perform' && units[1]) performs.set(units[1].up, [...(performs.get(units[1].up) ?? []), s]);
    const assigned = assignmentOf(s);
    for (const u of assigned?.right ?? []) {
      if (u.kind !== 'name') continue;
      const key = keyOf(u.up, s.index);
      carried.set(key, [...(carried.get(key) ?? []), { name: assigned!.target.up, at: s.index }]);
    }
    const condition = /^(?:If|ElseIf|Check|While|When)$/.test(s.kind) ? units.slice(1) : whereUnits(units, known.reads391);
    for (const u of condition ?? []) {
      if (u.kind !== 'name') continue;
      const key = keyOf(u.up, s.index);
      const rows = readers.get(key) ?? readers.set(key, []).get(key)!;
      if (rows[rows.length - 1] !== s.start.row) rows.push(s.start.row);
    }
  }
  /**
   * The conditions that read the field — or, where none does, those that read what is worked out from it or the field
   * the callers of the routine receive it in (`PERFORM … CHANGING`).
   */
  const readersOf = (name: string, at: number, hops = 3): number[] => {
    const key = keyOf(name, at);
    const own = readers.get(key) ?? [];
    if (own.length || hops === 0) return own;
    const further = (carried.get(key) ?? []).flatMap((next) => readersOf(next.name, next.at, hops - 1));
    if (further.length) return further;
    const entry = lookup(known.table, name.toUpperCase(), at);
    if (entry?.kind !== 'formParameter') return own;
    const form = known.table.scopes.get(entry.scope)?.name ?? '';
    return (performs.get(form) ?? []).flatMap((site) => {
      const actual = actualsOf(unitsOf(site.tokens)).get(entry.section ?? '')?.[entry.position ?? -1];
      return actual?.kind === 'name' ? readersOf(actual.up, site.index, hops - 1) : [];
    });
  };
  const out: ValueFlow[] = [];
  for (const s of list) {
    if (s.context !== 'abap' || s.kind === 'Constants') continue;
    const units = unitsOf(s.tokens);
    const assignment = assignmentOf(s);
    const right = assignment?.right ?? units;
    const constants = right.flatMap((u, i) => {
      // `round( val = lv_x dec = c_dec )`: how a number is written, not a value the field takes.
      const digits = right[i - 1]?.up === '=' && /^(?:DEC|PREC)$/.test(right[i - 2]?.up ?? '');
      const entry = u.kind === 'name' && !digits ? constantOf(known, u.up, s.index) : null;
      return entry && entry.statement !== s.index ? [{ value: u.text, declaredAt: entry.row, unit: u }] : [];
    });
    const literal = assignment && !constants.length ? only(right) : null;
    const values: Array<{ value: string; declaredAt: number | null; unit?: Unit }> = literal && literal.kind !== 'name' && valued(known, literal, s.index)
      ? [{ value: literal.text, declaredAt: null }]
      : constants;
    if (!values.length) continue;
    const isCondition = /^(?:If|ElseIf|Check|While|When)$/.test(s.kind) || whereUnits(units, known.reads391) !== null;
    const all = expressionsOf(units);
    const armRows = all.flat().flatMap((arm) => arm.condition[0]?.token.row ?? []);
    // From 3.9.3 a constant belongs to the arm it is the value of, not to the first arm of the statement.
    const armOf = (u: Unit | undefined): Arm | undefined => {
      if (!reads393 || !u) return undefined;
      const holding = (part: readonly Unit[] | null | undefined) => !!part?.some((x) => x.token.offset === u.token.offset);
      // The innermost expression comes last.
      return [...all].reverse().flatMap((arms) => arms.find((a) => holding(a.value)) ?? (holding(arms[arms.length - 1].otherwise) ? [arms[arms.length - 1]] : []))[0];
    };
    const reading = assignment ? readersOf(assignment.target.up, s.index) : isCondition ? [s.start.row] : [];
    out.push(...values.map(({ unit, ...v }) => {
      const arm = armOf(unit);
      const target = assignment ? (arm ? targetOf(assignment, units, arm.at) : assignment.target.text) : null;
      const readBy = arm && target && target !== assignment?.target.text ? readersOf(target.toUpperCase(), s.index) : reading;
      return {
      target,
      ...v,
      row: s.start.row,
      endRow: s.end.row,
      readers: [...new Set(readBy)].sort((a, b) => a - b),
      under: [...(arm ? [arm.condition[0].token.row] : armRows), ...headersAround(parsed, s.index)],
      ...(arm ? { arm: armText(arm, parsed.source) } : {}),
      };
    }));
  }
  return out;
}

/** The rows of the `IF`, `ELSEIF` and `WHEN` a statement stands under, innermost first. */
function headersAround(parsed: ParsedSource, at: number): number[] {
  const out: number[] = [];
  for (let b: Block | null = parsed.tree.blocks[parsed.tree.owner[at]] ?? null; b; b = b.parent) {
    if (b.kind !== 'if' && b.kind !== 'case') continue;
    const headers = b.branches.map((x) => x.head).filter((h): h is number => h !== null && h < at);
    // An `ELSE` states no condition: the test before it is the one that sent the case there.
    const stated = headers.filter((h) => /^(?:If|ElseIf|When)$/.test(parsed.statements[h].kind));
    if (stated.length) out.push(parsed.statements[Math.max(...stated)].start.row);
  }
  return out;
}

/** `operand` for a `SWITCH`: the field every arm compares with its values. */
interface Arm {
  condition: Unit[];
  value: Unit[] | null;
  operand?: Unit[];
  /** What the `ELSE` of the expression gives; null without one. The same for every arm. */
  otherwise?: Unit[] | null;
  /** Where the expression begins among the units of its statement. */
  at: number;
}

/** The arms of every `COND`, `SWITCH`, `xsdbool` and `boolc` in a statement: the condition of each and the value it gives. */
function expressionsOf(units: readonly Unit[]): Arm[][] {
  const out: Arm[][] = [];
  units.forEach((u, i) => {
    if (u.kind !== 'name') return;
    if (/^(?:XSDBOOL|BOOLC)$/.test(u.up) && units[i + 1]?.text === '(') {
      const end = closes(units, i + 1);
      if (end > i + 2) out.push([{ condition: units.slice(i + 2, end), value: null, at: i }]);
      return;
    }
    if (!/^(?:COND|SWITCH)$/.test(u.up)) return;
    const open = i + 2;
    if (units[open]?.text !== '(') return;
    const end = closes(units, open);
    const arms: Arm[] = [];
    let depth = 0;
    let when = -1;
    let then = -1;
    let otherwise: Unit[] | null = null;
    const first = units.findIndex((x, k) => k > open && x.up === 'WHEN');
    const operand = u.up === 'SWITCH' && first > open ? units.slice(open + 1, first) : [];
    const flush = (to: number) => {
      if (when > 0 && then > when) arms.push({ condition: units.slice(when + 1, then), value: units.slice(then + 1, to), at: i });
      when = -1;
      then = -1;
    };
    for (let k = open + 1; k < end; k += 1) {
      if (units[k].text === '(') depth += 1;
      else if (units[k].text === ')') depth -= 1;
      if (depth > 0 || units[k].kind !== 'name') continue;
      if (units[k].up === 'WHEN') { flush(k); when = k; }
      else if (units[k].up === 'THEN') then = k;
      else if (units[k].up === 'ELSE') { flush(k); otherwise = units.slice(k + 1, end); }
    }
    flush(end);
    out.push(arms.map((arm) => ({ ...arm, otherwise, ...(operand.length ? { operand } : {}) })));
  });
  return out.filter((arms) => arms.length > 0);
}

/** The condition of an arm as one text; an arm of a `SWITCH` as the comparisons it makes. */
function armText(arm: Arm, source: string): string {
  if (!arm.operand) return textOf(arm.condition, source);
  const values: Unit[][] = [[]];
  for (const u of arm.condition) {
    if (isWord(u, /^OR$/)) values.push([]);
    else values[values.length - 1].push(u);
  }
  const subject = textOf(arm.operand, source);
  return values.filter((v) => v.length).map((v) => `${subject} = ${textOf(v, source)}`).join(' OR ');
}

/** The bracket around a unit: where it opens, or -1. */
function bracketAround(units: readonly Unit[], at: number): number {
  let depth = 0;
  for (let i = at - 1; i >= 0; i -= 1) {
    if (units[i].text === ')') depth += 1;
    else if (units[i].text === '(' && (depth -= 1) < 0) return i;
  }
  return -1;
}

/**
 * The field an expression is written into (3.9.3): `gs_item = VALUE #( … rate = COND #( … ) )` fills `gs_item-rate`. Null
 * where the value is handed to a call: `lv_ok = check( iv_flag = xsdbool( … ) )` puts nothing of it into `lv_ok`.
 */
function targetOf(assignment: { target: Unit }, units: readonly Unit[], at: number): string | null {
  const open = bracketAround(units, at);
  if (open < 0 || units[at - 1]?.text !== '=' || units[at - 2]?.kind !== 'name') return assignment.target.text;
  const component = units[at - 2].text;
  if (units[open - 2]?.up === 'VALUE') return bracketAround(units, open) < 0 ? `${assignment.target.text}-${component}` : component;
  // `( a = COND #( … ) )`: a row of the table a VALUE builds.
  return units[open - 1] && /^(?:\(|\))$/.test(units[open - 1].text) ? component : null;
}

/** The selecting conditions of the table expressions of a statement (3.9.3): `itab[ a = 'X' b = c ]`; an access by index has none. */
function tableReads(s: Statement, units: readonly Unit[]): Array<{ row: TableRow; tests: Test[] }> {
  const out: Array<{ row: TableRow; tests: Test[] }> = [];
  units.forEach((u, i) => {
    const table = units[i - 1];
    if (u.text !== '[' || table?.kind !== 'name' || u.token.spaceBefore) return;
    let end = -1;
    for (let k = i, depth = 0; k < units.length; k += 1) {
      if (units[k].text === '[') depth += 1;
      else if (units[k].text === ']' && (depth -= 1) === 0) { end = k; break; }
    }
    if (end < 0) return;
    const inside = units.slice(i + 1, end);
    const starts: number[] = [];
    inside.forEach((x, k) => {
      if (k > 0 && x.text === '=' && inside[k - 1].kind === 'name' && balanced(inside.slice(0, k))) starts.push(k - 1);
    });
    // `KEY name`, `KEY name COMPONENTS` before the first pair; anything else is an index or a work area.
    const lead = inside.slice(0, starts[0] ?? 0);
    if (!starts.length || (lead.length > 0 && !isWord(lead[0], /^KEY$/))) return;
    const tests = starts.map((from, k) => ({ units: inside.slice(from, starts[k + 1] ?? inside.length), negated: false }));
    out.push({ row: { table: table.text, missing: missingRow(s, units, i - 1, end) }, tests });
  });
  return out;
}

const balanced = (units: readonly Unit[]): boolean => units.reduce((d, u) => d + (/^[([]$/.test(u.text) ? 1 : /^[)\]]$/.test(u.text) ? -1 : 0), 0) === 0;

/** What ABAP does when the table has no such row. */
function missingRow(s: Statement, units: readonly Unit[], at: number, end: number): TableRow['missing'] {
  if (s.kind === 'Assign' && at === 1) return 'assign';
  const open = bracketAround(units, at);
  const call = open > 0 ? units[open - 1].up : '';
  if (call === 'LINE_EXISTS' && open === at - 1) return 'exists';
  if (call === 'LINE_INDEX' && open === at - 1) return 'index';
  if (open > 1 && /^(?:VALUE|REF)$/.test(units[open - 2].up) && open === at - 1) {
    const rest = units.slice(end + 1, closes(units, open));
    if (rest.some((u) => isWord(u, /^OPTIONAL$/))) return 'optional';
    if (rest.some((u) => isWord(u, /^DEFAULT$/))) return 'default';
  }
  return 'error';
}

/** Line ranges in source order, neighbours joined. */
function placesOf(lines: readonly SourceRange[]): SourceRange[] {
  const out: SourceRange[] = [];
  for (const l of [...lines].sort((a, b) => a.lineStart - b.lineStart || a.lineEnd - b.lineEnd)) {
    const last = out[out.length - 1];
    if (last && l.lineStart <= last.lineEnd + 1) last.lineEnd = Math.max(last.lineEnd, l.lineEnd);
    else out.push({ ...l });
  }
  return out;
}

const bare = (text: string): string => text.replace(/\s+/g, '').toUpperCase();

/**
 * One wording for the ways ABAP writes the same condition (3.9.1): `NOT p IS INITIAL`, `p IS NOT INITIAL` and
 * `p <> space`; `EQ` and `=`; `'X' = p` and `p = abap_true`; `b < a` and `a > b`. Null where the brackets or a
 * mix of `AND` and `OR` carry meaning.
 */
function meaningOf(units: readonly Unit[]): string | null {
  const joints = new Set(units.filter((u) => isWord(u, /^(?:AND|OR|EQUIV)$/)).map((u) => u.up));
  const tests = testsOf(units);
  if (joints.size > 1 || (tests.length > 1 && units.some((u) => u.text === '(')) || units.some((u) => isWord(u, /^BETWEEN$/))) return null;
  const operand = (side: readonly Unit[]): string => {
    const word = side.map((u) => (u.kind === 'literal' ? u.text : u.up)).join(' ');
    if (/^(?:ABAP_TRUE|ABAP_ON)$/.test(word)) return "'X'";
    return /^(?:ABAP_FALSE|ABAP_OFF|SPACE|'\s*')$/.test(word) ? 'SPACE' : word;
  };
  const isFixed = (side: readonly Unit[]) => side.length === 1 && (side[0].kind !== 'name' || TRUTH.test(side[0].up));
  const said = tests.map((test) => {
    const { left, op, right, negated } = partsOf(test);
    if (op === 'IS INITIAL') return `${operand(left)} = SPACE`;
    if (op === 'IS NOT INITIAL') return `${operand(left)} <> SPACE`;
    if (!op || op.startsWith('IS')) return `${negated ? 'NOT ' : ''}${operand(left)} ${op}`;
    const comparison = comparisonOf(op, negated);
    const turned = TURNED[comparison];
    const swap = turned && !isFixed(right) && (isFixed(left) || operand(left) > operand(right));
    return swap ? `${operand(right)} ${turned} ${operand(left)}` : `${operand(left)} ${comparison} ${operand(right)}`;
  });
  return said.sort().join(` ${[...joints][0] ?? ''} `);
}

const TURNED: Readonly<Record<string, string>> = { '=': '=', '<>': '<>', '<': '>', '>': '<', '<=': '>=', '>=': '<=' };

export interface DecidingReading {
  conditions: DecidingCondition[];
  flows: ValueFlow[];
  /** The rows of the conditions that only say what a button or a screen field does (`isScreenField`), or how a list looks or where a click leads (3.9.1). */
  screenRows: Set<number>;
  /**
   * From 3.9.1: what the condition of an `IF`, `ELSEIF` or `CHECK` asks, in one wording (`meaningOf`), by `meaningKey`.
   * Two conditions of one meaning are one rule; a test of `sy-subrc` means the statement before it.
   */
  meanings: Map<string, string>;
}

export const meaningKey = (row: number, condition: string): string => `${row}|${bare(condition)}`;

/** The deciding conditions of a source and the fixed values that reach a condition through a field, in source order. Pure. */
export function decidingReading(parsed: ParsedSource, engineVersion: string | null | undefined): DecidingReading {
  const reads391 = engineReads391Apply(engineVersion);
  const list = parsed.statements;
  const reads392 = engineReads392Apply(engineVersion);
  const reads393 = engineReads393Apply(engineVersion);
  const reads395 = engineReads395Apply(engineVersion);
  const known: Known = { table: symbols(list, parsed.tree), itabs: usedAsTable(list), reads391 };
  const before391: Known = { ...known, reads391: false };
  const out: DecidingCondition[] = [];
  const screenRows = new Set<number>();
  const rangeAt = reads391 ? filledRanges(parsed, known) : () => null;
  const meanings = new Map<string, string>();
  const namedValue = (u: Unit, at: number) => ({ text: u.text, declaredAt: u.kind === 'name' ? constantOf(known, u.up, at)?.row ?? null : null });
  const testOf = (test: Test, units: readonly Unit[], at: number): DecidingTest => {
    const { left, op, right, negated } = partsOf(test);
    const subject = only(left);
    // A value in a calculation (`> 3 * limit`) is not what the field is compared with.
    const calculated = right.some((u) => /^(?:[-+*/]|DIV|MOD|&&?)$/.test(u.up));
    // In a list every value counts, a zero too: `pstyp IN ('0', '3')`.
    const values = calculated ? [] : right.filter((u) => valued(known, u, at) || (op === 'IN' && ZERO.test(u.text)));
    const before = { ...(values[0] ?? test.units[0]) };
    return {
      subject: subject?.kind === 'name' ? subject.text : null,
      operator: op.startsWith('IS') ? op : comparisonOf(op, negated),
      values: values.map((u) => namedValue(u, at)),
      at: textOf([{ ...units[0], end: units[0].token.offset }, { ...before, end: before.token.offset }], parsed.source).length,
    };
  };
  const add = (s: Statement, origin: ConditionOrigin, units: Unit[], deciding: readonly Test[]) => {
    if (!deciding.length) return;
    out.push({ statement: s.index, origin, text: textOf(units, parsed.source), tests: deciding.map((test) => testOf(test, units, s.index)) });
  };
  /** `belnr IN r_belnr` with a range the code fills reads as the comparisons its rows stand for. */
  const addWhere = (s: Statement, units: Unit[], marksCount: boolean, ownPeriod: boolean) => {
    const tests = testsOf(units);
    const filled = new Map<Test, { made: NonNullable<ReturnType<typeof rangeCondition>>; range: FilledRange; name: string; parts: Parts }>();
    for (const test of tests) {
      const parts = partsOf(test);
      const [field, table] = [only(parts.left), only(parts.right)];
      const range = parts.op === 'IN' && field?.kind === 'name' && table?.kind === 'name' ? rangeAt(table.up, s.index) : null;
      const made = range && field && table ? rangeCondition(field.text, table.text, range) : null;
      if (made && range && table && made.rows.some((r) => valued(known, r.low, r.at))) filled.set(test, { made, range, name: table.text, parts });
    }
    const deciding = filtersOf(known, tests, s.index, (t) => filled.has(t), marksCount, ownPeriod);
    if (!filled.size) { add(s, 'where', units, deciding); return; }
    const offset = (to: number): number => textOf([{ ...units[0], end: to }], parsed.source).length;
    let text = textOf(units, parsed.source);
    let moved = 0;
    const read: DecidingTest[] = [];
    const ranges: RangeFill[] = [];
    for (const test of tests) {
      const range = filled.get(test);
      if (!range) {
        if (deciding.includes(test)) { const t = testOf(test, units, s.index); read.push({ ...t, at: t.at + moved }); }
        continue;
      }
      const { made, parts } = range;
      const from = offset(parts.left[0].token.offset) + moved;
      const to = offset(parts.right[parts.right.length - 1].end) + moved;
      // `f NOT IN r`: the NOT stands inside what is replaced; a `NOT` before the test stays where it is.
      const inside = isWord(test.units[1], /^NOT$/);
      const whole = made.rows.length === 1 && !range.range.open;
      const brackets = inside || (!whole && tests.length > 1 && made.text.includes(' OR ')) || (!whole && test.negated) || (!whole && tests.length > 1 && made.text.includes(' AND ') && /\sOR\s/i.test(text));
      const lead = inside ? 'NOT ( ' : brackets ? '( ' : '';
      const said = `${lead}${made.text}${brackets ? ' )' : ''}`;
      text = text.slice(0, from) + said + text.slice(to);
      moved += said.length - (to - from);
      for (const t of made.tests) {
        const values = t.values.filter((u) => valued(known, u, s.index) || ZERO.test(u.text));
        if (values.length) read.push({ subject: parts.left[0].text, operator: comparisonOf(t.operator, parts.negated).replace(/^NOT NOT /, ''), values: values.map((u) => namedValue(u, s.index)), at: from + lead.length + t.at });
      }
      const around = new Set(headersAround(parsed, s.index));
      const under = made.rows.filter((r) => r.sign === 'I').map((r) => headersAround(parsed, r.at).find((h) => !around.has(h)) ?? null);
      ranges.push({ name: range.name, lines: placesOf(made.rows.map((r) => r.lines)), onlyUnder: under.length && under.every((h) => h === under[0]) ? under[0] : null });
    }
    out.push({ statement: s.index, origin: 'where', text, tests: read, ranges });
  };
  /**
   * The tests of an arm (3.9.3): every one that decides, not the first alone. Where none does on its own, an arm that gives
   * a value fixed in the code is decided by what it asks, as a branch is (`settling`).
   */
  const armTests = (s: Statement, arm: Arm, divided: ReadonlySet<string>): Test[] => {
    const tests = testsOf(arm.condition);
    const deciding = tests.filter((t) => decides(known, t, s.index, divided));
    if (deciding.length) return deciding;
    const gives = [arm.value, arm.otherwise].some((v) => { const u = only(v ?? []); return !!u && valued(known, u, s.index); });
    if (!gives) return [];
    return tests.filter((test) => {
      const names = test.units.filter((u) => u.kind === 'name');
      if (names.some((u) => isScreenField(known, u.up, s.index) || divided.has(u.up))) return false;
      if (names.some((u) => /^(?:SY|SYST)-SUBRC$/.test(u.up))) return asksForRecord(parsed, s);
      const { left, op } = partsOf(test);
      const subject = only(left);
      if (names.some((u) => SYSTEM.test(u.up)) || /^IS (?:NOT )?(?:BOUND|ASSIGNED|SUPPLIED|REQUESTED|INSTANCE)$/.test(op)) return false;
      return !(subject?.kind === 'name' && (subject.body || isContainer(known, subject.up, s.index) || constantOf(known, subject.up, s.index)));
    }).slice(0, 1);
  };
  const addArm = (s: Statement, arm: Arm, expression: string, target: string | null, chain?: ArmChain) => {
    const divided = new Set((arm.value ?? []).filter((_, i, all) => /^(?:\/|DIV)$/.test(all[i - 1]?.up ?? '')).map((u) => u.up));
    const row = arm.condition[0]?.token.row;
    const last = arm.value?.length ? arm.value[arm.value.length - 1] : arm.condition[arm.condition.length - 1];
    if (!row) return;
    const place = { row, endRow: last.token.row, target, value: arm.value?.length ? textOf(arm.value, parsed.source) : null, expression, ...(chain ? { chain } : {}) };
    if (arm.operand) {
      const subject = only(arm.operand);
      const values = arm.condition.filter((u) => valued(known, u, s.index)).map((u) => namedValue(u, s.index));
      if (!subject || subject.kind !== 'name' || !values.length || isScreenField(known, subject.up, s.index)) return;
      if (chain) {
        const said = armText(arm, parsed.source);
        const tests = values.map((v) => ({ subject: subject.text, operator: '=', values: [v], at: said.indexOf(`= ${v.text}`) + 2 }));
        out.push({ statement: s.index, origin: 'expression', text: said, tests, arm: place });
        return;
      }
      const text = `${subject.text} = ${values.map((v) => v.text).join(` OR ${subject.text} = `)}`;
      out.push({ statement: s.index, origin: 'expression', text, tests: [{ subject: subject.text, operator: '=', values, at: subject.text.length + 3 }], arm: place });
      return;
    }
    if (chain) {
      const tests = armTests(s, arm, divided);
      if (tests.length) out.push({ statement: s.index, origin: 'expression', text: textOf(arm.condition, parsed.source), tests: tests.map((t) => testOf(t, arm.condition, s.index)), arm: place });
      return;
    }
    const first = testsOf(arm.condition).find((t) => decides(known, t, s.index, divided));
    if (first) out.push({ statement: s.index, origin: 'expression', text: textOf(arm.condition, parsed.source), tests: [testOf(first, arm.condition, s.index)], arm: place });
  };
  /** An `ASSERT` (3.9.3): the program ends where its condition does not hold; one with a checkpoint group only while that is switched on. */
  const addAssert = (s: Statement, units: readonly Unit[]) => {
    const from = isWord(units[1], /^ID$/) ? units.findIndex((u) => isWord(u, /^CONDITION$/)) : 0;
    const condition = units.slice(from + 1);
    if (from < 0 || !condition.length) return;
    const tests = testsOf(condition).filter((t) => decides(known, t, s.index, new Set()));
    if (!tests.length) return;
    out.push({ statement: s.index, origin: 'assert', text: textOf(condition, parsed.source), tests: tests.map((t) => testOf(t, condition, s.index)), ...(from > 0 ? { checkpoint: units[2]?.text ?? '' } : {}) });
  };
  /** A row picked by a fixed value (3.9.3): `itab[ bukrs = 'DE01' belnr = p_belnr ]` reads as the comparisons it makes. */
  const addRows = (s: Statement, units: readonly Unit[]) => {
    for (const { row, tests } of tableReads(s, units)) {
      const deciding = filtersOf(known, tests, s.index);
      if (!deciding.length) continue;
      let text = '';
      const read: DecidingTest[] = [];
      for (const test of tests) {
        if (text) text += ' AND ';
        if (deciding.includes(test)) { const t = testOf(test, test.units, s.index); read.push({ ...t, at: t.at + text.length }); }
        text += textOf(test.units, parsed.source);
      }
      out.push({ statement: s.index, origin: 'where', text, tests: read, row });
    }
  };
  /**
   * A limit written as the smaller or the larger of two values (3.9.5): `lv_pct = nmin( val1 = lv_pct val2 = 100 )` gives the
   * field where it is below 100 and else 100. Only where one of the two is fixed and the other is data.
   */
  const addBounds = (s: Statement, units: readonly Unit[], assigned: ReturnType<typeof assignmentOf>) => {
    boundsOf(units).forEach(({ at, least, values }, k) => {
      const fixed = values.findIndex((v) => { const u = only(v); return !!u && valued(known, u, s.index); });
      const data = values[1 - fixed];
      // `nmax( val1 = lv_unit val2 = 1 )` keeps a divisor or a counter alive.
      if (fixed < 0 || /^['`]?1(?:[.,]0+)?['`]?$/.test(values[fixed][0].text) || only(data)?.kind === 'number' || !data.some((u) => u.kind === 'name' && !constantOf(known, u.up, s.index))) return;
      const limit = values[fixed][0];
      const [said, operator] = [textOf(data, parsed.source), least ? '<' : '>'];
      const target = assigned ? targetOf(assigned, units, at) : null;
      const chain = { earlier: [], otherwise: limit.text, last: true, signature: [lastPart(target ?? ''), said, operator, limit.text].join('|').toUpperCase() };
      out.push({
        statement: s.index, origin: 'expression', text: `${said} ${operator} ${limit.text}`,
        tests: [{ subject: only(data)?.text ?? null, operator, values: [namedValue(limit, s.index)], at: said.length + 3 }],
        arm: { row: s.start.row, endRow: s.end.row, target, value: said, expression: `${s.index}.limit${k}`, chain },
      });
    });
  };
  /** The operands of a `WHEN` that are data of the program; `business-rules.ts` reads the fixed ones. */
  const addWhen = (s: Statement, selector: readonly Unit[], units: readonly Unit[]) => {
    const subject = only(selector);
    if (subject?.kind !== 'name') return;
    const equals: Unit = { ...subject, text: '=', up: '=', kind: 'other' };
    const data = units.filter((u, i) => u.kind === 'name' && !/^(?:OR|OTHERS)$/.test(u.up) && !TRUTH.test(u.up) && (constantOf(known, u.up, s.index) === null || u.up.includes('=>'))
      && (i === 0 || units[i - 1].up === 'OR') && (i === units.length - 1 || units[i + 1].up === 'OR'));
    if (!data.some((u) => decides(known, { units: [subject, equals, u], negated: false }, s.index, new Set()))) return;
    const text = data.map((u) => `${subject.text} = ${u.text}`).join(' OR ');
    out.push({ statement: s.index, origin: 'if', text, tests: [{ subject: subject.text, operator: '=', values: data.filter((u) => valued(known, u, s.index)).map((u) => namedValue(u, s.index)), at: 0 }], when: true });
  };
  for (const s of list) {
    if (s.context !== 'abap') continue;
    const units = unitsOf(s.tokens);
    if (/^(?:If|ElseIf|Check|Case|When)$/.test(s.kind)) {
      // A `WHEN` is about its `CASE`.
      const head = s.kind === 'When' ? parsed.tree.blocks[parsed.tree.owner[s.index]]?.opener : null;
      const read = head !== null && head !== undefined ? unitsOf(list[head].tokens) : units;
      if (read.some((u) => u.kind === 'name' && isScreenField(known, u.up, s.index))) screenRows.add(s.start.row);
      if (reads391 && s.kind !== 'Case' && onlyShows(parsed, s, s.kind === 'If' || s.kind === 'ElseIf' ? testsOf(units.slice(1)) : [])) screenRows.add(s.start.row);
      if (reads395 && onlyFormats(parsed, s)) screenRows.add(s.start.row);
      if (s.kind === 'When' && read !== units) addWhen(s, read.slice(1), units.slice(1));
    }
    if (s.kind === 'If' || s.kind === 'ElseIf' || s.kind === 'Check') {
      if (reads391) {
        const asked = units.slice(1).some((u) => u.up === 'SY-SUBRC') ? parsed.statements[s.index - 1] : undefined;
        const meaning = meaningOf(units.slice(1)) ?? (asked ? bare(textOf(units.slice(1), parsed.source)) : null);
        const before = asked ? `${bare(parsed.source.slice(asked.tokens[0].offset, s.tokens[0].offset))}|` : '';
        if (meaning) meanings.set(meaningKey(s.start.row, textOf(units.slice(1), parsed.source)), before + meaning);
      }
      // A branch that leaves the routine guards everything after it.
      const leaves = reads391 && /^(?:Return|Exit)$/.test(list[s.index + 1]?.kind ?? '');
      const divided = divisorsAfter(parsed, s, leaves);
      const tests = testsOf(units.slice(1));
      const plainOne = reads391 && units.slice(1).some((u) => u.kind === 'name' && raisedToOne(parsed, s, u.up));
      // A fact of the case names the rule before an own amount asked for zero: `lv_confirmed = 0 AND is_order-open_qty > 0`.
      const first = (plainOne ? undefined : tests.find((t) => decides(before391, t, s.index, divided)) ?? tests.find((t) => decides(known, t, s.index, divided)))
        ?? (reads391 && s.kind !== 'Check' ? settling(parsed, known, s, tests, divided) : undefined)
        ?? (reads392 ? recordAsked(parsed, s, tests, divided) : undefined)
        ?? (reads395 ? tests.find((t) => asksForRow(t) || lockedByOther(parsed, s, t)) : undefined);
      add(s, s.kind === 'If' ? 'if' : s.kind === 'ElseIf' ? 'elseif' : 'check', units.slice(1), first ? [first] : []);
      continue;
    }
    const where = whereUnits(units, known.reads391);
    if (where?.length) addWhere(s, where, reads391 && collectsRecords(s, units), reads392 && /^Select/.test(s.kind) && OWN_TABLE.test(parsed.source.slice(s.tokens[0].offset, where[0].token.offset)));
    if (reads393 && s.kind === 'Assert') addAssert(s, units);
    // The brackets in the condition of an `IF` or a `WHILE` are read with that condition.
    if (reads393 && s.kind !== 'While' && s.kind !== 'Case' && s.kind !== 'When') addRows(s, units);
    const assignment = assignmentOf(s);
    const target = assignment?.target.text ?? null;
    if (reads395) addBounds(s, units, assignment);
    expressionsOf(units).forEach((arms, k) => {
      if (!reads393) { arms.forEach((arm) => addArm(s, arm, `${s.index}.${k}`, target)); return; }
      const into = assignment ? targetOf(assignment, units, arms[0].at) : null;
      const texts = arms.map((arm) => armText(arm, parsed.source));
      const otherwise = arms[0].otherwise?.length ? textOf(arms[0].otherwise, parsed.source) : null;
      const signature = [lastPart(into ?? ''), ...arms.map((arm, i) => `${texts[i]} > ${arm.value?.length ? textOf(arm.value, parsed.source) : ''}`), otherwise ?? ''].join('|').toUpperCase();
      arms.forEach((arm, i) => addArm(s, arm, `${s.index}.${k}`, into, { earlier: texts.slice(0, i), otherwise, last: i === arms.length - 1, signature }));
    });
  }
  // What is written into a range table read above is its row, not a value of a field.
  const rangeNames = new Set(out.flatMap((c) => c.ranges?.map((r) => r.name.toUpperCase()) ?? []));
  const flows = valueFlows(parsed, known, reads393).filter((f) => !f.target || !rangeNames.has(f.target.toUpperCase().replace(/-(?:SIGN|OPTION|LOW|HIGH)$/, '')));
  return { conditions: out, flows, screenRows, meanings };
}
