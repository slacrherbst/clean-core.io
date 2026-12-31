import type { Program, Unit } from './program';
import { literalOf, lookup, numberOf, typeOfPath } from './program';

/** A condition as a tree. `NOT` is already resolved into the operators; what cannot be read is `open`. */
export type Condition =
  | { k: 'and' | 'or'; parts: Condition[] }
  | { k: 'test'; test: Test }
  | { k: 'open'; units: Unit[] };

export type Operator = '=' | '<>' | '<' | '<=' | '>' | '>=' | 'between' | 'outside';

export interface Test {
  left: Unit[];
  op: Operator;
  right: Unit[];
  /** The upper end of `BETWEEN`. */
  to?: Unit[];
}

const OPS: Readonly<Record<string, Operator>> = {
  '=': '=', EQ: '=', '<>': '<>', NE: '<>', '><': '<>', '<': '<', LT: '<', '<=': '<=', LE: '<=', '=<': '<=', '>': '>', GT: '>', '>=': '>=', GE: '>=', '=>': '>=',
};
const TURNED: Readonly<Record<Operator, Operator>> = { '=': '<>', '<>': '=', '<': '>=', '>=': '<', '>': '<=', '<=': '>', between: 'outside', outside: 'between' };
const EMPTY: Unit = { up: "''", kind: 'text', value: '' };

function negate(c: Condition): Condition {
  if (c.k === 'open') return c;
  if (c.k === 'test') return { k: 'test', test: { ...c.test, op: TURNED[c.test.op] } };
  return { k: c.k === 'and' ? 'or' : 'and', parts: c.parts.map(negate) };
}

/** Reads the units of `IF`, `ELSEIF`, `CHECK` behind the keyword. */
export function conditionOf(units: readonly Unit[]): Condition {
  let i = 0;
  const word = (w: string) => units[i]?.kind !== 'text' && units[i]?.up === w;
  const join = (k: 'and' | 'or', next: () => Condition): Condition => {
    const parts = [next()];
    while (word(k.toUpperCase())) { i += 1; parts.push(next()); }
    return parts.length === 1 ? parts[0] : { k, parts };
  };
  const either = (): Condition => join('or', () => join('and', single));
  function single(): Condition {
    if (word('NOT')) { i += 1; return negate(single()); }
    // A bracket at the start of a test groups conditions when a comparison stands inside it before it closes.
    if (word('(') && groups(i)) {
      i += 1;
      const inner = either();
      if (word(')')) i += 1;
      return inner;
    }
    const from = i;
    let depth = 0;
    let between = false;
    for (; i < units.length; i++) {
      const x = units[i];
      if (x.kind === 'text') continue;
      if (x.up === '(') depth += 1;
      else if (x.up === ')') { if (!depth) break; depth -= 1; }
      else if (!depth && x.up === 'BETWEEN') between = true;
      else if (!depth && x.up === 'AND' && between) between = false;
      else if (!depth && (x.up === 'AND' || x.up === 'OR')) break;
    }
    if (i === from) i += 1;
    return test(units.slice(from, i));
  }
  function groups(at: number): boolean {
    let depth = 0;
    for (let k = at; k < units.length; k++) {
      const x = units[k];
      if (x.kind === 'text') continue;
      if (x.up === '(') depth += 1;
      else if (x.up === ')') { depth -= 1; if (!depth) return false; }
      else if (depth >= 1 && (OPS[x.up] || x.up === 'IS' || x.up === 'IN' || x.up === 'BETWEEN' || /^(?:CO|CN|CA|NA|CS|NS|CP|NP)$/.test(x.up))) return true;
    }
    return false;
  }
  const result = either();
  return i < units.length ? { k: 'open', units: [...units] } : result;
}

function test(u: Unit[]): Condition {
  let depth = 0;
  const at = u.findIndex((x) => {
    if (x.kind === 'text') return false;
    if (x.up === '(') depth += 1;
    if (x.up === ')') depth -= 1;
    return !depth && (OPS[x.up] !== undefined || x.up === 'IS' || x.up === 'BETWEEN' || (x.up === 'NOT' && u[u.indexOf(x) + 1]?.up === 'BETWEEN'));
  });
  if (at < 1) return { k: 'open', units: u };
  const left = u.slice(0, at);
  if (u[at].up === 'IS') {
    const not = u[at + 1]?.up === 'NOT';
    return u[at + (not ? 2 : 1)]?.up === 'INITIAL' ? { k: 'test', test: { left, op: not ? '<>' : '=', right: [EMPTY] } } : { k: 'open', units: u };
  }
  const not = u[at].up === 'NOT';
  if (not || u[at].up === 'BETWEEN') {
    const from = at + (not ? 2 : 1);
    const and = u.findIndex((x, k) => k > from && x.kind !== 'text' && x.up === 'AND');
    return and < 0 ? { k: 'open', units: u } : { k: 'test', test: { left, op: not ? 'outside' : 'between', right: u.slice(from, and), to: u.slice(and + 1) } };
  }
  return { k: 'test', test: { left, op: OPS[u[at].up], right: u.slice(at + 1) } };
}

/** The single comparisons that all have to hold, or null where the condition is more than that. */
export function conjuncts(c: Condition): Condition[] {
  return c.k === 'and' ? c.parts.flatMap(conjuncts) : [c];
}

export function disjuncts(c: Condition): Condition[] {
  return c.k === 'or' ? c.parts.flatMap(disjuncts) : [c];
}

export function tests(c: Condition): Test[] {
  return c.k === 'test' ? [c.test] : c.k === 'open' ? [] : c.parts.flatMap(tests);
}

/** The one plain field on the left of a test, or null (an expression, a part of a field, a call). */
export const subjectOf = (t: Test): string | null => (t.left.length === 1 && t.left[0].kind === 'name' && !t.left[0].call && !t.left[0].part ? t.left[0].up : null);

export const keyOf = (u: readonly Unit[]): string => u.map((x) => (x.part ? `${x.up}(…)` : x.up)).join(' ');

/* ------------------------------------------------------------------ *
 *  Values a test leaves
 * ------------------------------------------------------------------ */

/** An interval of numbers; the ends may belong to it or not. */
export interface Span { from: number; fromIn: boolean; to: number; toIn: boolean }

const ALL: Span = { from: -Infinity, fromIn: false, to: Infinity, toIn: false };
const isEmpty = (s: Span): boolean => s.from > s.to || (s.from === s.to && !(s.fromIn && s.toIn));

/**
 * A character field against a quoted value is compared as text: '10' stands before '2'. A field of digits (`n`) is left
 * open there as well. Only where the source declares
 * the field so; a field of the dictionary has a type this source does not show.
 */
function readsAsText(p: Program, t: Test, at: number): boolean {
  const name = p.reads395 ? subjectOf(t) : null;
  const type = name ? typeOfPath(p.table, name, at) : null;
  if (!type?.name || type.table || !/^(?:C|STRING|CSEQUENCE|CLIKE|CHAR\d*|N|NUMC\d*)$/.test(type.name)) return false;
  return [...t.right, ...(t.to ?? [])].some((u) => u.kind === 'text' || (u.kind === 'name' && /^['`]/.test(lookup(p.table, u.up, at)?.value ?? '')));
}

/** The numbers a test lets through, or null where its value is not a number the source states. */
export function spansOf(p: Program, t: Test, at: number, value: (u: readonly Unit[], at: number) => number | null = (u) => single(p, u, at)): Span[] | null {
  if (readsAsText(p, t, at)) return null;
  const a = value(t.right, at);
  if (a === null) return null;
  const below = (n: number, on: boolean): Span => ({ ...ALL, to: n, toIn: on });
  const above = (n: number, on: boolean): Span => ({ ...ALL, from: n, fromIn: on });
  if (t.op === 'between' || t.op === 'outside') {
    const b = t.to ? value(t.to, at) : null;
    if (b === null) return null;
    return t.op === 'between' ? [{ from: a, fromIn: true, to: b, toIn: true }] : [below(a, false), above(b, false)];
  }
  if (t.op === '=') return [{ from: a, fromIn: true, to: a, toIn: true }];
  if (t.op === '<>') return [below(a, false), above(a, false)];
  return t.op === '<' || t.op === '<=' ? [below(a, t.op === '<=')] : [above(a, t.op === '>=')];
}

function single(p: Program, u: readonly Unit[], at: number): number | null {
  return u.length === 1 ? numberOf(literalOf(p, u[0], at)) : null;
}

export function meet(a: readonly Span[], b: readonly Span[]): Span[] {
  return a.flatMap((x) => b.map((y): Span => {
    const from = Math.max(x.from, y.from);
    const to = Math.min(x.to, y.to);
    return {
      from, to,
      fromIn: (x.from < from || x.fromIn) && (y.from < from || y.fromIn),
      toIn: (x.to > to || x.toIn) && (y.to > to || y.toIn),
    };
  })).filter((s) => !isEmpty(s));
}

/** Everything that is not in `a`. */
export function rest(a: readonly Span[]): Span[] {
  return a.reduce<Span[]>((left, s) => meet(left, [
    { ...ALL, to: s.from, toIn: !s.fromIn }, { ...ALL, from: s.to, fromIn: !s.toIn },
  ].filter((x) => !isEmpty(x) && x.to !== -Infinity && x.from !== Infinity)), [ALL]);
}
