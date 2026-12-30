/**
 * Engine 4.0, L5: the effect summary of every routine (docs/design/engine4.md, "L5: effects").
 *
 * What a routine does to the world, directly and through everything it calls: which database tables it reads and
 * writes (a dynamic name through `values.ts`: one value, or its candidates with `open`), which authorisation objects
 * it checks, where it commits or rolls back, what it hands to the update task, which locks it sets, which RAP
 * entities it reads or modifies, which transactions and programs it starts. It is the input of a later LUW model
 * and of the behaviour diff; it draws nothing and decides no step.
 *
 *   - **Direct effects** are read per statement from the reference table (tables, authorisation objects, function
 *     modules with their call form, transactions, programs) and from the statement kind (`COMMIT WORK`,
 *     `ROLLBACK WORK`, `SET UPDATE TASK LOCAL`, EML). A function module call is also a commit or a rollback
 *     (`BAPI_TRANSACTION_COMMIT`/`_ROLLBACK`), a lock (`ENQUEUE_*`/`DEQUEUE_*`), a posting (a BAPI that is not a
 *     read, or anything `IN UPDATE TASK`) or batch input (`BDC_INSERT`, `CALL TRANSACTION … USING`).
 *   - **Reached effects** travel along every call edge of L5 whose target is a routine of the source (static,
 *     dispatched, dynamic with candidates), until nothing changes. Each reached effect keeps the first routine it
 *     came through (`via`), so a later reader can name the path.
 *   - **Program effects** are the reached effects of the entries (`reached` from every entry routine); a source
 *     without an entry of its own (an include of FORMs) takes every routine as an entry.
 *
 * **Work.** The build is linear in the source: it answers what the process reading asks (`hasEffect`, `effected`,
 * `entryKinds`, `program`) from the effects of each statement and macro body, read once, and the routines the entries
 * reach. The lists per routine (`direct`, `reached` and what is read from them) repeat an effect at every macro call
 * and in every caller; they are built when first read, by the specs and the shadow scripts.
 *
 * No routine is folded here. The process skeleton's helper rule ("a routine without an effect of its own is a
 * technical helper") decides on its own list (`lib/abap/skeleton/effects.ts`, `directEffects`); the shadow names
 * where that list and this summary differ.
 *
 * Pure: imports only `./`. On the product path from engine 3.6.0 through the switch
 * (`lib/abap/engine4-process.ts`, `engine-reads-360-gate.ts`).
 */
import type { Block, BlockTree } from './blocks';
import { callGraph, type CallGraph } from './calls';
import { references, type Reference, type ReferenceTable } from './references';
import { unitsOf } from './statement-kinds';
import type { Statement } from './statements';
import type { CandidateLimit } from './values';

export type EffectKind =
  | 'dbRead'
  | 'dbWrite'
  | 'authorityCheck'
  | 'commit'
  | 'rollback'
  | 'updateTask'
  | 'updateTaskLocal'
  | 'posting'
  | 'lock'
  | 'unlock'
  | 'batchInput'
  | 'entityRead'
  | 'entityModify'
  | 'entityCommit'
  | 'entityRollback'
  | 'callTransaction'
  | 'submit'
  | 'remoteCall';

export interface Effect {
  kind: EffectKind;
  /** The table, authorisation object, function module, transaction, program or entity; null when it stays open. */
  object: string | null;
  /** For an open dynamic name: every value the source can put in. */
  candidates?: readonly string[];
  statement: number;
  row: number;
  /** The routine the effect stands in. */
  routine: string;
}

export interface ReachedEffect extends Effect {
  /** The callee of this routine it came through; absent for a direct effect. */
  via?: string;
}

export interface RoutineSummary {
  key: string;
  /** Whether the routine has an effect of its own (`direct` is not empty). */
  readonly hasEffect: boolean;
  direct: Effect[];
  /** Built when first read, like everything below. Direct and through callees, one per (kind, object or open candidates, statement). */
  reached: ReachedEffect[];
  reads: string[];
  writes: string[];
  authorityChecks: string[];
  /** A dynamic table name stays open somewhere in `reached`. */
  open: boolean;
}

export interface EffectSummary {
  routines: Map<string, RoutineSummary>;
  /** The routines a run starts in: the call graph's entries, or every routine when the source has no entry of its own. */
  entries: string[];
  /** The statements an effect stands on (a macro body's: its call sites). */
  effected: ReadonlySet<number>;
  /** The kinds of effect a run can reach from the entries. */
  entryKinds: ReadonlySet<EffectKind>;
  /** Everything a run can reach from the entries. */
  program: { reads: string[]; writes: string[]; authorityChecks: string[]; commits: number; rollbacks: number; open: boolean };
  graph: CallGraph;
}

/** A BAPI that reads or steers the transaction is no posting (the reading `reachable-writes.ts` uses today). */
const READING_BAPI = /^BAPI_TRANSACTION_|_(?:GET\w*|GETDETAIL\w*|GETLIST|LIST\w*|READ\w*|EXISTENCECHECK|DISPLAY\w*|CHECK\w*)$/;

function fromFunction(r: Reference, push: (kind: EffectKind, object: string | null, candidates?: readonly string[]) => void): void {
  const names = r.name ? [r.name] : r.candidates ?? [];
  if (r.use === 'callUpdateTask') push('updateTask', r.name, r.name ? undefined : names);
  if (r.use === 'callRemote') push('remoteCall', r.name, r.name ? undefined : names);
  for (const n of names) {
    const bare = n.replace(/^\/\w+\//, '');
    if (bare === 'BAPI_TRANSACTION_COMMIT') push('commit', n);
    else if (bare === 'BAPI_TRANSACTION_ROLLBACK') push('rollback', n);
    else if (/^ENQUEUE_/.test(bare)) push('lock', n);
    else if (/^DEQUEUE_/.test(bare)) push('unlock', n);
    else if (/^BDC_(?:INSERT|OPEN_GROUP)$/.test(bare)) push('batchInput', n);
    else if ((/^BAPI_/.test(bare) && !READING_BAPI.test(bare)) || r.use === 'callUpdateTask') push('posting', n);
  }
}

/** The direct effects of one statement. */
function statementEffects(s: Statement, refs: readonly Reference[], routine: string): Effect[] {
  const out: Effect[] = [];
  const push = (kind: EffectKind, object: string | null, candidates?: readonly string[]) =>
    out.push({ kind, object, ...(candidates && !object ? { candidates } : {}), statement: s.index, row: s.start.row, routine });
  for (const r of refs) {
    if (r.kind === 'table' && (r.use === 'read' || r.use === 'write')) push(r.use === 'read' ? 'dbRead' : 'dbWrite', r.name, r.candidates);
    else if (r.kind === 'authorizationObject' && r.use === 'authorityCheck') push('authorityCheck', r.name, r.candidates);
    else if (r.kind === 'functionModule') fromFunction(r, push);
    else if (r.kind === 'transaction' && r.use === 'callTransaction') {
      push('callTransaction', r.name, r.candidates);
      if (unitsOf(s.tokens).includes('USING')) push('batchInput', r.name, r.candidates);
    } else if (r.kind === 'transaction' && r.use === 'leaveToTransaction') push('callTransaction', r.name, r.candidates);
    else if (r.kind === 'program' && r.use === 'submit') push('submit', r.name, r.candidates);
  }
  const u = unitsOf(s.tokens);
  switch (s.kind) {
    case 'CommitWork': push('commit', null); break;
    case 'RollbackWork': push('rollback', null); break;
    case 'SetUpdateTask': push('updateTaskLocal', null); break;
    case 'CommitEntities': push('entityCommit', null); break;
    case 'RollbackEntities': push('entityRollback', null); break;
    case 'ReadEntities':
    case 'ModifyEntities': {
      // `READ|MODIFY ENTITIES OF bdef [IN LOCAL MODE] ENTITY e …` / `MODIFY ENTITY e …`.
      const of = u.indexOf('OF');
      const ent = u.indexOf('ENTITY');
      let k = of > 0 && of < 4 ? of + 1 : ent >= 0 ? ent + 1 : -1;
      // `ENTITY IN LOCAL MODE x`, `ENTITIES OF x PRIVILEGED`: the options are no entity.
      while (k > 0 && ['IN', 'LOCAL', 'MODE', 'PRIVILEGED'].includes(u[k])) k += 1;
      const object = k > 0 ? u[k] ?? null : null;
      push(s.kind === 'ReadEntities' ? 'entityRead' : 'entityModify', object ?? null);
      break;
    }
    default:
  }
  return out;
}

/** Statements that make a source a program with an entry of its own. */
const OWN_ENTRY_KINDS = new Set(['Report', 'Program', 'FunctionPool']);

const uniq = (xs: Iterable<string | null>) => [...new Set([...xs].filter((x): x is string => !!x))].sort();

/** What an effect does and to what; an open dynamic name is told apart by its candidates. */
const what = (e: Effect) => `${e.kind}|${e.object ?? `?${listOf(e.candidates)}`}`;
const lists = new WeakMap<readonly string[], string>();
function listOf(names: readonly string[] | undefined): string {
  if (!names) return '';
  let out = lists.get(names);
  if (out === undefined) lists.set(names, (out = names.join(',')));
  return out;
}
/**
 * One effect per (kind, object, statement): two open names on one statement (a macro's body, expanded at its call
 * site) both reach the callers.
 */
const id = (e: Effect) => `${what(e)}|${e.statement}`;
const ENDS_LUW = new Set<EffectKind>(['commit', 'entityCommit', 'rollback', 'entityRollback']);

/** A value computed when first asked for. */
function lazy<T>(make: () => T): () => T {
  let made: { value: T } | null = null;
  return () => (made ??= { value: make() }).value;
}

/** The effect summary of a read source; the call graph and reference table may be handed in when already built. */
export function effectSummary(
  list: readonly Statement[],
  tree: BlockTree,
  given: { graph?: CallGraph; references?: ReferenceTable; limit?: CandidateLimit | null } = {},
): EffectSummary {
  const graph = given.graph ?? callGraph(list, tree, { limit: given.limit });
  const table = given.references ?? references(list, tree, given.limit);
  const refsAt = new Map<number, Reference[]>();
  for (const r of table.references) (refsAt.get(r.statement) ?? refsAt.set(r.statement, []).get(r.statement)!).push(r);
  // The routine of each statement, as the call graph keys it (the innermost routine block).
  const keyOfBlock = new Map(graph.routines.map((r) => [r.block, r.key]));
  const routineAt = (i: number): string => {
    for (let b: Block | null = tree.blocks[tree.owner[i]] ?? null; b; b = b.parent) {
      const k = keyOfBlock.get(b.id);
      if (k && b.kind !== 'program') return k;
    }
    return 'PROGRAM';
  };
  // A macro body runs where the macro is called: its effects stand on the call site (nested calls to depth 4).
  const bodies = new Map<string, Statement[]>();
  for (const b of tree.blocks) {
    if (b.kind !== 'define' || !b.name || b.opener === null) continue;
    bodies.set(b.name, list.slice(b.opener + 1, b.closer ?? b.last + 1).filter((x) => x.context === 'macro'));
  }
  const macroOf = (call: Statement): string => call.tokens[0]?.text.toUpperCase() ?? '';
  // The effects of one macro body at one depth, one per kind and object, read once however often it is called.
  const templates = new Map<string, Effect[]>();
  const template = (macro: string, depth: number): Effect[] => {
    const memo = `${depth}|${macro}`;
    const have = templates.get(memo);
    if (have) return have;
    const out = new Map<string, Effect>();
    const body = depth > 4 ? undefined : bodies.get(macro);
    for (const x of body ?? []) {
      for (const e of x.kind === 'MacroCall' ? template(macroOf(x), depth + 1) : statementEffects(x, refsAt.get(x.index) ?? [], '')) {
        const k = what(e);
        if (!out.has(k)) out.set(k, e);
      }
    }
    const list = [...out.values()];
    templates.set(memo, list);
    return list;
  };
  // The statements of each routine that have an effect, and the effects themselves without their place.
  const own = new Map<string, Array<{ s: Statement; effects: Effect[] }>>();
  for (const r of graph.routines) own.set(r.key, []);
  const effected = new Set<number>();
  for (const s of list) {
    if (s.context !== 'abap') continue;
    const key = routineAt(s.index);
    const at = own.get(key);
    if (!at) continue;
    const effects = s.kind === 'MacroCall' ? template(macroOf(s), 0) : statementEffects(s, refsAt.get(s.index) ?? [], key);
    if (!effects.length) continue;
    at.push({ s, effects });
    effected.add(s.index);
  }
  const callees = new Map<string, string[]>();
  for (const e of graph.edges) if (e.to && e.to !== e.from) (callees.get(e.from) ?? callees.set(e.from, []).get(e.from)!).push(e.to);

  // The lists per routine: every effect at its place, and through the callees until nothing changes. Built on demand.
  const directOf = (key: string): Effect[] => {
    const out: Effect[] = [];
    for (const { s, effects } of own.get(key) ?? []) for (const e of effects) out.push(s.kind === 'MacroCall' ? { ...e, statement: s.index, row: s.start.row, routine: key } : e);
    return out;
  };
  const listed = lazy(() => {
    const direct = new Map([...own.keys()].map((k) => [k, directOf(k)]));
    const reached = new Map<string, ReachedEffect[]>();
    const seen = new Map<string, Set<string>>();
    for (const [k, d] of direct) {
      reached.set(k, d.map((e) => ({ ...e })));
      seen.set(k, new Set(d.map(id)));
    }
    let changed = true;
    while (changed) {
      changed = false;
      for (const [key, mine] of reached) {
        const have = seen.get(key)!;
        for (const c of callees.get(key) ?? []) {
          for (const e of reached.get(c) ?? []) {
            const k = id(e);
            if (have.has(k)) continue;
            have.add(k);
            mine.push({ ...e, via: c });
            changed = true;
          }
        }
      }
    }
    return { direct, reached };
  });
  const routines = new Map<string, RoutineSummary>();
  for (const [key, at] of own) {
    const named = (kind: EffectKind) => uniq(listed().reached.get(key)!.filter((e) => e.kind === kind).flatMap((e) => (e.object ? [e.object] : e.candidates ?? [])));
    routines.set(key, {
      key,
      hasEffect: at.length > 0,
      get direct() { return listed().direct.get(key)!; },
      get reached() { return listed().reached.get(key)!; },
      get reads() { return named('dbRead'); },
      get writes() { return named('dbWrite'); },
      get authorityChecks() { return uniq(listed().reached.get(key)!.filter((e) => e.kind === 'authorityCheck').map((e) => e.object)); },
      get open() { return listed().reached.get(key)!.some((e) => (e.kind === 'dbRead' || e.kind === 'dbWrite') && !e.object); },
    });
  }
  // A source without an entry of its own (an include of FORMs, a pasted routine) is called from elsewhere: every
  // routine is a possible entry, as today's reading of reached writes assumes (`reachable-writes.ts`, `hasEntry`).
  const ownEntry = list.some((x) => x.context === 'abap' && OWN_ENTRY_KINDS.has(x.kind))
    || graph.routines.some((x) => x.kind === 'event' || x.kind === 'module' || x.kind === 'function')
    || graph.declarations.types.some((t) => t.isGlobal);
  const entries = ownEntry ? graph.entries : graph.routines.map((x) => x.key);
  // Everything the entries reach: the effects of every routine a call edge leads to from one of them.
  const run = new Set(entries);
  for (const k of run) for (const c of callees.get(k) ?? []) run.add(c);
  const reads = new Set<string>();
  const writes = new Set<string>();
  const checks = new Set<string>();
  const commits = new Set<number>();
  const rollbacks = new Set<number>();
  const entryKinds = new Set<EffectKind>();
  let open = false;
  // Each list of effects read so far, and whether it ends a unit of work.
  const read = new Map<Effect[], boolean>();
  for (const k of run) for (const { s, effects } of own.get(k) ?? []) {
    // A macro's effects are read once; where they stand matters only for counting commits and rollbacks.
    const endsUnit = read.get(effects);
    if (endsUnit === false) continue;
    if (endsUnit === undefined) read.set(effects, effects.some((e) => ENDS_LUW.has(e.kind)));
    for (const e of effects) {
      entryKinds.add(e.kind);
      if (e.kind === 'dbRead' || e.kind === 'dbWrite') {
        for (const n of e.object ? [e.object] : e.candidates ?? []) if (n) (e.kind === 'dbRead' ? reads : writes).add(n);
        if (!e.object) open = true;
      } else if (e.kind === 'authorityCheck' && e.object) checks.add(e.object);
      else if (e.kind === 'commit' || e.kind === 'entityCommit') commits.add(s.index);
      else if (e.kind === 'rollback' || e.kind === 'entityRollback') rollbacks.add(s.index);
    }
  }
  return {
    routines,
    entries,
    effected,
    entryKinds,
    program: { reads: uniq(reads), writes: uniq(writes), authorityChecks: uniq(checks), commits: commits.size, rollbacks: rollbacks.size, open },
    graph,
  };
}
