import type { ParsedSource } from '../engine4/parsed-source';
import type { Statement } from '../engine4/statements';
import { symbols } from '../engine4/symbols';
import { closes, constantOf, unitsOf, type DecidingCondition, type DecidingTest, type Known, type Unit } from './deciding-conditions';

/**
 * Limits inside an ABAP SQL statement (engine 6b, 3.9.4). Two places compare with a fixed value and were not read:
 *
 *   - `HAVING SUM( dmbtr ) > 10000`: which groups the read returns at all;
 *   - `CASE WHEN klimk >= 100000 THEN 'A' … END` and `CASE ctlpc WHEN '001' THEN …`: the value a column gets.
 *
 * Only a comparison that names a fixed value is one: a comparison of two columns, with a field of the program or with
 * nothing (`IS NULL`, `= ''`, `= 0`) says no limit. Native SQL (`EXEC SQL`, ADBC) is text the reader does not take apart.
 */

const COMPARISON = /^(?:=|<>|><|<|>|<=|>=|EQ|NE|LT|GT|LE|GE)$/;
const SPELLED: Readonly<Record<string, string>> = { EQ: '=', NE: '<>', '><': '<>', LT: '<', LE: '<=', GT: '>', GE: '>=' };
const OPPOSITE: Readonly<Record<string, string>> = { '=': '<>', '<>': '=', '<': '>=', '>=': '<', '>': '<=', '<=': '>' };
/** `10000 < SUM( x )` is `SUM( x ) > 10000`. */
const MIRRORED: Readonly<Record<string, string>> = { '=': '=', '<>': '<>', '<': '>', '>': '<', '<=': '>=', '>=': '<=' };
/** The clause after a `HAVING`. */
const AFTER_HAVING = /^(?:ORDER|INTO|APPENDING|UNION|INTERSECT|EXCEPT|UP|OFFSET|BYPASSING|CLIENT|PRIVILEGED|CONNECTION|%_HINTS)$/;
const EMPTY = /^['`](?:X|x|-|\s*)['`]$|^['`]?0+(?:[.,]0+)?['`]?$/;
const AGGREGATE = /^(?:SUM|MIN|MAX|AVG)$/;

const isWord = (u: Unit | undefined, word: string): boolean => u?.kind === 'name' && u.up === word;

/** Every `HAVING` limit and every `CASE` arm of the ABAP SQL statements that names a fixed value, in source order. */
export function sqlLimits(parsed: ParsedSource): DecidingCondition[] {
  const sql = parsed.statements.filter((s) => s.context === 'abap' && /^(?:Select|SelectLoop|OpenCursor|With)$/.test(s.kind));
  if (!sql.length) return [];
  const known: Known = { table: symbols(parsed.statements, parsed.tree), itabs: new Set(), reads391: true };
  return sql.flatMap((s) => {
    const units = unitsOf(s.tokens);
    return [...havingOf(parsed, known, s, units), ...casesOf(parsed, known, s, units)];
  });
}

function havingOf(parsed: ParsedSource, known: Known, s: Statement, units: readonly Unit[]): DecidingCondition[] {
  const out: DecidingCondition[] = [];
  units.forEach((u, i) => {
    if (!isWord(u, 'HAVING')) return;
    let end = i + 1;
    for (let depth = 0; end < units.length; end += 1) {
      if (units[end].text === '(') depth += 1;
      else if (units[end].text === ')' && (depth -= 1) < 0) break;
      else if (depth === 0 && units[end].kind === 'name' && AFTER_HAVING.test(units[end].up)) break;
    }
    const condition = units.slice(i + 1, end);
    const tests = limitsIn(known, s, condition, parsed.source);
    if (tests.length) out.push({ statement: s.index, origin: 'where', text: textOf(condition, parsed.source), tests });
  });
  return out;
}

function casesOf(parsed: ParsedSource, known: Known, s: Statement, units: readonly Unit[]): DecidingCondition[] {
  const out: DecidingCondition[] = [];
  let count = 0;
  units.forEach((u, i) => {
    if (!isWord(u, 'CASE') || units[i - 1]?.text === '=') return;
    const arms: Array<{ when: number; then: number; to: number }> = [];
    let depth = 0;
    let end = -1;
    for (let k = i; k < units.length && end < 0; k += 1) {
      if (isWord(units[k], 'CASE')) depth += 1;
      else if (isWord(units[k], 'END') && (depth -= 1) === 0) end = k;
      else if (depth !== 1) continue;
      else if (isWord(units[k], 'WHEN')) { if (arms.length) arms[arms.length - 1].to = k; arms.push({ when: k, then: -1, to: -1 }); }
      else if (isWord(units[k], 'THEN') && arms.length) arms[arms.length - 1].then = k;
      else if (isWord(units[k], 'ELSE') && arms.length) arms[arms.length - 1].to = k;
    }
    if (end < 0 || !arms.length) return;
    const last = arms[arms.length - 1];
    if (last.to < 0) last.to = end;
    const operand = units.slice(i + 1, arms[0].when);
    const target = aliasAfter(units, end);
    const expression = `${s.index}.sql${(count += 1)}`;
    for (const arm of arms) {
      if (arm.then < 0 || arm.to <= arm.then + 1) continue;
      const condition = units.slice(arm.when + 1, arm.then);
      const value = units.slice(arm.then + 1, arm.to);
      const place = { row: units[arm.when].token.row, endRow: value[value.length - 1].token.row, target, value: textOf(value, parsed.source), expression };
      if (operand.length) {
        const fixed = condition.length === 1 && operand.length === 1 && operand[0].kind === 'name' ? fixedValue(known, condition[0], s.index) : null;
        if (!fixed) continue;
        out.push({ statement: s.index, origin: 'expression', text: `${operand[0].text} = ${fixed.text}`, tests: [{ subject: operand[0].text, operator: '=', values: [fixed], at: operand[0].text.length + 3 }], arm: place });
        continue;
      }
      const tests = limitsIn(known, s, condition, parsed.source, true);
      if (tests.length) out.push({ statement: s.index, origin: 'expression', text: textOf(condition, parsed.source), tests, arm: place });
    }
  });
  return out;
}

/** The comparisons with a fixed value in a condition; both sides may be written first. */
function limitsIn(known: Known, s: Statement, condition: readonly Unit[], source: string, inCase = false): DecidingTest[] {
  const out: DecidingTest[] = [];
  let from = 0;
  let between = false;
  const parts: Unit[][] = [];
  condition.forEach((u, i) => {
    if (isWord(u, 'BETWEEN')) between = true;
    if (!isWord(u, 'AND') && !isWord(u, 'OR')) return;
    if (between && u.up === 'AND') { between = false; return; }
    parts.push(condition.slice(from, i));
    from = i + 1;
  });
  parts.push(condition.slice(from));
  for (let part of parts) {
    let negated = false;
    const balance = () => part.reduce((d, u) => d + (u.text === '(' ? 1 : u.text === ')' ? -1 : 0), 0);
    for (;;) {
      if (isWord(part[0], 'NOT')) { negated = !negated; part = part.slice(1); }
      else if (part[0]?.text === '(') part = part.slice(1);
      else if (part[part.length - 1]?.text === ')' && balance() < 0) part = part.slice(0, -1);
      else break;
    }
    const at = part.findIndex((u) => COMPARISON.test(u.up));
    if (at < 1) continue;
    const left = part.slice(0, at);
    const right = part.slice(at + 1);
    const spelled = SPELLED[part[at].up] ?? part[at].up;
    const first = left.length === 1 ? fixedValue(known, left[0], s.index) : null;
    const second = right.length === 1 ? fixedValue(known, right[0], s.index) : null;
    const value = second ?? first;
    const subject = second ? subjectOf(left) : subjectOf(right);
    // In a HAVING without `@` a lone name behind the value may be a variable of the program; an aggregate never is.
    if (!subject || !value || (first && second) || (first && !inCase && right.length === 1)) continue;
    const place = (second ? right : left)[0];
    const op = second ? spelled : MIRRORED[spelled];
    out.push({ subject, operator: negated ? OPPOSITE[op] : op, values: [value], at: textOf([condition[0], { ...place, end: place.token.offset }], source).length });
  }
  return out;
}

/** A column, or the column an aggregate adds up; `COUNT( * )` has none. */
function subjectOf(left: readonly Unit[]): string | null {
  if (left.length === 1) return left[0].kind === 'name' ? left[0].text : null;
  if (left[1]?.text !== '(' || closes(left, 1) !== left.length - 1) return null;
  if (left[0].up === 'COUNT') return 'COUNT( * )';
  const inside = left.slice(2, -1).filter((u) => !isWord(u, 'DISTINCT'));
  return AGGREGATE.test(left[0].up) && inside.length === 1 && inside[0].kind === 'name' ? inside[0].text : null;
}

/** A literal that is neither blank, a mark nor zero, or a constant of the source. */
function fixedValue(known: Known, u: Unit, at: number): { text: string; declaredAt: number | null } | null {
  if (u.kind === 'literal' || u.kind === 'number') return EMPTY.test(u.text) ? null : { text: u.text, declaredAt: null };
  const constant = u.kind === 'name' ? constantOf(known, u.up, at) : null;
  return constant ? { text: u.text, declaredAt: constant.row } : null;
}

/** `END AS class`, `SUM( CASE … END ) AS big`: the column the value goes into. */
function aliasAfter(units: readonly Unit[], end: number): string | null {
  let k = end + 1;
  while (units[k]?.text === ')') k += 1;
  return isWord(units[k], 'AS') && units[k + 1]?.kind === 'name' ? units[k + 1].text : null;
}

const textOf = (units: readonly Unit[], source: string): string =>
  source.slice(units[0].token.offset, units[units.length - 1].end).replace(/\s+/g, ' ');
