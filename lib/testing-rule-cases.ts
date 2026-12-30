/**
 * The engine cases of the rules and of the calls that can fail unnoticed (improvement plan of 29.12.2026, item 4.2;
 * engine 3.9.0, `lib/abap/engine-reads-390-gate.ts`).
 *
 * Until 3.8.0 an engine case came from a declared type, a check that ends the flow, or the input contract. A rule that
 * only chooses a branch — a tolerance, a release limit, a country — had none, and neither had the most dangerous
 * latent behaviour of old programs: a helper that is not found, its result left initial, and a condition that then
 * takes the generous branch. Two readings close that:
 *
 *   - **`ruleBoundaryCases`** — one case per business rule a carried condition reads and no guard case already breaks.
 *     The inputs are computed, not described: the comparison is solved for one field with exact rational arithmetic
 *     (`( net - ref ) / ref * 100 > 5.00` → 100000.00 against 105000.00), the other fields get values under which
 *     exactly this comparison decides the condition and no earlier arm of the IF takes the record, and the expected
 *     result is the branch the original runs, from its own lines. A rule without a case is returned with the reason.
 *   - **`dependencyFailureCases`** — one case per external call whose failure the original does not notice: `PERFORM …
 *     IF FOUND`, a function module with EXCEPTIONS whose `sy-subrc` nothing reads, a BAPI whose RETURN nothing reads, a
 *     SELECT SINGLE, a CALL TRANSACTION or an AUTHORITY-CHECK without a check after it. The expected result is what
 *     the original does then: which values stay as they were and which branch the next condition takes with them.
 *
 * From engine 3.9.1 the first covers a rule that stands in a filter (`WHERE` of a SELECT, an OPEN CURSOR, a LOOP, a
 * DELETE or an UPDATE) as well: a record the filter lets through and one it leaves out.
 *
 * From engine 3.9.3 it covers the conditions that stand inside an expression as well: every arm of a `COND` or `SWITCH`
 * and every `xsdbool` gets a case of its own, with the value the expression gives on both sides; so does an `ASSERT`
 * (the program ends or goes on) and the row a table expression picks (found, or what ABAP does without one).
 *
 * Neither has a machine form: the call contract has no predicate for a branch inside a written function, so these cases
 * are asserted by the test under their id, with the inputs and the outcome fixed here. A passed case is a passed test,
 * never a mark by construction. No text of the source is guessed at: what cannot be computed becomes a reason.
 *
 * Pure: no React, no Firestore, no model. Imported by `lib/testing-engine-cases.ts` alone.
 */

import type { BusinessRule, RuleParameter } from './abap/business-rule-set';
import { CURRENCY_CAVEAT } from './abap/business-rules';
import { maskLiterals, type AbapStatement } from './abap/statement-reader';
import type { EngineCaseDraft } from './testing-engine-cases';

/** Lines of the original the rebuild leaves out, with the words for why (`routinesNotCarried`). */
export interface LinesNotCarried {
  lineStart: number;
  lineEnd: number;
  /** "FORM DETAIL_REPORT (L263–L275) is reached by no call". */
  why: string;
}

export interface RuleWithoutCase {
  ruleId: string;
  reason: string;
}

/** At most this many rule cases (the testing prompt lists as many rules) and this many failing calls; the rest is named. */
export const MAX_RULE_CASES = 60;
export const MAX_DEPENDENCY_CASES = 20;
/** At most this many comparisons of one condition are varied in one case. */
const MAX_COMPARISONS = 4;
/** How many combinations of the other fields are tried before the engine says it found none. */
const MAX_TRIES = 6000;

/* --------------------------------------------------------- exact rationals */

const ZERO = BigInt(0);
const ONE = BigInt(1);
const TEN = BigInt(10);

interface Rat {
  n: bigint;
  d: bigint;
}

const gcd = (a: bigint, b: bigint): bigint => {
  let x = a < ZERO ? -a : a;
  let y = b < ZERO ? -b : b;
  while (y !== ZERO) [x, y] = [y, x % y];
  return x === ZERO ? ONE : x;
};
const rat = (n: bigint, d: bigint = ONE): Rat => {
  const g = gcd(n, d);
  const s = d < ZERO ? -ONE : ONE;
  return { n: (s * n) / g, d: (s * d) / g };
};
const add = (a: Rat, b: Rat) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: Rat, b: Rat) => rat(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a: Rat, b: Rat) => rat(a.n * b.n, a.d * b.d);
const div = (a: Rat, b: Rat): Rat | null => (b.n === ZERO ? null : rat(a.n * b.d, a.d * b.n));
const cmp = (a: Rat, b: Rat) => {
  const x = a.n * b.d - b.n * a.d;
  return x === ZERO ? 0 : x < ZERO ? -1 : 1;
};
const pow10 = (n: number) => TEN ** BigInt(n);

/** The number a text stands for; null for a text, and for digits with a leading zero (a key, not a number). */
function numberOf(text: string): Rat | null {
  const m = /^([-+]?)(\d+)(?:\.(\d+))?$/.exec(text.trim());
  if (!m || /^0\d/.test(m[2])) return null;
  const frac = m[3] ?? '';
  const v = BigInt(m[2] + frac);
  return rat(m[1] === '-' ? -v : v, pow10(frac.length));
}
const placesOf = (text: string) => /\.(\d+)$/.exec(text.trim())?.[1].length ?? 0;

/** `units` of 10^-places as a decimal text. */
function decimalText(units: bigint, places: number): string {
  const abs = (units < ZERO ? -units : units).toString().padStart(places + 1, '0');
  const text = places > 0 ? `${abs.slice(0, -places)}.${abs.slice(-places)}` : abs;
  return units < ZERO ? `-${text}` : text;
}

/* ------------------------------------------------------------- conditions */

type Expr =
  | { k: 'value'; text: string; quoted: boolean }
  | { k: 'name'; name: string }
  | { k: 'bin'; op: '+' | '-' | '*' | '/'; a: Expr; b: Expr };

type Cond =
  | { k: 'and' | 'or'; parts: Cond[] }
  | { k: 'not'; part: Cond }
  | { k: 'cmp'; op: string; a: Expr; b: Expr; start: number; end: number }
  | { k: 'initial'; name: string }
  /** `CP 'Z9*'`, `CS 'x'` and their negations NP, NS against a literal. */
  | { k: 'match'; op: 'CP' | 'CS'; name: string; literal: string; start: number; end: number }
  /** A test the engine does not compute (`IN s_kunnr`, `IS BOUND`, a CP pattern): true or false as a whole. */
  | { k: 'atom'; text: string };

/** A comparison one field can be varied in. */
type Leaf = Extract<Cond, { k: 'cmp' | 'match' }>;
const operandsOf = (l: Leaf): Expr[] => (l.k === 'cmp' ? [l.a, l.b] : [{ k: 'name', name: l.name }]);

interface Token {
  text: string;
  start: number;
  end: number;
}

const COMPARE: Readonly<Record<string, string>> = {
  '=': '=', EQ: '=', '<>': '<>', NE: '<>', '>': '>', GT: '>', '<': '<', LT: '<', '>=': '>=', GE: '>=', '<=': '<=', LE: '<=',
};
const FLAGS: Readonly<Record<string, string>> = { ABAP_TRUE: 'X', ABAP_FALSE: '', SPACE: '' };

/** ABAP separates its operators by blanks: a token is what stands between them, a literal or template as one. */
function tokenize(text: string): Token[] {
  const out: Token[] = [];
  const re = /'(?:[^']|'')*'|`(?:[^`]|``)*`|\|(?:[^|\\]|\\.)*\||[^\s'`|]+/g;
  for (let m = re.exec(text); m; m = re.exec(text)) out.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  return out;
}

/** A `LIKE` pattern as the `CP` pattern it is: `%` any text, `_` one character. */
const likeAsPattern = (literal: string) => literal.replace(/[#*+]/g, '#$&').replace(/%/g, '*').replace(/_/g, '+');

/** Reads one condition; null when its shape is not one this reader knows. `filter` reads the forms only a `WHERE` has: `IN ( … )` and `LIKE`. */
function parseCondition(text: string, filter = false): Cond | null {
  const t = tokenize(text);
  let i = 0;
  const word = (at = i) => (t[at]?.text ?? '').toUpperCase();

  const operand = (): Expr | null => {
    const tok = t[i];
    if (!tok) return null;
    if (tok.text === '(') {
      i++;
      const e = sum();
      if (!e || t[i]?.text !== ')') return null;
      i++;
      return e;
    }
    if (/^(?:AND|OR|NOT|IS|\))$/i.test(tok.text) || COMPARE[word()] || /^[*/+-]$/.test(tok.text)) return null;
    i++;
    if (/^['`]/.test(tok.text)) {
      const q = tok.text[0];
      return { k: 'value', text: tok.text.slice(1, -1).split(q + q).join(q), quoted: true };
    }
    if (/^[-+]?\d+$/.test(tok.text)) return { k: 'value', text: tok.text, quoted: false };
    if (tok.text.startsWith('|')) return null;
    // `lines( lt_x )`, `obj->m( … )`: a value of its own, named by its text.
    if (tok.text.length > 1 && tok.text.endsWith('(')) {
      let depth = 1;
      while (i < t.length && depth > 0) {
        if (t[i].text.endsWith('(')) depth++;
        else if (t[i].text.startsWith(')')) depth--;
        i++;
      }
      if (depth > 0) return null;
      return { k: 'name', name: text.slice(tok.start, t[i - 1].end).toUpperCase() };
    }
    return { k: 'name', name: tok.text.replace(/^@/, '').toUpperCase() };
  };
  const product = (): Expr | null => {
    let a = operand();
    while (a && (t[i]?.text === '*' || t[i]?.text === '/')) {
      const op = t[i++].text as '*' | '/';
      const b = operand();
      a = b ? { k: 'bin', op, a, b } : null;
    }
    return a;
  };
  function sum(): Expr | null {
    let a = product();
    while (a && (t[i]?.text === '+' || t[i]?.text === '-')) {
      const op = t[i++].text as '+' | '-';
      const b = product();
      a = b ? { k: 'bin', op, a, b } : null;
    }
    return a;
  }
  /** The rest of one test, up to the next AND, OR or closing parenthesis of its own level. */
  const atomFrom = (from: number): Cond | null => {
    i = from;
    let depth = 0;
    while (i < t.length) {
      if (depth === 0 && (/^(?:AND|OR)$/i.test(t[i].text) || t[i].text === ')')) break;
      if (t[i].text.endsWith('(')) depth++;
      else if (t[i].text.startsWith(')')) depth--;
      i++;
    }
    return i > from ? { k: 'atom', text: text.slice(t[from].start, t[i - 1].end) } : null;
  };
  const test = (): Cond | null => {
    const from = i;
    if (word() === '(') {
      // A parenthesis opens a condition or an arithmetic expression: the condition first.
      i++;
      const inner = or();
      if (inner && t[i]?.text === ')') {
        i++;
        if (!COMPARE[word()] && !/^[*/+-]$/.test(t[i]?.text ?? '') && word() !== 'IS') return inner;
      }
      i = from;
    }
    const a = sum();
    if (!a) return atomFrom(from);
    if (COMPARE[word()]) {
      const op = COMPARE[word()];
      i++;
      const b = sum();
      if (b) return { k: 'cmp', op, a, b, start: t[from].start, end: t[i - 1].end };
      return atomFrom(from);
    }
    const negated = word() === 'NOT' ? 1 : 0;
    if (word(i + negated) === 'BETWEEN') {
      i += negated + 1;
      const low = sum();
      const lowEnd = t[i - 1]?.end ?? 0;
      if (low && word() === 'AND') {
        i++;
        const high = sum();
        if (high) {
          const range: Cond = {
            k: 'and',
            parts: [
              { k: 'cmp', op: '>=', a, b: low, start: t[from].start, end: lowEnd },
              { k: 'cmp', op: '<=', a, b: high, start: lowEnd, end: t[i - 1].end },
            ],
          };
          return negated ? { k: 'not', part: range } : range;
        }
      }
      return atomFrom(from);
    }
    if (/^(?:CP|NP|CS|NS)$/.test(word()) && a.k === 'name' && /^['`]/.test(t[i + 1]?.text ?? '')) {
      const op = word();
      i++;
      const b = operand();
      if (b?.k === 'value') {
        const c: Cond = { k: 'match', op: op.endsWith('P') ? 'CP' : 'CS', name: a.name, literal: b.text, start: t[from].start, end: t[i - 1].end };
        return op.startsWith('N') ? { k: 'not', part: c } : c;
      }
      return atomFrom(from);
    }
    if (filter && a.k === 'name' && word(i + negated) === 'IN' && t[i + negated + 1]?.text === '(') {
      i += negated + 2;
      const parts: Cond[] = [];
      while (i < t.length && t[i].text !== ')') {
        // `'A',` — the comma may stand against the value.
        const tok = t[i];
        if (tok.text === ',') { i++; continue; }
        const bare = tok.text.replace(/,$/, '');
        if (/[()|,]/.test(bare.replace(/^(['`])[\s\S]*\1$/, ''))) return atomFrom(from);
        const quoted = /^['`]/.test(bare);
        const b: Expr = quoted || /^[-+]?\d+$/.test(bare)
          ? { k: 'value', text: quoted ? bare.slice(1, -1).split(bare[0] + bare[0]).join(bare[0]) : bare, quoted }
          : { k: 'name', name: bare.replace(/^@/, '').toUpperCase() };
        parts.push({ k: 'cmp', op: '=', a, b, start: parts.length === 0 ? t[from].start : tok.start, end: tok.start + bare.length });
        i++;
      }
      if (t[i]?.text !== ')' || parts.length === 0) return atomFrom(from);
      i++;
      const list: Cond = parts.length === 1 ? parts[0] : { k: 'or', parts };
      return negated ? { k: 'not', part: list } : list;
    }
    if (filter && a.k === 'name' && word(i + negated) === 'LIKE' && /^['`]/.test(t[i + negated + 1]?.text ?? '') && word(i + negated + 2) !== 'ESCAPE') {
      const pattern = t[i + negated + 1];
      i += negated + 2;
      const c: Cond = { k: 'match', op: 'CP', name: a.name, literal: likeAsPattern(pattern.text.slice(1, -1)), start: t[from].start, end: pattern.end };
      return negated ? { k: 'not', part: c } : c;
    }
    if (word() === 'IS' && a.k === 'name') {
      const not = word(i + 1) === 'NOT' ? 1 : 0;
      if (word(i + 1 + not) === 'INITIAL') {
        i += 2 + not;
        const c: Cond = { k: 'initial', name: a.name };
        return not ? { k: 'not', part: c } : c;
      }
    }
    return atomFrom(from);
  };
  const not = (): Cond | null => {
    if (word() !== 'NOT') return test();
    i++;
    const part = not();
    return part ? { k: 'not', part } : null;
  };
  const chain = (kind: 'and' | 'or', next: () => Cond | null) => (): Cond | null => {
    const parts: Cond[] = [];
    do {
      const part = next();
      if (!part) return null;
      parts.push(part);
    } while (word() === kind.toUpperCase() && ++i);
    return parts.length === 1 ? parts[0] : { k: kind, parts };
  };
  const and = chain('and', not);
  function or(): Cond | null {
    return chain('or', and)();
  }
  const out = or();
  return out && i === t.length ? out : null;
}

/** Does a text match `CP` (`*` any text, `+` one character, `#` escapes) or `CS`? Neither tells upper from lower case. */
function matches(op: 'CP' | 'CS', text: string, literal: string): boolean {
  if (op === 'CS') return text.toUpperCase().includes(literal.trimEnd().toUpperCase());
  const re = literal.trimEnd().replace(/#([\s\S])|[\s\S]/g, (c, escaped: string | undefined) => (escaped === undefined && c === '*' ? '[\\s\\S]*' : escaped === undefined && c === '+' ? '[\\s\\S]' : (escaped ?? c).replace(/[^\w]/g, '\\$&')));
  return new RegExp(`^${re}$`, 'i').test(text.trimEnd());
}
/** The shortest text a pattern matches: `Z9*` → Z9, `+A` → XA. */
const matchingText = (op: 'CP' | 'CS', literal: string) =>
  op === 'CS' ? literal.trimEnd() : literal.trimEnd().replace(/#([\s\S])|[*+]/g, (c, escaped: string | undefined) => escaped ?? (c === '+' ? 'X' : ''));

/** Field values, and the truth of the tests taken as a whole, a condition is asked with. */
interface Env {
  constants: ReadonlyMap<string, string>;
  fields: Map<string, string>;
  atoms: Map<string, boolean>;
}

function textOf(e: Expr, env: Env): string | null {
  if (e.k === 'value') return e.text;
  if (e.k === 'name') return FLAGS[e.name] ?? env.constants.get(e.name) ?? env.fields.get(e.name) ?? null;
  return null;
}
function evaluate(e: Expr, env: Env): Rat | null {
  if (e.k !== 'bin') {
    const text = textOf(e, env);
    return text === null ? null : text.trim() === '' ? rat(ZERO) : numberOf(text);
  }
  const a = evaluate(e.a, env);
  const b = evaluate(e.b, env);
  if (!a || !b) return null;
  return e.op === '+' ? add(a, b) : e.op === '-' ? sub(a, b) : e.op === '*' ? mul(a, b) : div(a, b);
}

/** True, false, or null when the values at hand do not decide it. */
function holds(c: Cond, env: Env): boolean | null {
  switch (c.k) {
    case 'atom':
      return env.atoms.get(c.text) ?? null;
    case 'not': {
      const r = holds(c.part, env);
      return r === null ? null : !r;
    }
    case 'and':
    case 'or': {
      const stop = c.k === 'or';
      let open = false;
      for (const p of c.parts) {
        const r = holds(p, env);
        if (r === stop) return stop;
        if (r === null) open = true;
      }
      return open ? null : !stop;
    }
    case 'match': {
      const v = textOf({ k: 'name', name: c.name }, env);
      return v === null ? null : matches(c.op, v, c.literal);
    }
    case 'initial': {
      const v = env.fields.get(c.name) ?? env.constants.get(c.name);
      return v === undefined ? null : v.trim() === '' || /^[-+]?0+(?:\.0+)?$/.test(v.trim());
    }
    case 'cmp': {
      const ta = textOf(c.a, env);
      const tb = textOf(c.b, env);
      // Two texts, one of them no number: ABAP compares characters, trailing blanks ignored.
      if (ta !== null && tb !== null && (ta.trim() === '' ? numberOf(tb) === null : tb.trim() === '' ? numberOf(ta) === null : numberOf(ta) === null || numberOf(tb) === null)) {
        const same = ta.trimEnd() === tb.trimEnd();
        if (c.op === '=') return same;
        if (c.op === '<>') return !same;
        return same ? c.op === '<=' || c.op === '>=' : null;
      }
      const a = evaluate(c.a, env);
      const b = evaluate(c.b, env);
      if (!a || !b) return null;
      const r = cmp(a, b);
      return c.op === '=' ? r === 0 : c.op === '<>' ? r !== 0 : c.op === '>' ? r > 0 : c.op === '<' ? r < 0 : c.op === '>=' ? r >= 0 : r <= 0;
    }
  }
}

function leavesOf(c: Cond, out: Cond[] = []): Cond[] {
  if (c.k === 'and' || c.k === 'or') c.parts.forEach((p) => leavesOf(p, out));
  else if (c.k === 'not') leavesOf(c.part, out);
  else out.push(c);
  return out;
}
function namesOf(e: Expr, out: string[] = []): string[] {
  if (e.k === 'name') out.push(e.name);
  else if (e.k === 'bin') {
    namesOf(e.a, out);
    namesOf(e.b, out);
  }
  return out;
}
function dividesIn(e: Expr): boolean {
  return e.k === 'bin' && (e.op === '/' || dividesIn(e.a) || dividesIn(e.b));
}

/* -------------------------------------------------- what the source declares */

/** The declared constants with one value each; a name with two values is no constant this reader resolves. */
function constantsOf(statements: readonly AbapStatement[]): Map<string, string> {
  const out = new Map<string, string>();
  const two = new Set<string>();
  for (const s of statements) {
    const m = s.keyword === 'CONSTANTS' ? /^CONSTANTS\s*:?\s*([\w/]+)(?:\(\d+\))?\s[\s\S]*?\bVALUE\s+('(?:[^']|'')*'|[-+]?\d+)/i.exec(s.text) : null;
    if (!m) continue;
    const name = m[1].toUpperCase();
    const value = m[2].startsWith("'") ? m[2].slice(1, -1).replace(/''/g, "'") : m[2];
    if (out.has(name) && out.get(name) !== value) two.add(name);
    out.set(name, value);
  }
  two.forEach((n) => out.delete(n));
  return out;
}

const DECLARES = new Set(['DATA', 'STATICS', 'CLASS-DATA', 'PARAMETERS', 'TYPES', 'CONSTANTS', 'METHODS', 'CLASS-METHODS', 'FORM']);

/** Names declared as whole numbers (`TYPE i`), wherever the source declares them; a name declared otherwise as well is not. */
function integersOf(statements: readonly AbapStatement[]): Set<string> {
  const whole = new Set<string>();
  const other = new Set<string>();
  for (const s of statements) {
    if (!DECLARES.has(s.keyword)) continue;
    for (const m of s.text.matchAll(/(?:VALUE\(\s*)?([\w/]+)(?:\s*\))?\s+TYPE\s+([\w/-]+)/gi)) {
      (/^(?:i|int1|int2|int4|int8)$/i.test(m[2]) ? whole : other).add(m[1].toUpperCase());
    }
  }
  other.forEach((n) => whole.delete(n));
  return whole;
}

/** What the boundary search knows about a source. */
interface Declared {
  constants: ReadonlyMap<string, string>;
  integers: ReadonlySet<string>;
  /** Places of a packed field the source declares, by upper-case name. */
  packed: ReadonlyMap<string, number>;
}
const last = (name: string) => name.slice(name.lastIndexOf('-') + 1);
const isFixed = (name: string, d: Declared) => name in FLAGS || d.constants.has(name);

/* ------------------------------------------------------ the boundary search */

interface Boundary {
  /** The values of the varied field with the others fixed, each with what it decides. */
  points: Array<{ set: Array<[string, string]>; atoms: Array<[string, boolean]>; condition: boolean; earlier: number | null }>;
}

/** A calendar day before or after `YYYYMMDD`; null when the text is no date. */
function dayBeside(text: string, step: 1 | -1): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
  d.setUTCDate(d.getUTCDate() + step);
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

/** A text of the same length that is not this one. */
function otherText(text: string): string {
  if (text.trim() === '') return 'X';
  if (text === 'X') return '';
  if (/^\d+$/.test(text)) return `${text.slice(0, -1)}${(Number(text.slice(-1)) + 1) % 10}`;
  const x = 'X'.repeat(text.length);
  return x === text ? 'Y'.repeat(text.length) : x;
}

/** The values of `x` at which this comparison changes, the other fields given: just below, at and just above, or equal and different. */
function turningValues(leaf: Leaf, x: string, env: Env, d: Declared): string[] | null {
  if (leaf.k === 'match') {
    const hit = matchingText(leaf.op, leaf.literal) || 'X';
    return [hit, otherText(hit)];
  }
  const plain = leaf.a.k === 'name' && leaf.a.name === x ? leaf.b : leaf.b.k === 'name' && leaf.b.name === x ? leaf.a : null;
  const against = plain ? textOf(plain, env) : null;
  const equality = leaf.op === '=' || leaf.op === '<>';
  if (against !== null && numberOf(against) === null) return equality ? [against, otherText(against)] : null;
  if (against !== null && plain?.k !== 'bin' && /^(?:19|20)\d{6}$/.test(against) && !equality) {
    const before = dayBeside(against, -1);
    const after = dayBeside(against, 1);
    if (before && after) return [before, against, after];
  }
  const at = (v: string): Rat | null => {
    env.fields.set(x, v);
    const a = evaluate(leaf.a, env);
    const b = evaluate(leaf.b, env);
    env.fields.delete(x);
    return a && b ? sub(a, b) : null;
  };
  // Solved only where the comparison is linear in the field.
  const [f0, f1, f2] = [at('0'), at('1'), at('2')];
  if (!f0 || !f1 || !f2) return null;
  const slope = sub(f1, f0);
  if (slope.n === ZERO || cmp(sub(f2, f1), slope) !== 0) return null;
  const root = div(rat(-f0.n, f0.d), slope)!;
  const literals = [leaf.a, leaf.b].flatMap((e) => valuesIn(e, env));
  const places = d.integers.has(x) || d.integers.has(last(x)) ? 0 : d.packed.get(x) ?? d.packed.get(last(x)) ?? Math.max(0, ...literals.map(placesOf));
  const scaled = mul(root, rat(pow10(places)));
  const exact = scaled.d === ONE;
  const floor = scaled.n >= ZERO || exact ? scaled.n / scaled.d : scaled.n / scaled.d - ONE;
  const text = (v: bigint) => decimalText(v, places);
  if (equality) return exact ? [text(floor), text(floor + ONE)] : null;
  return exact ? [text(floor - ONE), text(floor), text(floor + ONE)] : [text(floor), text(floor + ONE)];
}

/** The fixed values an expression holds: literals and constants. */
function valuesIn(e: Expr, env: Pick<Env, 'constants'>): string[] {
  if (e.k === 'value') return [e.text];
  if (e.k === 'name') return env.constants.has(e.name) ? [env.constants.get(e.name)!] : [];
  return [...valuesIn(e.a, env), ...valuesIn(e.b, env)];
}

const SAMPLES = ['100', '1000', '10000', '100000', '1000000', '10', '1'];

/** Values worth trying for a field beside the varied one, from the comparisons it stands in. */
function candidatesFor(name: string, leaves: readonly Cond[], d: Declared): string[] {
  const out: string[] = [];
  const push = (v: string) => {
    if (!out.includes(v)) out.push(v);
  };
  let computed = false;
  for (const l of leaves) {
    if (l.k === 'initial' && l.name === name) {
      push('X');
      push('');
    }
    if (l.k === 'match' && l.name === name) {
      push(matchingText(l.op, l.literal) || 'X');
      push(otherText(matchingText(l.op, l.literal) || 'X'));
    }
    if (l.k !== 'cmp' || (!namesOf(l.a).includes(name) && !namesOf(l.b).includes(name))) continue;
    const other = l.a.k === 'name' && l.a.name === name ? l.b : l.b.k === 'name' && l.b.name === name ? l.a : null;
    const value = other ? textOf(other, { constants: d.constants, fields: new Map(), atoms: new Map() }) : null;
    if (value === null) {
      computed = true;
      continue;
    }
    push(value);
    const n = numberOf(value);
    if (n && n.d >= ONE) {
      const p = placesOf(value);
      const units = (n.n * pow10(p)) / n.d;
      push(decimalText(units + ONE, p));
      push(decimalText(units - ONE, p));
      computed = true;
    } else push(otherText(value));
  }
  if (computed || out.length === 0) SAMPLES.forEach(push);
  return out;
}

/**
 * The inputs at which one comparison of a condition decides it: the varied field below, at and above the turning point,
 * the rest fixed so that the condition follows this comparison alone and — where there is a way — no earlier arm of the
 * chain takes the record. A sentence instead when there are none.
 */
function boundaryOf(cond: Cond, leaf: Leaf, earlier: readonly Cond[], d: Declared): Boundary | string {
  const operands = operandsOf(leaf);
  const free = [...new Set(operands.flatMap((e) => namesOf(e)))].filter((n) => !isFixed(n, d));
  if (free.length === 0) return 'it compares two fixed values, so no input changes it';
  if (operands.some(dividesIn)) {
    // Whole-number arithmetic rounds a quotient, decimal arithmetic keeps it: without a decimal operand the engine cannot tell which.
    const names = operands.flatMap((e) => namesOf(e));
    const decimal = operands.flatMap((e) => valuesIn(e, d)).some((v) => placesOf(v) > 0) || names.some((n) => d.packed.has(n) || d.packed.has(last(n)));
    if (!decimal) return 'it divides, and the source does not show whether ABAP rounds the quotient to a whole number there';
  }
  const all = [...leavesOf(cond), ...earlier.flatMap((c) => leavesOf(c))];
  const atoms = [...new Set(all.flatMap((l) => (l.k === 'atom' ? [l.text] : [])))];
  const names = [...new Set(all.flatMap((l) => (l.k === 'cmp' ? [...namesOf(l.a), ...namesOf(l.b)] : l.k === 'initial' || l.k === 'match' ? [l.name] : [])))].filter((n) => !isFixed(n, d));
  // `CO`, `CN`, `CA` and `NA` count the blanks behind a value, which a value alone does not show: on a field this case
  // gives a value they are no test of their own.
  if (atoms.some((a) => names.includes((/^([^\s]+)\s+(?:CO|CN|CA|NA)\s/i.exec(a)?.[1] ?? '').toUpperCase()))) return 'the condition also tests which characters the same field holds, so the engine fixes no value for it';
  let withEarlier: Boundary | null = null;
  let tries = 0;
  for (const x of free) {
    const others = names.filter((n) => n !== x);
    const lists: string[][] = [...others.map((n) => candidatesFor(n, all, d)), ...atoms.map(() => ['1', ''])];
    const index = lists.map(() => 0);
    for (;;) {
      if (++tries > MAX_TRIES) break;
      const env: Env = { constants: d.constants, fields: new Map(others.map((n, k) => [n, lists[k][index[k]]])), atoms: new Map(atoms.map((a, k) => [a, lists[others.length + k][index[others.length + k]] === '1'])) };
      const values = turningValues(leaf, x, env, d);
      const points = values?.map((v) => {
        env.fields.set(x, v);
        const at = { leaf: holds(leaf, env), condition: holds(cond, env), arms: earlier.map((c) => holds(c, env)), v };
        env.fields.delete(x);
        return at;
      });
      if (
        points &&
        points.every((p) => p.leaf !== null && p.condition !== null && p.arms.every((a) => a !== null)) &&
        // The condition follows this comparison at every value, and both sides are shown.
        points.every((p) => p.condition === p.leaf) !== points.every((p) => p.condition === !p.leaf) &&
        points.some((p) => p.condition && !p.arms.includes(true)) &&
        points.some((p) => !p.condition)
      ) {
        const used = operands.flatMap((e) => namesOf(e));
        const ordered = [...others].sort((a, b) => Number(used.includes(b)) - Number(used.includes(a)));
        const found: Boundary = {
          points: points.map((p) => ({
            set: [[x, p.v] as [string, string], ...ordered.map((n) => [n, env.fields.get(n)!] as [string, string])],
            atoms: [...env.atoms],
            condition: p.condition!,
            earlier: p.arms.includes(true) ? p.arms.indexOf(true) : null,
          })),
        };
        if (found.points.every((p) => p.earlier === null)) return found;
        withEarlier ??= found;
      }
      let k = 0;
      while (k < lists.length && ++index[k] >= lists[k].length) index[k++] = 0;
      if (k >= lists.length) break;
    }
  }
  return withEarlier ?? 'the engine found no values at which this comparison alone decides the condition';
}

/* -------------------------------------------------------------- the branches */

interface Arm {
  /** Index of the IF, ELSEIF, ELSE or WHEN. */
  at: number;
  line: number;
  kind: 'if' | 'elseif' | 'else' | 'when' | 'others';
  /** The condition as written; for a WHEN, its values. */
  condition: string;
}

const OPEN = new Set(['IF', 'CASE']);
const CLOSE = new Set(['ENDIF', 'ENDCASE']);
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const oneLine = (s: string) => s.replace(/\s+/g, ' ').replace(/\s*\.$/, '').trim();

/** The arms of the IF or CASE the statement `at` belongs to, in order, with the CASE's selector and the line after it. */
function chainOf(statements: readonly AbapStatement[], at: number): { arms: Arm[]; selector: string | null; endLine: number | null } {
  let start = at;
  for (let depth = 0; start >= 0; start--) {
    const kw = statements[start].keyword;
    if (CLOSE.has(kw) && start !== at) depth++;
    else if (OPEN.has(kw)) {
      if (depth === 0) break;
      depth--;
    }
  }
  const arms: Arm[] = [];
  if (start < 0) return { arms, selector: null, endLine: null };
  const head = statements[start];
  const selector = head.keyword === 'CASE' ? oneLine(head.text.replace(/^CASE\s+/i, '')) : null;
  if (head.keyword === 'IF') arms.push({ at: start, line: head.lineStart, kind: 'if', condition: oneLine(head.text.replace(/^IF\s+/i, '')) });
  let endLine: number | null = null;
  for (let i = start + 1, depth = 0; i < statements.length; i++) {
    const s = statements[i];
    if (OPEN.has(s.keyword)) depth++;
    else if (CLOSE.has(s.keyword)) {
      if (depth === 0) {
        endLine = s.lineStart;
        break;
      }
      depth--;
    } else if (depth === 0 && s.keyword === 'ELSEIF') arms.push({ at: i, line: s.lineStart, kind: 'elseif', condition: oneLine(s.text.replace(/^ELSEIF\s+/i, '')) });
    else if (depth === 0 && s.keyword === 'ELSE') arms.push({ at: i, line: s.lineStart, kind: 'else', condition: '' });
    else if (depth === 0 && s.keyword === 'WHEN') {
      const values = oneLine(s.text.replace(/^WHEN\s+/i, ''));
      arms.push({ at: i, line: s.lineStart, kind: /^OTHERS$/i.test(values) ? 'others' : 'when', condition: values });
    }
  }
  return { arms, selector, endLine };
}

/** The first statements of the branch an arm opens: "L114: gv_ok = abap_true". */
function branchWords(statements: readonly AbapStatement[], arm: Arm): string {
  const out: string[] = [];
  for (let i = arm.at + 1; i < statements.length && out.length < 3; i++) {
    const s = statements[i];
    if (CLOSE.has(s.keyword) || s.keyword === 'ELSE' || s.keyword === 'ELSEIF' || s.keyword === 'WHEN') break;
    out.push(`L${s.lineStart}: ${cut(oneLine(s.text), 90)}`);
    if (OPEN.has(s.keyword)) break;
  }
  return out.length > 0 ? out.join('; ') : 'an empty branch';
}

/** What runs when the condition of `arm` does not hold. */
function otherwiseWords(statements: readonly AbapStatement[], chain: ReturnType<typeof chainOf>, arm: Arm): string {
  const next = chain.arms[chain.arms.indexOf(arm) + 1];
  if (!next) return `the branch is not run; the original goes on after ${chain.endLine !== null ? `L${chain.endLine}` : 'it'}`;
  if (next.kind === 'else' || next.kind === 'others') return `the branch is not run; the original runs the ${next.kind === 'else' ? 'ELSE' : 'WHEN OTHERS'} branch instead — ${branchWords(statements, next)}`;
  return `the branch is not run; the original goes on to the next ${next.kind === 'when' ? 'WHEN' : 'test'} at L${next.line} (${cut(next.condition, 100)})`;
}

/** A WHEN as a condition on the CASE's selector: `p_land = 'DE' OR p_land = 'AT'`. */
const whenCondition = (selector: string, values: string) =>
  values
    .split(/\s+OR\s+(?=(?:[^']*'[^']*')*[^']*$)/i)
    .map((v) => `${selector} = ${v}`)
    .join(' OR ');

const KEYWORD_OF: Readonly<Record<string, string>> = { if: 'IF', elseif: 'ELSEIF', when: 'WHEN', check: 'CHECK', while: 'WHILE' };
/** What a rule reads that is no statement of its own, with the keyword of those that are (engine 3.9.3). */
const KEYWORD_393: Readonly<Record<string, string>> = { ...KEYWORD_OF, assert: 'ASSERT' };
const valueWord = (v: string) => (v === '' ? 'initial' : numberOf(v) && !/^(?:19|20)\d{6}$/.test(v) ? v : `'${v}'`);

/** The value of a column: compared with a text of digits (`bukrs BETWEEN '1000' AND '1999'`) it is a text of that length, so '0999' and not 999. */
function keyWord(v: string, name: string, conditions: readonly Cond[]): string {
  const widths = conditions.flatMap((c) => leavesOf(c)).flatMap((l) => (l.k === 'cmp' && l.a.k === 'name' && l.a.name === name && l.b.k === 'value' && l.b.quoted && /^\d+$/.test(l.b.text) ? [l.b.text.length] : []));
  return widths.length > 0 && /^\d+$/.test(v) ? `'${v.padStart(Math.max(...widths), '0')}'` : valueWord(v);
}

/* ------------------------------------------------------------- rule cases */

export interface RuleCaseInput {
  statements: readonly AbapStatement[];
  sourceLines: readonly string[];
  rules: readonly BusinessRule[];
  /** Rules a guard case already breaks at its value. */
  guarded: ReadonlySet<string>;
  /** Places of the packed fields the source declares, by upper-case name. */
  packed: ReadonlyMap<string, number>;
  notCarried: readonly LinesNotCarried[];
  /** From engine 3.9.1: a rule in a filter has a case as well. */
  filters?: boolean;
  /** From engine 3.9.3: an arm of a COND or SWITCH, an `xsdbool`, an ASSERT and a table expression have cases as well. */
  expressions?: boolean;
  /** From engine 3.9.5: a read and the question on its answer have a case each, and an arm says the value it gives. */
  results?: boolean;
}

/** What the original does with a record its filter selects, and with one it leaves out. */
const FILTERED: Readonly<Record<string, [string, string]>> = {
  LOOP: ['the loop runs a pass for the record', 'the loop runs no pass for it'],
  DELETE: ['the original deletes the record', 'the record stays'],
  UPDATE: ['the original changes the record', 'the record stays as it is'],
  MODIFY: ['the original changes the record', 'the record stays as it is'],
};
const READ: [string, string] = ['the original reads the record', 'the original leaves it out'];

/** The statement a filter stands in: on these lines, with this condition — or, for a range read as its values, with a `WHERE`. */
function filterStatement(statements: readonly AbapStatement[], p: RuleParameter): number {
  const bare = (t: string) => t.replace(/\s+/g, '').toUpperCase();
  const on = statements.flatMap((s, i) => (s.lineStart <= p.lineStart && p.lineStart <= s.lineEnd && /\bWHERE\b/i.test(maskLiterals(s.text)) ? [i] : []));
  return on.find((i) => bare(statements[i].text).includes(bare(p.conditionText))) ?? on[0] ?? -1;
}

/** One boundary case per rule a carried condition reads — see the file comment. */
export function ruleBoundaryCases(input: RuleCaseInput): { cases: EngineCaseDraft[]; without: RuleWithoutCase[] } {
  const { statements, rules, guarded, notCarried } = input;
  const declared: Declared = { constants: constantsOf(statements), integers: integersOf(statements), packed: input.packed };
  const cases: EngineCaseDraft[] = [];
  const without: RuleWithoutCase[] = [];
  const out = (line: number) => notCarried.find((n) => line >= n.lineStart && line <= n.lineEnd) ?? null;
  const isAnswer = (p: RuleParameter) => p.origin !== 'where' && /^sy-subrc$/i.test(p.subject ?? '');
  // 3.9.5: a read and the question on its answer are one rule with two conditions; a guard case breaks the second of them.
  const asked = rules.flatMap((rule): BusinessRule[] => {
    const answers = input.results && rule.parameters.some((p) => p.origin === 'where') ? rule.parameters.filter(isAnswer) : [];
    if (!answers.length) return guarded.has(rule.id) ? [] : [rule];
    return [{ ...rule, parameters: rule.parameters.filter((p) => !isAnswer(p)) }, ...(guarded.has(rule.id) ? [] : [{ ...rule, parameters: answers }])];
  });
  for (const rule of asked) {
    const tested = rule.parameters.filter((p) => p.operator.toUpperCase() !== 'VALUE' && ((input.expressions ? KEYWORD_393 : KEYWORD_OF)[p.origin] || (input.filters && p.origin === 'where') || (input.expressions && p.origin === 'expression')));
    const inside = input.filters && tested.length === 0 ? rule.parameters.find((p) => p.origin === 'expression') : undefined;
    if (inside) {
      const left = out(inside.lineStart);
      without.push({ ruleId: rule.id, reason: left ? `it stands only in code the rebuild leaves out: ${left.why}`
        : `it decides a value inside an expression at L${inside.lineStart} (COND, SWITCH or a truth value); the engine computes cases for IF, CASE, CHECK, WHILE and WHERE only` });
      continue;
    }
    if (tested.length === 0) {
      without.push({ ruleId: rule.id, reason: `no condition of the original reads it (${cut(rule.label, 80)}): there is no behaviour to exercise` });
      continue;
    }
    const carried = tested.filter((p) => !out(p.lineStart));
    if (carried.length === 0) {
      without.push({ ruleId: rule.id, reason: `it stands only in code the rebuild leaves out: ${out(tested[0].lineStart)!.why}` });
      continue;
    }
    if (cases.length >= MAX_RULE_CASES) {
      without.push({ ruleId: rule.id, reason: `past the first ${MAX_RULE_CASES} rule cases` });
      continue;
    }
    // The first carried place whose values the engine can compute; a rule written twice is one rule.
    const reasons: string[] = [];
    let made = false;
    const statementsOf = carried.filter((p) => !(input.expressions && p.origin === 'expression'));
    for (const line of [...new Set(statementsOf.map((p) => p.lineStart))]) {
      const r = boundaryCaseAt(input, declared, rule, statementsOf.filter((p) => p.lineStart === line));
      if (typeof r !== 'string') {
        cases.push(r);
        made = true;
        break;
      }
      if (!reasons.includes(r)) reasons.push(r);
    }
    // Every arm of an expression decides a value of its own, so each has its own case.
    const arms = new Map<string, RuleParameter[]>();
    for (const p of carried) if (!statementsOf.includes(p)) arms.set(armKey(p), [...(arms.get(armKey(p)) ?? []), p]);
    for (const params of arms.values()) {
      const r = boundaryCaseAt(input, declared, rule, params);
      if (typeof r === 'string') {
        if (!reasons.includes(r)) reasons.push(r);
      } else if (cases.length < MAX_RULE_CASES) {
        cases.push(r);
        made = true;
      } else if (!reasons.includes(PAST_LIMIT)) reasons.push(PAST_LIMIT);
    }
    // A rule with a case for one arm and none for another says so in the case it has.
    if (made && input.expressions && arms.size > 0 && reasons.length > 0) cases[cases.length - 1].description += ` Without a case of its own: ${reasons.slice(0, 3).join('; ')}.`;
    if (!made) without.push({ ruleId: rule.id, reason: `no boundary case: ${reasons.slice(0, 3).join('; ')}` });
  }
  const covered = new Set(cases.map((c) => c.trace.ruleId));
  return { cases, without: input.results ? without.filter((w, i) => !covered.has(w.ruleId) && !guarded.has(w.ruleId) && without.findIndex((o) => o.ruleId === w.ruleId) === i) : without };
}

/** What an arm gives at a point, as a plain value: a literal, a constant's, or a field the example sets; null where the engine does not know it. */
function resultAt(first: RuleParameter, point: Boundary['points'][number], constants: ReadonlyMap<string, string>): { set: Array<{ field: string; value: string }>; gives: string } | null {
  const arm = first.arm;
  if (!arm || point.earlier !== null || point.atoms.length > 0 || (!point.condition && !arm.last)) return null;
  const set = point.set.map(([field, value]) => ({ field, value }));
  if (arm.value === null) return { set, gives: point.condition ? 'X' : '' };
  const written = point.condition ? arm.value : arm.otherwise;
  if (written === null) return { set, gives: '' };
  const literal = /^(?:'((?:[^']|'')*)'|`([^`]*)`|(-?\d+))$/.exec(written.trim());
  if (literal) return { set, gives: (literal[1]?.replace(/''/g, "'") ?? literal[2] ?? literal[3]) };
  const name = written.trim().toUpperCase();
  const gives = constants.get(name) ?? FLAGS[name] ?? set.find((s) => s.field === name)?.value;
  return gives === undefined ? null : { set, gives };
}

/** What the code says about the currency of the amounts a case is built from; nothing where the engine reads no amount. */
function currencyWords(params: readonly RuleParameter[]): { name: string; text: string } {
  const said = params.flatMap((p) => p.currency
    ? [p.currency.by === 'name' ? `Currency: ${p.currency.code}, said only by the name ${p.currency.from}.` : `Currency: ${p.currency.code}, which the same condition asks for (${p.currency.from}).`]
    : p.caveat === CURRENCY_CAVEAT ? [`The code does not state the currency of the amount ${p.literal}.`] : []);
  const codes = [...new Set(params.flatMap((p) => (p.currency ? [p.currency.code] : [])))];
  if (said.length === 0) return { name: '', text: '' };
  return { name: codes.length > 0 ? ` (currency: ${codes.join(', ')})` : ' (currency not stated in the code)', text: ` ${[...new Set(said)].join(' ')}` };
}

const PAST_LIMIT = `further arms of the expression, past the first ${MAX_RULE_CASES} rule cases`;

/** An arm of an expression: written alike in two places it is one (the rule joined them), so one case stands for both. */
const armKey = (p: RuleParameter) => [p.conditionText, p.arm?.value ?? '', ...(p.arm?.earlier ?? [])].join('|').toUpperCase();

/** `bukrs = 'DE01' belnr = p_belnr` of a table expression as comparisons of the row's fields: `gt_item-bukrs = 'DE01' AND …`. */
function rowComparisons(table: string, inside: string): string | null {
  const t = tokenize(inside).filter((x) => !/^AND$/i.test(x.text));
  const starts = t.flatMap((x, i) => (x.text === '=' && i > 0 ? [i - 1] : []));
  if (starts[0] !== 0) return null;
  return starts.map((from, i) => `${table}-${t.slice(from, starts[i + 1] ?? t.length).map((x) => x.text).join(' ')}`).join(' AND ');
}

/** `line_exists( gt_item[ status = 'E' ] )` asks for a row: read as the comparisons of the one row the case puts into the table. */
function withRows(text: string): { text: string; tables: string[] } {
  const tables: string[] = [];
  const out = text.replace(/\bline_exists\(\s+([^\s[\]()]+)\[\s+((?:[^[\]'`]|'(?:[^']|'')*'|`[^`]*`)*?)\s+\]\s+\)/gi, (whole, table: string, inside: string) => {
    const said = rowComparisons(table, inside);
    if (!said) return whole;
    tables.push(table.toUpperCase());
    return `( ${said} )`;
  });
  return { text: out, tables };
}

const MISSING_ROW: Readonly<Record<NonNullable<RuleParameter['row']>['missing'], string>> = {
  assign: 'the ASSIGN finds no row and sets sy-subrc to 4',
  exists: 'line_exists is false',
  index: 'line_index gives 0',
  optional: 'there is no such row and the expression gives an initial value (OPTIONAL)',
  default: 'there is no such row and the expression gives its DEFAULT',
  error: 'there is no such row and ABAP raises CX_SY_ITAB_LINE_NOT_FOUND',
};
const FOUND_ROW: Readonly<Partial<Record<NonNullable<RuleParameter['row']>['missing'], string>>> = {
  assign: 'the ASSIGN takes the row and sets sy-subrc to 0',
  exists: 'line_exists is true',
  index: 'line_index gives the number of the row',
};

/** What an expression gives, in words: "GS_ITEM-RATE is '0.92'". */
function givenWords(target: string | undefined, value: string | null, constants: ReadonlyMap<string, string>): string {
  if (value !== null && /^THROW\b/i.test(value)) return `the expression raises the exception (${cut(value, 80)})`;
  return `${target ? target.toUpperCase() : 'the value of the expression'} is ${value === null ? 'initial (the expression has no ELSE)' : `${cut(value, 80)}${constants.has(value.toUpperCase()) ? ` (${valueWord(constants.get(value.toUpperCase())!)})` : ''}`}`;
}

function armWords(p: RuleParameter, holdsHere: boolean, earlier: string | null, constants: ReadonlyMap<string, string>): string {
  const arm = p.arm!;
  const target = p.gives?.target;
  if (earlier !== null) return `an earlier condition of the expression (${cut(earlier, 80)}) already holds: this one is not asked`;
  const where = `the condition at L${p.lineStart} ${holdsHere ? 'holds' : 'does not hold'}`;
  if (arm.value === null) return `${where}: ${target ? target.toUpperCase() : 'the value of the expression'} is ${holdsHere ? 'true' : 'false'}`;
  if (holdsHere) return `${where}: ${givenWords(target, arm.value, constants)}`;
  return arm.last ? `${where}: ${givenWords(target, arm.otherwise, constants)}` : `${where}: the expression goes on to its next condition`;
}

function boundaryCaseAt(input: RuleCaseInput, declared: Declared, rule: BusinessRule, params: readonly RuleParameter[]): EngineCaseDraft | string {
  const { statements } = input;
  const first = params[0];
  const filter = first.origin === 'where';
  const row = first.row;
  const inArm = first.arm !== undefined;
  const at = row || inArm
    ? statements.findIndex((s) => s.lineStart <= first.lineStart && first.lineStart <= s.lineEnd)
    : filter ? filterStatement(statements, first) : statements.findIndex((s) => s.lineStart === first.lineStart && s.keyword === KEYWORD_393[first.origin]);
  const where = `L${first.lineStart}`;
  if (at < 0) return `the condition at ${where} was not found as a statement of its own`;
  const branching = first.origin === 'if' || first.origin === 'elseif' || first.origin === 'when';
  const chain = branching ? chainOf(statements, at) : null;
  const arm = chain?.arms.find((a) => a.at === at) ?? null;
  if (branching && !arm) return `the branches around ${where} could not be read`;
  const rows = new Set<string>(row ? [row.table.toUpperCase()] : []);
  const readRows = (t: string): string => {
    if (!input.expressions) return t;
    const r = withRows(t);
    r.tables.forEach((x) => rows.add(x));
    return r.text;
  };
  const written = (a: Arm) => (chain?.selector ? whenCondition(chain.selector, a.condition) : readRows(a.condition));
  const asWritten = arm ? (chain?.selector ? written(arm) : arm.condition) : filter || inArm || first.origin === 'assert' ? first.conditionText : oneLine(statements[at].text.replace(/^(?:CHECK|WHILE)\s+/i, ''));
  const text = arm ? written(arm) : row ? rowComparisons(row.table, asWritten) ?? asWritten : readRows(asWritten);
  // Read as a row's fields, the values no longer stand at their offsets: the value names the comparison.
  const moved = text !== asWritten;
  const cond = parseCondition(text, filter);
  if (!cond) return `the condition at ${where} is not one the engine computes values for (${cut(text, 100)})`;
  const before = arm ? chain!.arms.slice(0, chain!.arms.indexOf(arm)) : [];
  const earlier = inArm ? first.arm!.earlier.map((t) => parseCondition(readRows(t))) : before.map((a) => parseCondition(written(a)));
  if (earlier.includes(null)) return `an earlier ${inArm ? 'condition of the expression' : 'arm of the chain'} at ${where} is not one the engine computes values for`;
  const conditions = [cond, ...(earlier as Cond[])];
  const examples: EngineCaseDraft['examples'] = [];
  const said: string[] = [];
  const seen = new Set<Cond>();
  for (const p of params) {
    // A WHEN is rewritten as comparisons on the selector: its value names the comparison, elsewhere the offset does.
    const comparisons = leavesOf(cond).filter((l): l is Leaf => l.k === 'cmp' || l.k === 'match');
    const leaf = moved
      ? comparisons.find((l) => !seen.has(l) && (p.values.length > 0
        ? l.k === 'cmp' && [...valuesIn(l.a, declared), ...valuesIn(l.b, declared)].some((v) => p.values.includes(v))
        : operandsOf(l).flatMap((e) => namesOf(e)).includes((p.subject ?? '').toUpperCase())))
      : chain?.selector
      ? comparisons.find((l) => l.k === 'cmp' && p.values.some((v) => valuesIn(l.b, declared).includes(v)) && !seen.has(l))
      : comparisons.find((l) => p.valueOffset >= l.start && p.valueOffset < l.end);
    if (!leaf || seen.has(leaf)) continue;
    seen.add(leaf);
    if (seen.size > MAX_COMPARISONS) {
      said.push(`the comparisons past the first ${MAX_COMPARISONS} of this condition are not varied`);
      break;
    }
    const b = boundaryOf(cond, leaf, earlier as Cond[], declared);
    const leafText = text.slice(leaf.start, leaf.end);
    if (typeof b === 'string') {
      said.push(`"${cut(leafText, 80)}": ${b}`);
      continue;
    }
    for (const point of b.points) {
      // A field only asked whether it is initial has no value to name: it is filled or not.
      const compared = new Set(conditions.flatMap((c) => leavesOf(c)).flatMap((l) => (l.k === 'cmp' ? [...namesOf(l.a), ...namesOf(l.b)] : l.k === 'match' ? [l.name] : [])));
      const set = point.set.map(([n, v]) => `${n} ${v === '' ? 'initial' : compared.has(n) ? `= ${filter || inArm ? keyWord(v, n, conditions) : valueWord(v)}` : 'filled (not initial)'}`).join(', ');
      const atoms = point.atoms.map(([a, v]) => `"${a}" ${v ? 'true' : 'not true'}`).join(', ');
      const taken = point.earlier !== null && !inArm ? before[point.earlier] : null;
      const result = inArm
        ? armWords(first, point.condition, point.earlier !== null ? first.arm!.earlier[point.earlier] : null, declared.constants)
        : row
        ? point.condition ? `${row.table.toUpperCase()} has the row: ${FOUND_ROW[row.missing] ?? 'the table expression gives it'}` : `${row.table.toUpperCase()} has no row that fits: ${MISSING_ROW[row.missing]}`
        : first.origin === 'assert'
        ? `the ASSERT at ${where} ${point.condition ? 'holds: processing goes on' : `does not hold: ${first.checkpoint ? `the program ends with the runtime error ASSERTION_FAILED where the checkpoint group ${first.checkpoint} is set to abort, and goes on where it is not` : 'the program ends with the runtime error ASSERTION_FAILED'}`}`
        : filter
        ? `the filter at ${where} ${point.condition ? 'holds' : 'does not hold'}: ${(FILTERED[statements[at].keyword.toUpperCase()] ?? READ)[point.condition ? 0 : 1]}`
        : taken
        ? `the earlier test at L${taken.line} (${cut(taken.condition, 80)}) already holds: the original runs its branch — ${branchWords(statements, taken)}`
        : arm
          ? point.condition
            ? `the condition at ${where} holds: the original runs the branch — ${branchWords(statements, arm)}`
            : `the condition at ${where} does not hold: ${otherwiseWords(statements, chain!, arm)}`
          : first.origin === 'while'
            ? `the loop condition at ${where} ${point.condition ? 'holds: the loop runs another pass' : 'does not hold: the loop ends'}`
            : `the CHECK at ${where} ${point.condition ? 'holds: processing goes on' : 'does not hold: the original leaves the loop pass or the routine there'}`;
      const given = input.results && inArm && rows.size === 0 ? resultAt(first, point, declared.constants) : null;
      examples.push({ input: `${set}${atoms ? `; ${atoms}` : ''}`, expected: result, ...(given ? { result: given } : {}) });
    }
  }
  if (examples.length === 0) return said[0] ?? `the test at ${where} is not a comparison the engine computes values for (${cut(text, 100)})`;
  const quote = (input.sourceLines[first.lineStart - 1] ?? text).trim();
  const lines = [{ start: first.lineStart, end: first.lineEnd }];
  const subject = first.subject?.toLowerCase();
  // The constant a condition reads stands beside it in the rule, with what is known about its amount.
  const read = new Set(tokenize(params.map((p) => p.conditionText).join(' ')).map((t) => t.text.toUpperCase()));
  const constants = rule.parameters.filter((p) => p.origin === 'constant' && !!p.subject && read.has(p.subject.toUpperCase()));
  const stated = params.some((p) => p.currency);
  const currency = input.expressions ? currencyWords(stated ? params : [...params, ...constants]) : { name: '', text: '' };
  return {
    kind: 'rule-boundary',
    family: 'rule',
    trace: { basis: 'business-rule', ruleId: rule.id, ...(subject ? { field: subject } : {}), lines, quote },
    derivedFrom: { kind: 'rule', ref: rule.id, lines, quote },
    name: `${rule.id}: ${row ? `the row the original picks from ${row.table}:` : filter ? "the records the original's filter lets through and leaves out:" : inArm ? "the value the original's expression gives at the boundary of" : first.origin === 'assert' ? "the original's ASSERT at the boundary of" : "the original's branch at the boundary of"} "${cut(asWritten, 90)}"${currency.name}`,
    description: `${row ? `The original picks a row of ${row.table} at ${where}` : filter ? `The original processes only the records its filter at ${where} lets through` : `The original decides at ${where}`}: ${cut(asWritten, 240)}.${rows.size > 0 ? ` ${[...rows].join(' and ')} ${rows.size === 1 ? 'holds' : 'hold'} one row, with the values named here.` : ''} The values stand just below, at and just above the point where the answer changes (or equal and different), computed from the condition; every other field has a value under which this comparison alone decides. A field the condition reads that is no input of the target is handed in as the value the step before it would give.${said.length > 0 ? ` Not varied: ${said.join('; ')}.` : ''}${currency.text}`,
    examples,
  };
}

/* ------------------------------------------------- calls that fail unnoticed */

/** Statements that open or close the lines a call's `sy-subrc` can still be read in. */
const ROUTINE_EDGE = new Set([
  'FORM', 'ENDFORM', 'METHOD', 'ENDMETHOD', 'FUNCTION', 'ENDFUNCTION', 'MODULE', 'ENDMODULE', 'CLASS', 'ENDCLASS',
  'INITIALIZATION', 'START-OF-SELECTION', 'END-OF-SELECTION', 'TOP-OF-PAGE', 'END-OF-PAGE', 'LOAD-OF-PROGRAM',
]);
const isEdge = (s: AbapStatement) => ROUTINE_EDGE.has(s.keyword) || /^AT\s+(?:SELECTION-SCREEN|LINE-SELECTION|USER-COMMAND|PF\d)/i.test(s.text);
/** Statements that set `sy-subrc` themselves: what is read after them is not the call's. */
const SETS_SUBRC = new Set([
  'CALL', 'SELECT', 'READ', 'LOOP', 'ENDLOOP', 'ENDSELECT', 'UPDATE', 'INSERT', 'MODIFY', 'DELETE', 'ASSIGN', 'AUTHORITY-CHECK', 'PERFORM', 'SUBMIT', 'OPEN',
  'FETCH', 'IMPORT', 'FIND', 'REPLACE', 'SEARCH', 'SCAN', 'SORT', 'COMMIT', 'GET', 'SET', 'EXEC', 'CREATE',
]);
const LOOPS: Readonly<Record<string, string>> = { ENDLOOP: 'LOOP', ENDDO: 'DO', ENDWHILE: 'WHILE' };
const TARGET = String.raw`@?(?:DATA\(\s*)?(<?[\w/]+>?(?:-[\w/]+)*(?:\[\])?)`;

interface SilentCall {
  what: string;
  how: string;
  /** What the failure leaves untouched, upper case. */
  results: string[];
}

/** The part of a statement's text one of its sections holds (`IMPORTING …` up to the next section). */
function section(text: string, name: string, others: string): string {
  return new RegExp(`\\b${name}\\b([\\s\\S]*?)(?=\\b(?:${others})\\b|$)`, 'i').exec(text)?.[1] ?? '';
}
const FM_SECTIONS = 'EXPORTING|IMPORTING|TABLES|CHANGING|EXCEPTIONS|PARAMETER-TABLE|EXCEPTION-TABLE';
const actuals = (part: string) => [...part.matchAll(new RegExp(String.raw`[\w/]+\s*=\s*${TARGET}`, 'g'))].map((m) => m[1].toUpperCase());

/** Does a later statement of the routine (of the source, for a global name) read this object? */
function readLater(statements: readonly AbapStatement[], from: number, name: string): boolean {
  const re = new RegExp(`(?<![\\w-])${name.replace(/[\[\]/\\^$*+?.()|{}]/g, '\\$&')}(?![\\w])`, 'i');
  return statements.slice(from + 1).some((s) => !/^(?:CLEAR|REFRESH|FREE|DATA|TABLES)\b/i.test(s.text) && !/^CALL\s+FUNCTION\b/i.test(s.text) && re.test(maskLiterals(s.text)));
}

/** Is `sy-subrc` read before another statement sets it, or the routine ends? */
function subrcRead(statements: readonly AbapStatement[], at: number): boolean {
  for (let i = at + 1; i < statements.length; i++) {
    const s = statements[i];
    if (isEdge(s)) return false;
    if (/\bsy(?:st)?-subrc\b/i.test(maskLiterals(s.text))) return true;
    if (SETS_SUBRC.has(s.keyword)) return false;
  }
  return false;
}

/** The external call of a statement when the original does not notice that it failed; null otherwise. */
function silentCallOf(statements: readonly AbapStatement[], at: number, forms: ReadonlySet<string>): SilentCall | null {
  const s = statements[at];
  const text = oneLine(s.text);
  const code = maskLiterals(text);
  if (s.keyword === 'PERFORM' && /\bIF\s+FOUND$/i.test(code)) {
    const m = /^PERFORM\s+(?:\(\s*([\w/-]+)\s*\)|([\w/-]+))/i.exec(text);
    if (m?.[2] && forms.has(m[2].toUpperCase()) && !/\bPROGRAM\b/i.test(code)) return null;
    const changing = section(text, 'CHANGING', 'USING|TABLES|IF\\s+FOUND');
    return {
      what: `the routine ${m?.[1] ? `named in ${m[1].toUpperCase()} at runtime` : m?.[2]?.toUpperCase() ?? ''}`,
      how: 'is not found, and IF FOUND skips the call without a word',
      results: changing.split(/\s+/).filter((x) => /^<?[\w/]/.test(x)).map((x) => x.toUpperCase()),
    };
  }
  if (s.keyword === 'CALL' && /^CALL\s+FUNCTION\b/i.test(text)) {
    const name = /^CALL\s+FUNCTION\s+(?:'([^']+)'|([\w/-]+))/i.exec(text);
    const label = name?.[1] ? `the function module ${name[1].toUpperCase()}` : `the function module named in ${name?.[2]?.toUpperCase() ?? ''} at runtime`;
    const results = [...actuals(section(text, 'IMPORTING', FM_SECTIONS)), ...actuals(section(text, 'CHANGING', FM_SECTIONS))];
    const tables = actuals(section(text, 'TABLES', FM_SECTIONS));
    const exceptions = /\bEXCEPTIONS\b/i.test(code);
    if (exceptions && !subrcRead(statements, at)) return { what: label, how: 'raises one of its EXCEPTIONS, and nothing reads sy-subrc after the call', results: [...results, ...tables] };
    if (!exceptions && name?.[1] && /^(?:\/\w+\/)?BAPI_/i.test(name[1]) && !/^BAPI_TRANSACTION_/i.test(name[1])) {
      const ret = [...text.matchAll(new RegExp(String.raw`\bRETURN\w*\s*=\s*${TARGET}`, 'gi'))].map((m) => m[1].toUpperCase());
      if (ret.some((r) => readLater(statements, at, r))) return null;
      return { what: label, how: `reports an error in its RETURN${ret.length > 0 ? ` (${ret.join(', ')}), which nothing reads` : ', which the call does not take'}`, results: [...results, ...tables.filter((t) => !ret.includes(t))] };
    }
    return null;
  }
  if (s.keyword === 'CALL' && /^CALL\s+TRANSACTION\b/i.test(text)) {
    if (subrcRead(statements, at)) return null;
    const messages = new RegExp(String.raw`\bMESSAGES\s+INTO\s+${TARGET}`, 'i').exec(text)?.[1]?.toUpperCase() ?? null;
    if (messages && readLater(statements, at, messages)) return null;
    return { what: `the transaction ${/^CALL\s+TRANSACTION\s+'?([\w/-]+)/i.exec(text)?.[1]?.toUpperCase() ?? ''}`, how: `ends with an error, and nothing reads sy-subrc${messages ? ` or ${messages}` : ''} after the call`, results: [] };
  }
  if (s.keyword === 'SELECT' && /^SELECT\s+SINGLE\b/i.test(code) && !s.nativeSql) {
    if (subrcRead(statements, at)) return null;
    const table = /\bFROM\s+([\w/]+)/i.exec(code)?.[1]?.toUpperCase() ?? 'the table';
    const into = /\bINTO\s+(?:CORRESPONDING\s+FIELDS\s+OF\s+)?([\s\S]*?)(?=\s+(?:FROM|WHERE|UP\s+TO|BYPASSING|CLIENT|CONNECTION)\b|$)/i.exec(text)?.[1] ?? '';
    const results = [...into.matchAll(new RegExp(TARGET, 'g'))].map((m) => m[1].toUpperCase()).filter((n) => n !== 'DATA');
    if (results.length === 0) return null;
    return { what: `the SELECT SINGLE on ${table}`, how: 'finds no row, and nothing reads sy-subrc after it', results };
  }
  if (s.keyword === 'AUTHORITY-CHECK') {
    if (subrcRead(statements, at)) return null;
    return { what: `the AUTHORITY-CHECK on ${/OBJECT\s+'([^']+)'/i.exec(text)?.[1] ?? 'its object'}`, how: 'answers "not authorized", and nothing reads sy-subrc after it', results: [] };
  }
  return null;
}

/** The loop around a statement, when the results still hold the pass before: the loop's line, or null. */
function staleFrom(statements: readonly AbapStatement[], at: number, name: string): number | null {
  const base = name.split('-')[0].toUpperCase();
  const whole = new RegExp(`(?<![\\w-])(?:${[name, base].map((n) => n.replace(/[\[\]/\\^$*+?.()|{}]/g, '\\$&')).join('|')})(?![\\w-])`, 'i');
  let depth = 0;
  for (let i = at - 1; i >= 0; i--) {
    const s = statements[i];
    if (isEdge(s)) return null;
    if (LOOPS[s.keyword]) depth++;
    else if (s.keyword === 'LOOP' || s.keyword === 'DO' || s.keyword === 'WHILE') {
      // A loop that fills the object itself (LOOP AT … INTO it, a header line) starts each pass with a new value.
      if (depth === 0) return whole.test(maskLiterals(s.text)) ? null : s.lineStart;
      depth--;
    } else if (depth === 0 && (new RegExp(`^(?:CLEAR|REFRESH)\\b`, 'i').test(s.text) || /^[\w/<>-]+\s*=\s/.test(s.text)) && whole.test(maskLiterals(s.text).split(/\s=\s/)[0])) return null;
  }
  return null;
}

export interface DependencyCaseInput {
  statements: readonly AbapStatement[];
  sourceLines: readonly string[];
  notCarried: readonly LinesNotCarried[];
  /** The rule on a line, for the words (`BR-002 reads it`). */
  ruleOnLine(line: number): string | null;
}

/** One case per external call whose failure the original does not notice — see the file comment. */
export function dependencyFailureCases(input: DependencyCaseInput): { cases: EngineCaseDraft[]; dropped: string[]; notCarried: Array<{ line: number; what: string; why: string }> } {
  const { statements } = input;
  const constants = constantsOf(statements);
  const forms = new Set(statements.filter((s) => s.keyword === 'FORM').map((s) => (/^FORM\s+([\w/-]+)/i.exec(s.text)?.[1] ?? '').toUpperCase()));
  const cases: EngineCaseDraft[] = [];
  const dropped: string[] = [];
  const left: Array<{ line: number; what: string; why: string }> = [];
  let macro = false;
  for (let i = 0; i < statements.length; i++) {
    const s = statements[i];
    if (s.keyword === 'DEFINE') macro = true;
    if (s.keyword === 'END-OF-DEFINITION') macro = false;
    if (macro) continue;
    const call = silentCallOf(statements, i, forms);
    if (!call) continue;
    const readers = readersOf(statements, i, call.results);
    // The original tests the result for "nothing came back" itself: the failure is noticed.
    if (s.keyword !== 'PERFORM' && readers.some((r) => r.cond && leavesOf(r.cond).some((l) => l.k === 'initial' && call.results.includes(l.name)))) continue;
    const label = `${call.what} (L${s.lineStart})`;
    const gone = input.notCarried.find((n) => s.lineStart >= n.lineStart && s.lineStart <= n.lineEnd);
    if (gone) {
      left.push({ line: s.lineStart, what: call.what, why: gone.why });
      continue;
    }
    if (cases.length >= MAX_DEPENDENCY_CASES) {
      dropped.push(label);
      continue;
    }
    const stay = call.results.length > 0 ? call.results.join(', ') : null;
    const env: Env = { constants, fields: new Map(call.results.map((r) => [r, ''])), atoms: new Map() };
    const next = readers.slice(0, 3).map((r) => readerWords(statements, r, env, input.ruleOnLine));
    const goesOn = statements[i + 1] && !isEdge(statements[i + 1]) ? `the original goes on at L${statements[i + 1].lineStart}` : 'the original ends the routine there as if the call had succeeded';
    const examples: EngineCaseDraft['examples'] = [
      {
        input: `${call.what} ${call.how}${stay ? `; ${stay} initial before the call` : ''}`,
        expected: `no error and no refusal: ${goesOn}${stay ? `; ${stay} stays initial (0 or blank)` : ''}${next.length > 0 ? `; ${next.join('; ')}` : ''}`,
      },
    ];
    const stale = call.results.map((r) => ({ r, loop: staleFrom(statements, i, r) })).filter((x): x is { r: string; loop: number } => x.loop !== null);
    if (stale.length > 0) {
      const names = stale.map((x) => x.r).join(', ');
      examples.push({
        input: `the same failure for the second record of the loop at L${stale[0].loop}, after the call succeeded for the first`,
        expected: `${names} still ${stale.length === 1 ? 'holds the value' : 'hold the values'} of the first record — the original does not clear ${stale.length === 1 ? 'it' : 'them'} in the loop — and the second record is processed with ${stale.length === 1 ? 'it' : 'them'}`,
      });
    }
    cases.push({
      kind: 'dependency-failure',
      family: 'dependency',
      trace: {
        basis: 'external-call',
        ...(call.results[0] ? { field: call.results[0].toLowerCase() } : {}),
        lines: [{ start: s.lineStart, end: s.lineEnd }, ...readers.slice(0, 3).map((r) => ({ start: statements[r.at].lineStart, end: statements[r.at].lineEnd }))],
        quote: (input.sourceLines[s.lineStart - 1] ?? s.text).trim(),
      },
      name: `When ${call.what} fails, the original goes on without noticing (L${s.lineStart})`,
      description: `${call.what[0].toUpperCase()}${call.what.slice(1)} at L${s.lineStart} ${call.how}. The original neither stops nor reports it. This is what the program does today, not a recommendation: the case shows the behaviour, so that keeping or changing it is a decision and not an accident of the rebuild.`,
      examples,
    });
  }
  return { cases, dropped, notCarried: left };
}

interface Reader {
  at: number;
  cond: Cond | null;
  text: string;
}

/** The conditions after a call, in its routine, that read one of its results, up to the statement that sets the result again. */
function readersOf(statements: readonly AbapStatement[], at: number, results: readonly string[]): Reader[] {
  const out: Reader[] = [];
  if (results.length === 0) return out;
  const reads = (text: string) => results.some((r) => new RegExp(`(?<![\\w-])${r.replace(/[\[\]/\\^$*+?.()|{}]/g, '\\$&')}(?!\\w)`, 'i').test(maskLiterals(text)));
  for (let i = at + 1; i < statements.length; i++) {
    const s = statements[i];
    if (isEdge(s)) break;
    if (s.keyword !== 'IF' && s.keyword !== 'ELSEIF' && s.keyword !== 'CHECK') continue;
    const text = oneLine(s.text.replace(/^(?:IF|ELSEIF|CHECK)\s+/i, ''));
    if (reads(text)) out.push({ at: i, cond: parseCondition(text), text });
  }
  return out;
}

/** "at L115 the condition … (BR-002) does not hold then: the ELSE branch runs — L118: gv_ok = abap_true". */
function readerWords(statements: readonly AbapStatement[], r: Reader, env: Env, ruleOnLine: (line: number) => string | null): string {
  const s = statements[r.at];
  const rule = ruleOnLine(s.lineStart);
  const name = `the condition at L${s.lineStart}${rule ? ` (${rule})` : ''}, ${cut(r.text, 120)}`;
  const answer = r.cond ? holds(r.cond, env) : null;
  if (answer === null) return `${name}, is asked with that value`;
  if (s.keyword === 'CHECK') return `${name}, ${answer ? 'holds' : 'does not hold'} with that value`;
  const chain = chainOf(statements, r.at);
  const arm = chain.arms.find((a) => a.at === r.at);
  const before = arm && chain.arms.indexOf(arm) > 0 ? ' unless an earlier test of the chain holds' : '';
  if (!arm) return `${name}, ${answer ? 'holds' : 'does not hold'} with that value`;
  return answer
    ? `${name}, holds with that value:${before ? `${before},` : ''} the original runs its branch — ${branchWords(statements, arm)}`
    : `${name}, does not hold with that value:${before ? `${before},` : ''} ${otherwiseWords(statements, chain, arm)}`;
}
