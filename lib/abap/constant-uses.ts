import type { AbapStatement, SourceRange } from './statement-reader';
import { sourceForEngine } from './input-hygiene';
import { readReachability } from './reachability';
import { tablesOfRun } from './run-reading';
import { reachesAChange } from './value-reach';
import { engineReads390Apply } from './engine-reads-390-gate';
import { engineReads392Apply } from './engine-reads-392-gate';

/* ------------------------------------------------- what a constant does */

/**
 * One place a constant that no condition tests is used for something a business reader would call a decision
 * (roadmap 3.0.21, owner decision 22.10.2026): `filter` — it narrows what the program reads (a WHERE of a SELECT, a
 * LOOP, a DELETE or an UPDATE, a READ TABLE … WITH KEY); `sets` — the program writes it into what it creates or
 * changes (an assignment, a component of a VALUE #( … ), a SET of an UPDATE). From 3.9.0 `filter` means the statement
 * reads the rows that equal the constant; `selects` is every other WHERE — `<> c`, `> c`, one side of an OR, the rows
 * of a DELETE or UPDATE; and `sets` stands only where the value demonstrably reaches a statement that changes data or a
 * call (`reachesAChange`), otherwise the program `assigns` it to a field.
 */
export interface ConstantUse extends SourceRange {
  kind: 'filter' | 'sets' | 'selects' | 'assigns';
  /** The routine the statement stands in, upper case, or null at program level. */
  routine: string | null;
}

/** The FORM, METHOD or FUNCTION block around a line, or null at program level. */
function routineAround(statements: readonly AbapStatement[], line: number): SourceRange | null {
  let start: number | null = null;
  for (const s of statements) {
    if (/^(?:FORM|METHOD|FUNCTION)$/i.test(s.keyword)) start = s.lineStart;
    else if (/^END(?:FORM|METHOD|FUNCTION)$/i.test(s.keyword)) {
      if (start !== null && line >= start && line <= s.lineEnd) return { lineStart: start, lineEnd: s.lineEnd };
      start = null;
    }
  }
  return null;
}

/** What a run of the source reaches, and the lines on which it changes a table. */
export interface RunFacts {
  reached(line: number): boolean;
  changes: ReadonlySet<number>;
  /** From engine 3.9.2 (`engine-reads-392-gate.ts`). */
  reads392?: boolean;
}

/** The run facts from engine 3.9.0; null before. */
export function runFactsOf(source: string, engineVersion: string | null): RunFacts | null {
  if (!engineReads390Apply(engineVersion)) return null;
  const { at } = readReachability(sourceForEngine(source, engineVersion));
  const changes = new Set(tablesOfRun(source, engineVersion).dependencies.filter((d) => d.access === 'write').map((d) => d.line));
  return { reached: (line) => at(line) === null, changes, reads392: engineReads392Apply(engineVersion) };
}

/** Literals blanked, so a name inside a text does not count. */
const blanked = (text: string) => text.replace(/'(?:[^']|'')*'|`(?:[^`]|``)*`|\|(?:[^|\\]|\\.)*\|/g, "''");

/** The code of a string template that starts at `from`: what stands in its braces, nested templates and texts read alike. */
function templateCode(text: string, from: number): { code: string; end: number } {
  let code = '';
  let i = from + 1;
  while (i < text.length && text[i] !== '|') {
    if (text[i] === '\\') { i += 2; continue; }
    if (text[i] !== '{') { i += 1; continue; }
    const inner = codeUntil(text, i + 1, '}');
    code += ` ${inner.code} `;
    i = inner.end;
  }
  return { code, end: i + 1 };
}

function codeUntil(text: string, from: number, stop: string | null): { code: string; end: number } {
  let code = '';
  let i = from;
  while (i < text.length && text[i] !== stop) {
    const ch = text[i];
    if (ch === "'" || ch === '`') {
      i += 1;
      while (i < text.length && (text[i] !== ch || text[i + 1] === ch)) i += text[i] === ch ? 2 : 1;
      code += "''";
      i += 1;
    } else if (ch === '|') {
      const inner = templateCode(text, i);
      code += `'' {${inner.code}} ''`;
      i = inner.end;
    } else {
      code += ch;
      i += 1;
    }
  }
  return { code, end: i + 1 };
}

/** From 3.9.2 a name in the braces of a string template (`|Status { c_status }|`) is a use, the text around them is not. */
const withoutLiterals = (text: string, templates = false) => (templates ? codeUntil(text, 0, null).code : blanked(text));

/**
 * Where the constant `name` (declared on `declaredAt`) filters what the program reads or sets what it writes. A
 * constant read only by a condition is a rule of its own and not looked at here; one passed to a call or shown in a
 * list is neither and is not listed. Pure — statements in, places out. `run`: from engine 3.9.0 what a run reaches and
 * changes; a use no run reaches is no use.
 */
export function constantUsesOf(statements: readonly AbapStatement[], name: string, declaredAt: number, run?: RunFacts | null): ConstantUse[] {
  const n = name.toLowerCase().replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const named = new RegExp(`(?<![\\w\\-~>/])@?${n}(?![\\w/])`, 'i');
  const out: ConstantUse[] = [];
  let routine: string | null = null;
  // From 3.9.0: a constant declared inside a routine is known in that routine only.
  const reads390 = !!run;
  const home = reads390 ? routineAround(statements, declaredAt) : null;
  const equals = new RegExp(`(?:(?<![<>])=|\\bEQ)\\s*@?${n}(?![\\w/])`, 'i');
  const moved = new RegExp(`^MOVE\\s+${n}\\s+TO\\b`, 'i');
  for (const s of statements) {
    if (home && (s.lineStart < home.lineStart || s.lineStart > home.lineEnd)) continue;
    const keyword = s.keyword.toUpperCase();
    if (keyword === 'FORM' || keyword === 'METHOD') routine = (/^(?:FORM|METHOD)\s+([\w/~]+)/i.exec(s.text)?.[1] ?? '').toUpperCase();
    if (keyword === 'ENDFORM' || keyword === 'ENDMETHOD') routine = null;
    // From 3.9.2 a statement written on the line of the declaration is a use of its own.
    if ((s.lineStart === declaredAt && !run?.reads392) || /^(?:CONSTANTS|DATA|TYPES|STATICS|CLASS-DATA|IF|ELSEIF|WHEN|CHECK|WHILE|CASE)$/.test(keyword)) continue;
    const text = withoutLiterals(s.text, run?.reads392);
    if (!named.test(text) || (run && !run.reached(s.lineStart))) continue;
    const at = { lineStart: s.lineStart, lineEnd: s.lineEnd, routine };
    // A filter: the name after the statement's WHERE or WITH (TABLE) KEY.
    const where = /\bWHERE\b|\bWITH\s+(?:TABLE\s+)?KEY\b/i.exec(text);
    if (/^(?:SELECT|LOOP|DELETE|UPDATE|MODIFY|READ|OPEN)$/.test(keyword) && where && named.test(text.slice(where.index))) {
      const condition = text.slice(where.index);
      const only = !reads390 || (/^(?:SELECT|LOOP|READ|OPEN)$/.test(keyword) && equals.test(condition) && !/\sOR\s/i.test(condition));
      out.push({ ...at, kind: only ? 'filter' : 'selects' });
      continue;
    }
    // A write: `x = c`, `x-f = c`, `VALUE #( f = c )`, `SET f = c` — the name on the right of an `=` whose left is
    // not the constant itself and outside a WHERE.
    const head = where ? text.slice(0, where.index) : text;
    const assigned = new RegExp(`[\\w\\-~>)]\\s*=\\s*@?${n}(?![\\w/])`, 'i');
    const wholeMove = reads390 && moved.test(text.trim());
    if (wholeMove || (assigned.test(head) && !new RegExp(`^${n}\\s*=`, 'i').test(head.trim()))) {
      out.push({ ...at, kind: run && !reachesAChange(statements, s, name, run.changes) ? 'assigns' : 'sets' });
    }
  }
  return out;
}

/**
 * From engine 3.9.2: a constant the program only shows, hands to a call or keeps in a field. It names a value, but the
 * code decides nothing with it: no condition and no `WHERE` reads it, nothing the program changes carries it, and no
 * calculation uses it. One no statement names is unused, which is a finding of its own, and not meant here.
 */
export function onlyPassedOn(statements: readonly AbapStatement[], name: string, declaredAt: number, run: RunFacts): boolean {
  if (constantUsesOf(statements, name, declaredAt, run).some((u) => u.kind !== 'assigns')) return false;
  const n = name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const named = new RegExp(`(?<![\\w\\-~>/])@?${n}(?![\\w/])`, 'i');
  const calculated = new RegExp(`(?:[-+*/]|\\b(?:DIV|MOD))\\s+@?${n}(?![\\w/])|(?<![\\w\\-~>/])@?${n}\\s+(?:[-+*/]|(?:DIV|MOD)\\b)|^(?:ADD|SUBTRACT|MULTIPLY|DIVIDE)\\b`, 'i');
  const home = routineAround(statements, declaredAt);
  let found = false;
  for (const s of statements) {
    if (/^(?:CONSTANTS|DATA|TYPES|STATICS|CLASS-DATA)$/i.test(s.keyword) || (home && (s.lineStart < home.lineStart || s.lineStart > home.lineEnd))) continue;
    const text = withoutLiterals(s.text, true);
    // A text the program builds or an SQL statement kept as text can name it too; what that does is not read here.
    if (!named.test(text) || !run.reached(s.lineStart)) continue;
    if (/^(?:IF|ELSEIF|WHEN|CHECK|WHILE|CASE|PARAMETERS|SELECT-OPTIONS)$/i.test(s.keyword) || calculated.test(text)) return false;
    found = true;
  }
  return found;
}
