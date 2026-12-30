import type { Block } from '../engine4/blocks';
import type { ParsedSource } from '../engine4/parsed-source';
import type { Statement } from '../engine4/statements';
import { baseName, lookup } from '../engine4/symbols';
import { assignmentOf, closes, constantOf, unitsOf, type Known, type Unit } from './deciding-conditions';
import { runOrder } from './run-order';
import type { SourceRange } from './statement-reader';

/**
 * The fixed values a range table is filled with in the code — engine 3.9.1.
 *
 * `WHERE belnr IN r_belnr` names no value, but where the program itself writes the rows of `r_belnr` (sign, option, low
 * and high from literals or constants) the filter is as fixed as `belnr CP '+1234'`: it decides which records are
 * processed, and nobody can change it without a new version. This module reads those rows, however they are written:
 * through the header line of a `RANGES` table, through a work area and `APPEND`/`INSERT`, through `VALUE #( … )`, or as
 * one literal (`r_belnr = 'IEQ1000'`).
 *
 * A row whose value comes from data, and a table something else also fills (`SELECT … INTO TABLE`, a call), leaves the
 * range *open*: what it includes is not known. What it excludes (sign `E`) still holds, for an excluding row takes
 * records out whatever the other rows are. The rows of a `SELECT-OPTIONS` are the user's and are not read here.
 * What another routine writes counts where the calls show that it runs before the read (`run-order.ts`); where they do
 * not, the range is open.
 */

export interface RangeRow {
  /** `I` includes, `E` excludes. */
  sign: 'I' | 'E';
  /** `EQ`, `NE`, `GT`, `GE`, `LT`, `LE`, `CP`, `NP`, `BT`, `NB`. */
  option: string;
  /** The value as written: a literal or the name of a constant. */
  low: Unit;
  high: Unit | null;
  /** The statement that adds the row. */
  at: number;
  /** The lines the row is written on. */
  lines: SourceRange;
}

export interface FilledRange {
  rows: RangeRow[];
  /** More may be in the table than these rows. */
  open: boolean;
}

type Component = 'SIGN' | 'OPTION' | 'LOW' | 'HIGH';
type Parts = Partial<Record<Component, Unit | null>> & { from?: number };
type Event = { at: number } & ({ kind: 'row'; row: RangeRow } | { kind: 'open' } | { kind: 'reset' });

const COMPONENT = /^(.+)-(SIGN|OPTION|LOW|HIGH)$/;
const OPTIONS = /^(?:EQ|NE|GT|GE|LT|LE|CP|NP|BT|NB)$/;
/** The most lines between the first component and the `APPEND` that are still one place. */
const MAX_ROW_LINES = 12;

const unquoted = (text: string): string => (/^['`]/.test(text) ? text.slice(1, -1) : text);

/** Reads the ranges of a source once; the answer is asked per name and place. */
export function filledRanges(parsed: ParsedSource, known: Known): (name: string, at: number) => FilledRange | null {
  const list = parsed.statements;
  const wanted = new Set<string>();
  for (const s of list) {
    if (s.context !== 'abap') continue;
    unitsOf(s.tokens).forEach((u, i, all) => { if (u.kind === 'name' && all[i - 1]?.up === 'IN' && i > 1) wanted.add(bare(u.up)); });
  }
  if (!wanted.size) return () => null;

  const keyOf = (name: string, at: number): string => `${lookup(known.table, baseName(bare(name)), at)?.scope ?? 'global'}|${bare(name)}`;
  const isWanted = (u: Unit | undefined, at: number): boolean =>
    u?.kind === 'name' && wanted.has(bare(u.up)) && lookup(known.table, bare(u.up), at)?.kind !== 'selectOption';
  const events = new Map<string, Event[]>();
  const push = (name: string, event: Event) => {
    const key = keyOf(name, event.at);
    events.set(key, [...(events.get(key) ?? []), event]);
  };
  /** The components last written into a header line or a work area. */
  const pending = new Map<string, Parts>();
  const fixedText = (u: Unit | null | undefined, at: number): string | null => {
    if (!u) return null;
    if (u.kind === 'literal' || u.kind === 'number') return unquoted(u.text);
    const constant = u.kind === 'name' ? constantOf(known, u.up, at)?.value : undefined;
    return constant === undefined ? null : unquoted(constant);
  };
  const isFixed = (u: Unit | null | undefined, at: number): u is Unit => fixedText(u, at) !== null;
  const rowOf = (parts: Parts | undefined, s: Statement): RangeRow | null => {
    const sign = fixedText(parts?.SIGN, s.index)?.trim().toUpperCase();
    const option = fixedText(parts?.OPTION, s.index)?.trim().toUpperCase() ?? '';
    if (!parts || (sign !== 'I' && sign !== 'E') || !OPTIONS.test(option) || !isFixed(parts.LOW, s.index)) return null;
    const between = option === 'BT' || option === 'NB';
    if (between && !isFixed(parts.HIGH, s.index)) return null;
    const from = parts.from ?? s.start.row;
    return {
      sign, option, low: parts.LOW, high: between ? parts.HIGH ?? null : null, at: s.index,
      lines: { lineStart: from <= s.start.row && s.start.row - from <= MAX_ROW_LINES ? from : s.start.row, lineEnd: s.end.row },
    };
  };
  const add = (name: string, parts: Parts | undefined, s: Statement) => {
    const row = rowOf(parts, s);
    push(name, row ? { at: s.index, kind: 'row', row } : { at: s.index, kind: 'open' });
  };

  /** `VALUE #( sign = 'I' option = 'EQ' ( low = 'A' ) ( low = 'B' ) )`: the components of each row; null where one cannot be read. */
  const rowsOfValue = (units: readonly Unit[], self: string, single: boolean): { rows: Parts[]; based: boolean } | null => {
    const open = units.findIndex((u) => u.text === '(');
    const end = open < 0 ? -1 : closes(units, open);
    if (open < 0 || end !== units.length - 1) return null;
    const rows: Parts[] = [];
    let defaults: Parts = {};
    let based = false;
    const componentsOf = (part: readonly Unit[], start: Parts): Parts | null => {
      let out: Parts = { ...start };
      for (let i = 0; i < part.length;) {
        if (part[i].kind !== 'name' || !/^(?:SIGN|OPTION|LOW|HIGH)$/.test(part[i].up) || part[i + 1]?.text !== '=') return null;
        let to = i + 2;
        while (to < part.length && part[to + 1]?.text !== '=') to += 1;
        out = { ...out, [part[i].up]: to === i + 3 || (to === part.length && to === i + 3) ? part[i + 2] : null };
        i = to;
      }
      return out;
    };
    let plain: Unit[] = [];
    for (let i = open + 1; i < end; i += 1) {
      const u = units[i];
      if (u.up === 'BASE' && units[i + 1]) {
        if (bare(units[i + 1].up) !== self) return null;
        based = true;
        i += 1;
      } else if (/^(?:FOR|LET|LINES|CORRESPONDING)$/.test(u.up)) return null;
      else if (u.text === '(') {
        const close = closes(units, i);
        const set = componentsOf(plain, defaults);
        if (!set || close < 0) return null;
        defaults = set;
        plain = [];
        const row = componentsOf(units.slice(i + 1, close), defaults);
        if (!row) return null;
        rows.push(close === i + 1 ? defaults : { ...row, from: u.token.row });
        i = close;
      } else plain.push(u);
    }
    if (single && !rows.length) {
      const row = componentsOf(plain, {});
      return row ? { rows: [row], based } : null;
    }
    return { rows, based };
  };

  for (const s of list) {
    if (s.context !== 'abap' || inMacro(parsed, s.index)) continue;
    const u = unitsOf(s.tokens);
    const verb = u[0]?.up ?? '';
    const assigned = assignmentOf(s);
    if (assigned) {
      const component = COMPONENT.exec(assigned.target.up);
      const single = assigned.right.length === 1 ? assigned.right[0] : null;
      if (component) {
        const key = keyOf(component[1], s.index);
        const before = pending.get(key) ?? {};
        const complete = before.LOW !== undefined && before.SIGN !== undefined && before.OPTION !== undefined;
        pending.set(key, { ...before, [component[2]]: single, from: before.from !== undefined && !complete ? before.from : s.start.row });
        continue;
      }
      // `r_belnr = 'IEQ1000'` and `r_belnr(3) = 'IEQ'` write the row as one text.
      const written = single?.kind === 'literal' ? /^([IE])(EQ|NE|GT|GE|LT|LE|CP|NP)([\s\S]*)$/.exec(unquoted(single.text)) : null;
      if (written && single && lookup(known.table, bare(assigned.target.up), s.index)?.kind !== 'selectOption') {
        const as = (text: string): Unit => ({ ...single, text: `'${text}'`, up: `'${text.toUpperCase()}'` });
        const before = pending.get(keyOf(assigned.target.up, s.index));
        const cutAt = u[u.indexOf(assigned.target) + 1]?.text === '(';
        pending.set(keyOf(assigned.target.up, s.index), {
          SIGN: as(written[1]), OPTION: as(written[2]), HIGH: undefined, from: s.start.row,
          LOW: written[3] ? as(written[3].trimEnd()) : cutAt ? before?.LOW : null,
        });
        continue;
      }
      if (isWanted(assigned.target, s.index)) {
        const name = bare(assigned.target.up);
        const value = assigned.right[0]?.up === 'VALUE' ? rowsOfValue(assigned.right, name, false) : null;
        if (!value) push(name, { at: s.index, kind: 'open' });
        else {
          if (!value.based) push(name, { at: s.index, kind: 'reset' });
          value.rows.forEach((row) => add(name, { from: s.start.row, ...row }, s));
        }
      } else if (assigned.right[0]?.up === 'VALUE') {
        const value = rowsOfValue(assigned.right, bare(assigned.target.up), true);
        if (value?.rows.length === 1) pending.set(keyOf(assigned.target.up, s.index), { ...value.rows[0], from: s.start.row });
        else pending.delete(keyOf(assigned.target.up, s.index));
      }
      continue;
    }
    if (verb === 'APPEND' || verb === 'INSERT' || verb === 'COLLECT') {
      const to = u.map((x) => x.up).lastIndexOf(verb === 'APPEND' ? 'TO' : 'INTO');
      const target = to < 0 ? u[1] : u[to + 1]?.up === 'TABLE' ? u[to + 2] : u[to + 1];
      if (!isWanted(target, s.index)) continue;
      const name = bare(target.up);
      const what = u.slice(1, to < 0 ? 2 : to);
      if (what[0]?.up === 'VALUE') {
        const value = rowsOfValue(what, name, true);
        if (value) value.rows.forEach((row) => add(name, { from: s.start.row, ...row }, s));
        else push(name, { at: s.index, kind: 'open' });
      } else add(name, what.length === 1 ? pending.get(keyOf(what[0].up, s.index)) : undefined, s);
      continue;
    }
    if (verb === 'CLEAR' || verb === 'REFRESH' || verb === 'FREE') {
      const target = u[1];
      if (target?.kind !== 'name') continue;
      const component = COMPONENT.exec(target.up);
      if (component) {
        const key = keyOf(component[1], s.index);
        pending.set(key, { ...pending.get(key), [component[2]]: undefined });
        continue;
      }
      if (verb !== 'REFRESH' && !target.body) pending.delete(keyOf(target.up, s.index));
      const header = lookup(known.table, bare(target.up), s.index)?.kind === 'ranges' && verb === 'CLEAR' && !target.body;
      if (isWanted(target, s.index) && !header) push(bare(target.up), { at: s.index, kind: 'reset' });
      continue;
    }
    // Anything else that writes into the table or a component of its line.
    let written = /^(?:MODIFY|DELETE|SORT)$/.test(verb);
    if (verb === 'SORT' || verb === 'DATA' || verb === 'RANGES') continue;
    u.forEach((x, i) => {
      if (/^(?:INTO|APPENDING|TABLES|CHANGING|IMPORTING|RECEIVING)$/.test(x.up)) written = true;
      else if (/^(?:WHERE|FROM|USING|EXPORTING|EXCEPTIONS)$/.test(x.up)) written = false;
      if (!written || x.kind !== 'name' || u[i - 1]?.up === 'IN') return;
      const component = COMPONENT.exec(x.up);
      if (component) {
        const key = keyOf(component[1], s.index);
        pending.set(key, { ...pending.get(key), [component[2]]: null });
      } else if (isWanted(x, s.index)) push(bare(x.up), { at: s.index, kind: 'open' });
      else if (pending.has(keyOf(x.up, s.index))) pending.delete(keyOf(x.up, s.index));
    });
  }

  const before = runOrder(parsed, known.table);
  return (name, at) => {
    const all = events.get(keyOf(name, at));
    if (!all || lookup(known.table, bare(name), at)?.kind === 'selectOption') return null;
    const routine = known.table.routineScope[at];
    const local = all.filter((e) => known.table.routineScope[e.at] === routine && e.at < at);
    // What other routines filled before the read; then the statements of the own routine, in their order.
    const others = new Map<string | null, Event[]>();
    for (const e of all) {
      const where = known.table.routineScope[e.at];
      if (where !== routine) others.set(where, [...(others.get(where) ?? []), e]);
    }
    const fold = (start: FilledRange, of: readonly Event[]): FilledRange => of.reduce<FilledRange>((state, e) => (
      e.kind === 'reset' ? { rows: [], open: false } : e.kind === 'open' ? { ...state, open: true } : { ...state, rows: [...state.rows, e.row] }
    ), start);
    const routines = [...others.values()];
    // One of them empties the table: only their order in the run tells what is left of the other rows.
    if (routines.length > 1 && all.some((e) => e.kind === 'reset' && known.table.routineScope[e.at] !== routine)) {
      const runsBefore = (a: readonly Event[], b: readonly Event[]) => a.every((x) => b.every((y) => before(x.at, y.at)));
      const ordered = [...routines].sort((a, b) => (runsBefore(a, b) ? -1 : runsBefore(b, a) ? 1 : 0));
      const inOrder = ordered.every((of, k) => of.every((e) => before(e.at, at)) && (k === 0 || runsBefore(ordered[k - 1], of)));
      const left = inOrder ? fold(fold({ rows: [], open: false }, ordered.flat()), local) : null;
      return left?.rows.length ? left : null;
    }
    const elsewhere = routines.map((of) => (
      of.every((e) => before(e.at, at)) ? fold({ rows: [], open: false }, of) : { rows: [], open: true }
    ));
    const filled = fold({ rows: elsewhere.flatMap((f) => f.rows), open: elsewhere.some((f) => f.open) }, local);
    return filled.rows.length ? filled : null;
  };
}

function bare(name: string): string {
  return name.toUpperCase().replace(/^ME->/, '');
}

function inMacro(parsed: ParsedSource, at: number): boolean {
  for (let b: Block | null = parsed.tree.blocks[parsed.tree.owner[at]] ?? null; b; b = b.parent) if (b.kind === 'define') return true;
  return false;
}

/* ------------------------------------------------------- the filter it makes */

/** One part of the filter: a field against the values of its rows. */
export interface RangeTest {
  operator: string;
  values: Unit[];
  /** Offset of the first value in the text. */
  at: number;
}

const COMPARES: Readonly<Record<string, string>> = { EQ: '=', NE: '<>', GT: '>', GE: '>=', LT: '<', LE: '<=', CP: 'CP', NP: 'NP', BT: 'BETWEEN', NB: 'NOT BETWEEN' };
const EXCLUDED: Readonly<Record<string, string>> = { EQ: 'NE', NE: 'EQ', GT: 'LE', LE: 'GT', LT: 'GE', GE: 'LT', CP: 'NP', NP: 'CP', BT: 'NB', NB: 'BT' };

/**
 * `belnr IN r_belnr` as the comparisons its rows stand for: the including rows are alternatives, every excluding row
 * takes away. Null where the range is open and excludes nothing fixed.
 */
export function rangeCondition(field: string, table: string, range: FilledRange): { text: string; tests: RangeTest[]; rows: RangeRow[] } | null {
  const unique = (rows: readonly RangeRow[]) => rows.filter((r, i) => rows.findIndex((q) => q.option === r.option && q.low.text === r.low.text && q.high?.text === r.high?.text) === i);
  const included = range.open ? [] : unique(range.rows.filter((r) => r.sign === 'I'));
  const excluded = unique(range.rows.filter((r) => r.sign === 'E'));
  if (!included.length && !excluded.length) return null;
  let text = '';
  const tests: RangeTest[] = [];
  const say = (option: string, row: RangeRow) => {
    text += `${field} ${COMPARES[option]} `;
    tests.push({ operator: COMPARES[option], values: row.high ? [row.low, row.high] : [row.low], at: text.length });
    text += row.high ? `${row.low.text} AND ${row.high.text}` : row.low.text;
  };
  if (range.open) text += `${field} IN ${table}`;
  if (included.length > 1 && included.every((r) => r.option === 'EQ')) {
    text += `${field} IN ( `;
    tests.push({ operator: '=', values: included.map((r) => r.low), at: text.length });
    text += `${included.map((r) => r.low.text).join(', ')} )`;
  } else if (included.length) {
    const grouped = included.length > 1 && excluded.length > 0;
    if (grouped) text += '( ';
    included.forEach((r, i) => { if (i) text += ' OR '; say(r.option, r); });
    if (grouped) text += ' )';
  }
  excluded.forEach((r) => { if (text) text += ' AND '; say(EXCLUDED[r.option], r); });
  return { text, tests, rows: [...included, ...excluded] };
}
