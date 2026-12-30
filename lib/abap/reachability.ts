import { reach, type DeadCause, type UnreachedRoutine } from '../engine4/reach';
import { engineReads390Apply } from './engine-reads-390-gate';
import { sourceForEngine } from './input-hygiene';
import { calledFromOutside, conventionForms } from './outside-callers';
import { assessCoverage } from './coverage';
import { parsedSourceOf, withParsedSource, type AbapStatement } from './statement-reader';

/**
 * What a run of a source reaches — from engine 3.9.0 (`ENGINE_READS_390_FROM`, ADR-151) the one reading every part of
 * the product asks: the findings and their score, the process map, the summary, the documentation, the key-user steps,
 * the transformation. Before, the constant gates (`constant-gates.ts`), the FORMs nothing performs (`call-graph.ts`)
 * and each consumer's own idea of both stood side by side: the score left a write out that the documentation still
 * listed as something the program does.
 *
 * The rules are in `lib/engine4/reach.ts`; this adapter says who may call the FORMs from outside — nobody for a
 * program that runs by itself, another program for a pool of FORMs and for a routine of SAP's calling conventions,
 * anybody while an include was not read — and puts the answer into lines and offsets of the source.
 *
 * Two ways to ask. A reader that marks what it says asks `at(line)`. A reader that only speaks about what the program
 * does reads `reachedSource(source, engine)` instead of the source: the same text with the unreached code blanked, so
 * no line and no offset moves.
 *
 * Pure.
 */

export type Unreached =
  /** Behind a condition constants decide: the condition's line and the constants (none for `1 = 2`). */
  | { kind: 'gate'; line: number; constants: string[]; always: boolean }
  /** After a statement that always leaves. */
  | { kind: 'after'; line: number; statement: string }
  /** In a routine nothing reached calls; `lockedLine` where its only call stands in unreached code. */
  | { kind: 'routine'; routine: string; lockedLine?: number };

/** Why no run comes to a line inside a routine that is called, in words — null for a routine nothing reached calls. */
export function unreachedInRoutine(why: Unreached | null): string | null {
  if (why?.kind === 'gate') return `is closed off by the condition in L${why.line}${why.constants.length ? ` (${why.constants.join(', ')})` : ''}`;
  if (why?.kind === 'after') return `stands after L${why.line}, where the program always leaves`;
  return null;
}

export interface UnreachedRange {
  lineStart: number;
  lineEnd: number;
  why: Unreached;
}

export interface Reachability {
  /** FORMs and methods no run reaches, in source order. */
  routines: Array<{ name: string; kind: 'form' | 'method'; lineStart: number; lineEnd: number; lockedLine?: number }>;
  /** An include was not read: a routine nothing here calls may be called from there, so none is unreached. */
  includeMissing: boolean;
  /** Every statement no run reaches, as line ranges in source order (neighbours with one reason joined). */
  ranges: UnreachedRange[];
  /**
   * Why no run reaches the statements of this line; null where one of them is reached. With the text of a statement:
   * why none reaches that one, also where another on the line is reached (`IF 1 = 2. SELECT … ENDIF.` on one line).
   */
  at(line: number, statement?: string): Unreached | null;
  /** The source with the unreached code blanked: same lines, same offsets. */
  reached: string;
  /** Statement numbers of `readStatements(source)` no run reaches, with the frame of a decision that decides nothing. */
  statements: ReadonlySet<number>;
}

const causeOf = (c: DeadCause, list: ReadonlyArray<{ tokens: ReadonlyArray<{ text: string }> }>): Unreached => c.kind === 'gate'
  ? { kind: 'gate', line: c.row, constants: c.constants ?? [], always: c.always === true }
  : { kind: 'after', line: c.row, statement: list[c.statement].tokens.slice(0, 2).map((t) => t.text.toUpperCase()).join(' ') };

function read(source: string): Reachability {
  const parsed = parsedSourceOf(source);
  const list = parsed.statements;
  const compat = parsed.compat;
  const missing = assessCoverage(source).unassessed.some((u) => u.gap === 'include-not-read');
  const r = reach(list, parsed.tree, {
    outsideForms: missing ? 'any' : poolOfForms(compat) ? 'uncalled' : 'none',
    entryForms: conventionForms(compat),
  });
  const routineOf = new Array<UnreachedRoutine | null>(list.length).fill(null);
  for (const u of r.unreached) for (let i = u.first; i <= u.last; i++) routineOf[i] = u;
  const why = (i: number): Unreached | null => {
    const routine = routineOf[i];
    if (routine) return { kind: 'routine', routine: routine.name, ...(routine.lockedBy ? { lockedLine: routine.lockedBy.row } : {}) };
    return r.dead[i] ? causeOf(r.dead[i]!, list) : null;
  };

  const ranges: UnreachedRange[] = [];
  const alive = new Set<number>();
  const dead = new Map<number, Unreached>();
  const out = source.split('');
  const blank = (from: number, to: number) => { for (let k = from; k < to; k++) if (out[k] !== '\n' && out[k] !== '\r') out[k] = ' '; };
  let last: { same: DeadCause | UnreachedRoutine; index: number; to: number } | null = null;
  for (const s of list) {
    const w = why(s.index);
    for (let l = s.start.row; l <= s.end.row; l++) {
      if (!w) { if (!isDeclaration(s.tokens[0]?.text)) alive.add(l); } else if (!dead.has(l)) dead.set(l, w);
    }
    if (!w) { last = null; continue; }
    const same = routineOf[s.index] ?? r.dead[s.index]!;
    const first = s.tokens[s.headCount] ?? s.tokens[0];
    const end = s.terminator ?? s.tokens[s.tokens.length - 1];
    // One part of a chain whose other parts run keeps the head they share; the chain is blanked only as a whole.
    const partial = s.chain !== null && !wholeChain(list, s.index, (i) => why(i) !== null);
    if (first && end && !partial) {
      const head = s.chain ? s.tokens[0] : first;
      const to = end.offset + end.text.length;
      // What stands between two neighbours (a comment) goes with them.
      blank(last && last.same === same && last.index === s.index - 1 ? last.to : head.offset, to);
      last = { same, index: s.index, to };
    } else last = null;
    const range = ranges[ranges.length - 1];
    if (range && JSON.stringify(range.why) === JSON.stringify(w)) range.lineEnd = Math.max(range.lineEnd, s.end.row);
    else ranges.push({ lineStart: s.start.row, lineEnd: s.end.row, why: w });
  }
  // A decision nothing in which is reached decides nothing (`IF 1 = 2. … ENDIF.`, the where-used idiom): what speaks
  // about the run leaves its frame out too.
  const frames = new Set<number>();
  for (const b of parsed.tree.blocks) {
    if (b.kind !== 'if' || b.opener === null || b.closer === null || b.closer <= b.opener + 1 || why(b.opener)) continue;
    const heads = new Set(b.branches.map((x) => x.head));
    const inside = list.slice(b.opener + 1, b.closer).filter((s) => !heads.has(s.index));
    if (!inside.length || !inside.every((s) => why(s.index) !== null)) continue;
    for (const i of [...heads, b.closer]) if (i !== null) frames.add(i);
    const end = list[b.closer].terminator ?? list[b.closer].tokens[0];
    blank(list[b.opener].tokens[0].offset, end.offset + end.text.length);
  }
  const statements = new Set<number>();
  parsed.compatToStatement.forEach((e4, i) => {
    // A piece of native SQL has no statement of its own: it stands where the block around it stands.
    if (e4 >= 0 ? why(e4) !== null || frames.has(e4) : dead.has(compat[i].lineStart) && !alive.has(compat[i].lineStart)) statements.add(i);
  });
  // Lines with reached and unreached statements: each statement by its text, null where one of that text is reached.
  const mixed = new Map<string, Unreached | null>();
  parsed.compatToStatement.forEach((e4, i) => {
    const line = compat[i].lineStart;
    if (e4 < 0 || !alive.has(line) || !dead.has(line)) return;
    const key = placeOf(line, compat[i].text);
    if (mixed.get(key) !== null) mixed.set(key, why(e4));
  });
  return {
    routines: r.unreached.map((u) => ({ name: u.name, kind: u.kind, lineStart: u.rowStart, lineEnd: u.rowEnd, ...(u.lockedBy ? { lockedLine: u.lockedBy.row } : {}) })),
    includeMissing: missing,
    ranges,
    at: (line, statement) => (!alive.has(line) ? dead.get(line) ?? null : statement === undefined ? null : mixed.get(placeOf(line, statement)) ?? null),
    reached: out.join(''),
    statements,
  };
}

const placeOf = (line: number, statement: string) => `${line}|${statement.replace(/\s+/g, '').replace(/\.$/, '').toUpperCase()}`;

const DECLARING = /^(?:DATA|CONSTANTS|TYPES|STATICS|TABLES|FIELD-SYMBOLS|RANGES)$/i;
const isDeclaration = (word: string | undefined): boolean => !!word && DECLARING.test(word);

function wholeChain(list: ReadonlyArray<{ chain: { index: number; count: number } | null }>, i: number, isDead: (i: number) => boolean): boolean {
  const c = list[i].chain!;
  for (let k = i - c.index; k < i - c.index + c.count; k++) if (!isDead(k)) return false;
  return true;
}

/**
 * A source whose FORMs another program may call: no program head of its own (a user-exit include, a part of a function
 * group), or a pool that runs nothing by itself (exits, a print program). A function pool is entered through its function
 * modules, so there a FORM nothing performs is performed by nobody.
 */
function poolOfForms(statements: readonly AbapStatement[]): boolean {
  // `trim` also takes a byte-order mark off the first statement: with it no program head would be seen.
  if (!statements.some((s) => /^(?:REPORT|PROGRAM|FUNCTION-POOL)\b/i.test(s.text.trim()))) return true;
  if (statements.some((s) => /^FUNCTION\s/i.test(s.text))) return false;
  return calledFromOutside(statements, { conventions: false });
}

/** The last few sources asked about: one build asks for the same source from many readers. */
const cache = new Map<string, Reachability>();
const KEEP = 4;

/** What a run of `source` reaches. The source as the engine reads it (`sourceForEngine`), or as it was uploaded. */
export function readReachability(source: string): Reachability {
  const hit = cache.get(source);
  if (hit) return hit;
  const out = withParsedSource(() => read(source));
  cache.set(source, out);
  if (cache.size > KEEP) cache.delete(cache.keys().next().value as string);
  return out;
}

/**
 * The source for a reader that says what the program does: from 3.9.0 without the code no run reaches, before as it
 * is. `engineVersion` as everywhere: null and an unreadable version read as an old engine.
 */
export function reachedSource(source: string, engineVersion: string | null | undefined): string {
  return engineReads390Apply(engineVersion) ? readReachability(sourceForEngine(source, engineVersion ?? null)).reached : source;
}
