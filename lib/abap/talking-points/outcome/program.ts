import { callGraph, type CallEdge, type CallGraph } from '../../../engine4/calls';
import { effectSummary, type Effect } from '../../../engine4/effects';
import { references, type ReferenceTable } from '../../../engine4/references';
import type { Block, BlockNode, BlockTree } from '../../../engine4/blocks';
import { unitsOf } from '../../../engine4/statement-kinds';
import type { Statement } from '../../../engine4/statements';
import { CANDIDATES_READ } from '../../../engine4/values';
import { sourceForEngine } from '../../input-hygiene';
import { readReachability } from '../../reachability';
import { parsedSourceOf, withParsedSource } from '../../statement-reader';
import { keyOf, usesOf, type Use } from './names';
import { truthOf, type Known } from './conditions';

/**
 * One program as the outcome detectors read it: the statements with their effects (`lib/engine4`), and the order a run
 * takes them in — the flow inside a routine from the block tree, between routines from the call graph.
 *
 * `walk` answers "what can still happen from here": every statement a run can come to, with calls entered and left at
 * the places that call them, stopped where the caller says so, and under what is assumed about the program's options.
 * It is a "can" reading: a decision the assumption does not settle is taken both ways.
 */

/** Where control goes: a statement, or out. */
const OUT = -1;
const END = -2;
const RAISE = -3;

interface Step {
  /** Taken unless `test` decides. */
  next: number[];
  /** A decision: `yes` when the condition holds, else `no`. */
  test?: { yes: number; no: number };
  /** Where an exception raised by this statement is taken, inside its routine. */
  handlers?: number[];
}

export interface Walk {
  seen: ReadonlySet<number>;
  /** The statements a run ends on, or the last ones before it goes back to somebody outside the source. */
  ends: ReadonlySet<number>;
}

export interface WalkOptions {
  /** The walk reaches this statement and does not go on from it. */
  stop?: (i: number) => boolean;
  known?: Known;
  /** Go on in the callers when the routine the walk starts in is left. Default true. */
  up?: boolean;
  /** A loop that has seen its last row: it is left, not entered. */
  through?: number;
}

export interface Program {
  list: readonly Statement[];
  tree: BlockTree;
  units: readonly string[][];
  graph: CallGraph;
  references: ReferenceTable;
  effects(i: number): readonly Effect[];
  /** The routine key a statement stands in. */
  routineOf(i: number): string;
  calls(i: number): readonly CallEdge[];
  callers(key: string): readonly CallEdge[];
  /** First and last statement of a routine. */
  range(key: string): { first: number; last: number };
  /** No run comes to it. */
  dead(i: number): boolean;
  row(i: number): number;
  /** Uses of every name, in source order, by the key of `names.ts`. */
  uses: ReadonlyMap<string, readonly Use[]>;
  usesAt(i: number): readonly Use[];
  key(unit: string, i: number): string;
  walk(from: readonly number[], options?: WalkOptions): Walk;
  /** Statements control goes to right after `i`, inside its routine (`-1`: out of it). */
  after(i: number): readonly number[];
  /** The loops a statement runs in, here and where its routine is called: the statements that open them, innermost first. */
  loops(i: number): readonly number[];
  /** The first statement of every routine a run can start in. */
  entryPoints: readonly number[];
  /** A program that runs by itself (a report, a dialog), not a part another program calls. */
  standalone: boolean;
}

export const LOOPS = new Set(['loop', 'do', 'while', 'select', 'provide']);
const ROUTINES = new Set(['form', 'method', 'function', 'module', 'event', 'class', 'interface', 'enhancement', 'define']);

function messageLeaves(s: Statement, u: readonly string[]): 'end' | 'raise' | null {
  if (u.includes('INTO')) return null;
  const type = u.indexOf('TYPE');
  const hard = /^[EAX]\d{3}$/.test(u[1] ?? '') || (type > 0 && /^'[EAX]'$/.test(u[type + 1] ?? ''));
  return hard ? (u.includes('RAISING') ? 'raise' : 'end') : null;
}

/** The steps of every statement, from the block tree. */
function stepsOf(list: readonly Statement[], tree: BlockTree, units: readonly string[][]): { steps: Map<number, Step>; first: Map<number, number>; caseOf: Map<number, number> } {
  const steps = new Map<number, Step>();
  const first = new Map<number, number>();
  const caseOf = new Map<number, number>();
  interface Around { exit: number; again: number | null; handlers: number[] }

  const head = (node: BlockNode, otherwise: number): number => (node.type === 'statement' ? node.index : node.block.opener ?? otherwise);

  const siblings = (nodes: readonly BlockNode[], after: number, around: Around): number => {
    const own = nodes.filter((x) => !(x.type === 'block' && ROUTINES.has(x.block.kind)));
    let next = after;
    for (let i = own.length - 1; i >= 0; i--) {
      const node = own[i];
      if (node.type === 'statement') single(node.index, next, around);
      else block(node.block, next, around);
      next = head(node, next);
    }
    return next;
  };

  const single = (i: number, next: number, around: Around): void => {
    const s = list[i];
    const u = units[i];
    const put = (to: number[], test?: Step['test']): void => { steps.set(i, { next: to, ...(test ? { test } : {}), ...(around.handlers.length ? { handlers: around.handlers } : {}) }); };
    if (s.context !== 'abap') return put([next]);
    const loop = around.again !== null;
    switch (s.kind) {
      case 'Return': return put([OUT]);
      case 'Exit': return put([u.length > 1 ? next : loop ? around.exit : OUT]);
      case 'Continue': return put([around.again ?? next]);
      case 'Check': return put([], { yes: next, no: around.again ?? OUT });
      case 'Stop': case 'LeaveProgram': case 'LeaveToTransaction': case 'LeaveToScreen': case 'LeaveScreen': case 'LeaveListProcessing': case 'RaiseShortdump':
        return put([END]);
      case 'RaiseException': case 'Raise': return put(u[1] === 'RESUMABLE' ? [next, RAISE] : [RAISE]);
      case 'Message': {
        const leaves = messageLeaves(s, u);
        return put([leaves === 'raise' ? RAISE : leaves === 'end' ? END : next]);
      }
      case 'Submit': return put([u.includes('RETURN') || u.includes('JOB') ? next : END]);
      default: return put([next]);
    }
  };

  const block = (b: Block, after: number, around: Around): void => {
    if (b.opener === null) return;
    const opener = b.opener;
    if (b.kind === 'if' || b.kind === 'case') {
      let no = after;
      for (let k = b.branches.length - 1; k >= 0; k--) {
        const br = b.branches[k];
        if (br.head === null) continue;
        const kind = list[br.head].kind;
        const body = siblings(br.children, after, around);
        if (kind === 'Case') { steps.set(opener, { next: [no] }); continue; }
        if (kind === 'When') caseOf.set(br.head, opener);
        steps.set(br.head, kind === 'Else' || (kind === 'When' && units[br.head][1] === 'OTHERS') ? { next: [body] } : { next: [], test: { yes: body, no } });
        no = br.head;
      }
      if (b.kind === 'case' && !steps.has(opener)) steps.set(opener, { next: [no] });
      return;
    }
    if (LOOPS.has(b.kind)) {
      const body = siblings(b.branches.flatMap((x) => x.children), opener, { exit: after, again: opener, handlers: around.handlers });
      steps.set(opener, { next: [], test: { yes: body, no: after } });
      return;
    }
    if (b.kind === 'try') {
      const catches = b.branches.filter((x) => x.head !== null && list[x.head].kind === 'Catch');
      for (const c of catches) steps.set(c.head!, { next: [siblings(c.children, after, around)] });
      const main = b.branches[0];
      const inner = { ...around, handlers: catches.length ? catches.map((c) => c.head!) : around.handlers };
      steps.set(opener, { next: [siblings(main?.children ?? [], after, inner)] });
      return;
    }
    // AT … ENDAT, ON CHANGE OF, an enhancement, a test seam: entered or not.
    const bodies = b.branches.map((br) => siblings(br.children, after, around));
    steps.set(opener, { next: [...new Set([...bodies, after])] });
  };

  for (const b of tree.blocks) {
    if (!['form', 'method', 'function', 'module', 'event', 'program'].includes(b.kind)) continue;
    const start = siblings(b.branches[0]?.children ?? [], OUT, { exit: OUT, again: null, handlers: [] });
    first.set(b.id, start);
  }
  return { steps, first, caseOf };
}

/** The order the events of a report run in. */
const EVENT_ORDER = ['LOAD-OF-PROGRAM', 'INITIALIZATION', 'AT SELECTION-SCREEN', 'START-OF-SELECTION', 'END-OF-SELECTION'];

function read(source: string): Program {
  const parsed = parsedSourceOf(source);
  const list = parsed.statements;
  const tree = parsed.tree;
  const units = list.map((s) => (s.context === 'native' ? [] : unitsOf(s.tokens)));
  const limit = { candidates: CANDIDATES_READ, cut: new Set<number>() };
  const graph = callGraph(list, tree, { chains: true, limit });
  const table = references(list, tree, limit);
  const summary = effectSummary(list, tree, { graph, references: table, limit });
  const reached = readReachability(source);
  const { steps, first, caseOf } = stepsOf(list, tree, units);

  const effectsAt = new Map<number, Effect[]>();
  for (const r of summary.routines.values()) if (r.hasEffect) for (const e of r.direct) (effectsAt.get(e.statement) ?? effectsAt.set(e.statement, []).get(e.statement)!).push(e);
  const blockOf = new Map(graph.routines.map((r) => [r.key, r.block]));
  const keyOfBlock = new Map(graph.routines.map((r) => [r.block, r.key]));
  const routineAt = list.map((_, i) => {
    for (let b: Block | null = tree.blocks[tree.owner[i]] ?? null; b; b = b.parent) { const k = keyOfBlock.get(b.id); if (k) return k; }
    return 'PROGRAM';
  });
  const callsAt = new Map<number, CallEdge[]>();
  const callersOf = new Map<string, CallEdge[]>();
  for (const e of graph.edges) {
    (callsAt.get(e.statement) ?? callsAt.set(e.statement, []).get(e.statement)!).push(e);
    if (e.to) (callersOf.get(e.to) ?? callersOf.set(e.to, []).get(e.to)!).push(e);
  }
  const start = (key: string): number => first.get(blockOf.get(key) ?? -1) ?? OUT;

  // Events follow each other; statements before the first event belong to START-OF-SELECTION.
  const events = graph.routines.filter((r) => r.kind === 'event').sort((a, b) => EVENT_ORDER.findIndex((n) => a.name.startsWith(n)) - EVENT_ORDER.findIndex((n) => b.name.startsWith(n)) || a.row - b.row);
  const following = (key: string): number => {
    const name = key === 'PROGRAM' ? 'START-OF-SELECTION' : graph.routines.find((r) => r.key === key)?.name ?? '';
    if (name !== 'START-OF-SELECTION') return OUT;
    const next = events.find((r) => r.name === 'END-OF-SELECTION');
    return next ? start(next.key) : OUT;
  };

  const uses = new Map<string, Use[]>();
  const usesAt: Use[][] = list.map(() => []);
  for (const s of list) {
    if (s.context !== 'abap') continue;
    usesOf(s.kind, units[s.index], (n) => graph.symbols.byScope.size > 0 && symbolKnown(graph, n, s.index), (unit, mode) => {
      if (!unit) return;
      const key = keyOf(graph.symbols, unit, s.index);
      const use: Use = { key, name: unit, mode, statement: s.index };
      usesAt[s.index].push(use);
      (uses.get(key) ?? uses.set(key, []).get(key)!).push(use);
    });
  }

  const walk = (from: readonly number[], options: WalkOptions = {}): Walk => {
    const { stop, known, up = true, through } = options;
    const seen = new Set<number>();
    const ends = new Set<number>();
    const queue: number[] = [];
    /** Call sites entered in this walk, per routine; `open`: routines left to every caller. */
    const entered = new Map<string, Set<number>>();
    const open = new Set<string>();
    /** The statements a routine was left on, in order or by an exception. */
    const left = new Map<string, Set<number>>();
    const raised = new Map<string, Set<number>>();
    const go = (to: number, by: number): void => {
      if (to >= 0) { if (!seen.has(to)) { seen.add(to); queue.push(to); } return; }
      if (to === END) { ends.add(by); return; }
      const key = routineAt[by];
      const by0 = to === OUT ? left : raised;
      const first = !by0.has(key);
      const by1 = by0.get(key) ?? by0.set(key, new Set()).get(key)!;
      if (by1.has(by)) return;
      by1.add(by);
      if (first) for (const site of entered.get(key) ?? []) { if (to === OUT) proceed(site); else thrown(site); }
      if (open.has(key)) outside(key, by, to);
    };
    /** An open routine is left: on to whoever may have called it. */
    const outside = (key: string, by: number, how: number): void => {
      const callers = callersOf.get(key) ?? [];
      if (!callers.length) {
        const next = how === OUT ? following(key) : OUT;
        if (next >= 0) { opened(routineAt[next]); go(next, by); } else ends.add(by);
      }
      for (const e of callers) { opened(routineAt[e.statement]); if (how === OUT) proceed(e.statement); else thrown(e.statement); }
    };
    const thrown = (site: number): void => {
      if (units[site].includes('EXCEPTIONS')) { proceed(site); return; }
      const h = steps.get(site)?.handlers;
      if (h?.length) for (const x of h) go(x, site); else go(RAISE, site);
    };
    const opened = (key: string): void => {
      if (open.has(key)) return;
      open.add(key);
      for (const by of [...(left.get(key) ?? [])]) outside(key, by, OUT);
      for (const by of [...(raised.get(key) ?? [])]) outside(key, by, RAISE);
    };
    const proceed = (i: number): void => {
      const step = steps.get(i);
      if (!step) return;
      if (step.test) {
        const truth = i === through ? false : known ? truthOf(program, i, known) : null;
        if (truth !== false) go(step.test.yes, i);
        if (truth !== true) go(step.test.no, i);
      }
      for (const to of step.next) if (to === RAISE && step.handlers?.length) for (const h of step.handlers) go(h, i); else go(to, i);
    };
    for (const i of from) {
      if (up) opened(routineAt[i]);
      if (!seen.has(i)) { seen.add(i); queue.push(i); }
    }
    while (queue.length) {
      const i = queue.pop()!;
      if (stop?.(i)) continue;
      const inside = (callsAt.get(i) ?? []).filter((e) => e.to && start(e.to) !== OUT);
      const fixed = inside.length > 0 && (callsAt.get(i) ?? []).every((e) => e.to && (e.how === 'static' || e.how === 'dispatch')) && list[i].kind === 'Perform';
      for (const e of inside) {
        const at = entered.get(e.to!) ?? entered.set(e.to!, new Set()).get(e.to!)!;
        if (!at.has(i)) {
          at.add(i);
          if (left.has(e.to!)) proceed(i);
          if (raised.has(e.to!)) thrown(i);
        }
        go(start(e.to!), i);
      }
      // A call may raise: the handlers around it are reachable.
      const step = steps.get(i);
      if (step?.handlers && (callsAt.has(i) || list[i].kind === 'MethodCall' || list[i].kind === 'CallMethod' || list[i].kind === 'CallFunction' || list[i].kind === 'CreateObject')) for (const h of step.handlers) go(h, i);
      if (!fixed) proceed(i);
    }
    return { seen, ends };
  };

  // A FORM or a method nothing here calls, but a run may reach, is entered from outside (an include read without its program).
  const entryKeys = [...new Set([...graph.entries, ...graph.routines.filter((r) => !callersOf.has(r.key)).map((r) => r.key)])];
  const deadAt = list.map((s) => reached.at(s.start.row) !== null);
  const loopsAt = new Map<number, number[]>();
  const program: Program = {
    list, tree, units, graph, references: table,
    effects: (i) => effectsAt.get(i) ?? [],
    routineOf: (i) => routineAt[i],
    calls: (i) => callsAt.get(i) ?? [],
    callers: (key) => callersOf.get(key) ?? [],
    range: (key) => { const b = tree.blocks[blockOf.get(key) ?? 0]; return { first: b.first, last: b.last }; },
    dead: (i) => deadAt[i],
    row: (i) => list[i].start.row,
    uses,
    usesAt: (i) => usesAt[i] ?? [],
    key: (unit, i) => keyOf(graph.symbols, unit, i),
    walk,
    after: (i) => { const s = steps.get(i); return s ? [...s.next, ...(s.test ? [s.test.yes, s.test.no] : [])] : []; },
    loops: (i) => {
      const have = loopsAt.get(i);
      if (have) return have;
      const out: number[] = [];
      const done = new Set<string>();
      const add = (at: number): void => {
        for (let b: Block | null = tree.blocks[tree.owner[at]] ?? null; b && !ROUTINES.has(b.kind); b = b.parent) if (LOOPS.has(b.kind) && b.opener !== null && b.opener !== at && !out.includes(b.opener)) out.push(b.opener);
        const key = routineAt[at];
        if (done.has(key)) return;
        done.add(key);
        for (const e of callersOf.get(key) ?? []) add(e.statement);
      };
      add(i);
      loopsAt.set(i, out);
      return out;
    },
    entryPoints: entryKeys.map(start).filter((i) => i >= 0 && !deadAt[i]),
    standalone: list.some((s) => s.kind === 'Report') || graph.routines.some((r) => r.kind === 'event' && r.name === 'START-OF-SELECTION'),
  };
  caseOpeners.set(program, caseOf);
  return program;
}

const caseOpeners = new WeakMap<Program, Map<number, number>>();
/** The `CASE` a `WHEN` belongs to. */
export const caseOf = (p: Program, when: number): number | undefined => caseOpeners.get(p)?.get(when);

function symbolKnown(graph: CallGraph, name: string, at: number): boolean {
  const base = name.replace(/^ME->/, '').split(/->|=>|-|~/)[0];
  if (base.startsWith('<')) return true;
  const scope = graph.symbols.routineScope[at];
  if (scope && graph.symbols.byScope.get(scope)?.has(base)) return true;
  for (let c = graph.symbols.classAt[at]; c; c = graph.symbols.superOf.get(c) ?? null) if (graph.symbols.byScope.get(`class:${c}`)?.has(base)) return true;
  const g = graph.symbols.byScope.get('global')?.get(base);
  return !!g && g.kind !== 'tables' && g.kind !== 'type';
}

const cache = new Map<string, Program | null>();

/** The program of a source; null where the source has damaged blocks, so that no order can be read from it. */
export function programOf(source: string, engineVersion: string | null): Program | null {
  const text = sourceForEngine(source, engineVersion);
  const hit = cache.get(text);
  if (hit !== undefined) return hit;
  const out = withParsedSource(() => (parsedSourceOf(text).recovered ? null : read(text)));
  cache.set(text, out);
  if (cache.size > 2) cache.delete(cache.keys().next().value as string);
  return out;
}
