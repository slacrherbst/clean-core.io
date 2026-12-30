import type { Program } from './program';
import { caseOf } from './program';
import { baseOf, isName, keyOf } from './names';

/**
 * What a decision gives when some values are known: the option of the program that is on or off, a constant, a
 * variable nothing has filled yet. Three values: true, false, or null where the source leaves it open.
 */
export interface Known {
  /** The value a variable holds for certain (`''` for blank, zero and "nothing"), or null. */
  value(key: string, component: string | null): string | null;
  /** A value the variable does not hold for certain. */
  isNot?(key: string): string | null;
  /** The internal table has no row for certain. */
  empty(key: string): boolean;
}

/** Both at once. */
export const both = (a: Known, b: Known): Known => ({
  value: (k, c) => a.value(k, c) ?? b.value(k, c),
  isNot: (k) => a.isNot?.(k) ?? b.isNot?.(k) ?? null,
  empty: (k) => a.empty(k) || b.empty(k),
});

type Truth = boolean | null;

const literal = (u: string): string | null => (/^['`].*['`]$/.test(u) ? u.slice(1, -1).trimEnd().toUpperCase() : /^\d+$/.test(u) ? (Number(u) === 0 ? '' : String(Number(u))) : null);

function valueOf(p: Program, units: readonly string[], at: number, known: Known): string | null {
  const u = units.length === 3 && units[1] === '[' && units[2] === ']' ? [units[0]] : units;
  if (u.length !== 1) return null;
  if (u[0] === 'SPACE' || u[0] === 'ABAP_FALSE') return '';
  if (u[0] === 'ABAP_TRUE') return 'X';
  const lit = literal(u[0]);
  if (lit !== null) return lit;
  if (!isName(u[0])) return null;
  const name = u[0].replace(/^ME->/, '');
  const component = name.length > baseOf(name).length ? name.slice(baseOf(name).length + 1) : null;
  return known.value(keyOf(p.graph.symbols, u[0], at), component);
}

const excluded = (p: Program, unit: string, at: number, known: Known): string | null => (isName(unit) ? known.isNot?.(keyOf(p.graph.symbols, unit, at)) ?? null : null);

const isEmptyTable = (p: Program, unit: string, at: number, known: Known) => isName(unit) && known.empty(keyOf(p.graph.symbols, unit, at));

function atom(p: Program, u: readonly string[], at: number, known: Known): Truth {
  const is = u.indexOf('IS');
  if (is > 0 && u[u.length - 1] === 'INITIAL') {
    const not = u[is + 1] === 'NOT';
    if (isEmptyTable(p, u[0], at, known) && !/-/.test(u[0])) return !not;
    const v = valueOf(p, u.slice(0, is), at, known);
    if (v === null) return is === 1 && excluded(p, u[0], at, known) === '' ? not : null;
    return (v === '') !== not;
  }
  const k = u.findIndex((x, i) => i > 0 && ['=', '<>', '<', '>', '<=', '>=', 'EQ', 'NE', 'LT', 'GT', 'LE', 'GE'].includes(x));
  if (k < 0) return null;
  const left = u.slice(0, k);
  const lines = left[0] === 'LINES' && left[1] === '(' && isEmptyTable(p, left[2], at, known);
  const a = lines ? '' : valueOf(p, left, at, known);
  const right = valueOf(p, u.slice(k + 1), at, known);
  if (a === null && right !== null && k === 1 && ['=', 'EQ', '<>', 'NE'].includes(u[k]) && excluded(p, u[0], at, known) === right) return u[k] === '<>' || u[k] === 'NE';
  const b = right;
  if (a === null || b === null) return null;
  if (u[k] === '=' || u[k] === 'EQ') return a === b;
  if (u[k] === '<>' || u[k] === 'NE') return a !== b;
  const [x, y] = [a === '' ? 0 : Number(a), b === '' ? 0 : Number(b)];
  if (Number.isNaN(x) || Number.isNaN(y)) return null;
  return u[k] === '<' || u[k] === 'LT' ? x < y : u[k] === '>' || u[k] === 'GT' ? x > y : u[k] === '<=' || u[k] === 'LE' ? x <= y : x >= y;
}

/** A condition through `AND`, `OR`, `NOT` and brackets. */
export function evaluate(p: Program, u: readonly string[], at: number, known: Known): Truth {
  let i = 0;
  const or = (): Truth => {
    let out = and();
    while (u[i] === 'OR') { i += 1; const r = and(); out = out === true || r === true ? true : out === null || r === null ? null : false; }
    return out;
  };
  const and = (): Truth => {
    let out = not();
    while (u[i] === 'AND') { i += 1; const r = not(); out = out === false || r === false ? false : out === null || r === null ? null : true; }
    return out;
  };
  const not = (): Truth => {
    if (u[i] === 'NOT') { i += 1; const r = not(); return r === null ? null : !r; }
    if (u[i] === '(') {
      // A bracket around a condition, not around an operand.
      const end = closing(u, i);
      const inner = u.slice(i + 1, end);
      if (!['=', '<>', '<', '>', '<=', '>=', 'EQ', 'NE', 'IS', '+', '-', '*', '/'].includes(u[end + 1] ?? '')) { i = end + 1; return evaluate(p, inner, at, known); }
    }
    const from = i;
    let depth = 0;
    let between = false;
    for (; i < u.length; i++) {
      if (u[i] === '(') depth += 1;
      else if (u[i] === ')') depth -= 1;
      else if (depth === 0 && u[i] === 'BETWEEN') between = true;
      else if (depth === 0 && (u[i] === 'OR' || u[i] === 'AND')) { if (u[i] === 'AND' && between) { between = false; continue; } break; }
    }
    return atom(p, u.slice(from, i), at, known);
  };
  const out = or();
  return i < u.length ? null : out;
}

function closing(u: readonly string[], from: number): number {
  let depth = 0;
  for (let i = from; i < u.length; i++) { if (u[i] === '(') depth += 1; else if (u[i] === ')' && --depth === 0) return i; }
  return u.length;
}

/** Whether the decision at a statement is taken: a condition, a `WHEN`, a loop over a table without rows. */
export function truthOf(p: Program, at: number, known: Known): Truth {
  const u = p.units[at];
  switch (p.list[at].kind) {
    case 'If': case 'ElseIf': case 'Check': case 'While': return evaluate(p, u.slice(1), at, known);
    case 'Loop': return isEmptyTable(p, u[1] === 'AT' ? u[2] : u[1], at, known) ? false : null;
    case 'When': {
      const opener = caseOf(p, at);
      const selector = opener === undefined ? null : valueOf(p, p.units[opener].slice(1), opener, known);
      if (selector === null) return null;
      let out: Truth = false;
      for (const x of u.slice(1)) {
        if (x === 'OR') continue;
        const v = valueOf(p, [x], at, known);
        if (v === selector) return true;
        if (v === null) out = null;
      }
      return out;
    }
    default: return null;
  }
}
