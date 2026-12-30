/**
 * Which routines of the original the rebuild carries: the reading the unit plan makes (`planUnits`, unit-plan.ts)
 * and, since engine 3.9.0, the engine cases make too (`deriveEngineCasesFor`, lib/engine-case-provenance.ts).
 *
 * One definition for both (improvement plan of 29.12.2026, item 4.1). The cases used to be derived from every check
 * the source holds, the plan carried only those of the routines it keeps: a check in a routine no run reaches became
 * two cases about a predicate the package does not have, and they were left out in silence. What the plan does not
 * carry because of the source alone — a routine nothing reaches, a demo-data routine — is read here once.
 *
 * Moved out of unit-plan.ts unchanged. Pure and deterministic; no plan, no scaffold, no model.
 */

import { containerAt, type Container } from '../abap/block-structure';
import type { FormDefinition } from '../abap/call-graph';
import type { AbapStatement } from '../abap/statement-reader';
import { readGoldenMaster } from './golden-master';
import { FOLD_MAX_LINES } from './types';
import type { EngineFacts } from './unit-plan';

/* --------------------------------------------------------------- naming */

/**
 * A demo-data routine by its name: a name part that starts with DEMO, FIXTURE or TESTDATA, or says SAMPLE
 * DATA. "Sample" alone is not demo data — in quality management it is the inspection sample, and the QM
 * acceptance program's ASSESS_SAMPLE (the routine that judges each sample) was dropped as a fixture with
 * its eight checks (scaffold 15, 16.10.2026). A part, not a substring: DEMOGRAPHIC_SPLIT is no demo either.
 */
const DEMO_NAME = /(?:^|_)[ZY]?(?:DEMO(?:S|DATA|CASE)?|FIXTURES?|TEST_?DATA|SAMPLE_?DATA)(?:_|$)/i;

/** Program-level statements that run nothing: the program head, declarations, the selection screen, class bodies. */
const NOT_RUN_AT_PROGRAM_LEVEL = new Set([
  'REPORT', 'PROGRAM', 'FUNCTION-POOL', 'CLASS-POOL', 'INTERFACE-POOL', 'TYPE-POOL', 'INCLUDE', 'TYPE-POOLS', 'TYPES', 'TYPE', 'DATA', 'CONSTANTS', 'STATICS', 'CLASS-DATA',
  'TABLES', 'NODES', 'INFOTYPES', 'RANGES', 'FIELD-SYMBOLS', 'PARAMETERS', 'PARAMETER', 'SELECT-OPTIONS', 'SELECTION-SCREEN',
  'CLASS', 'ENDCLASS', 'INTERFACE', 'ENDINTERFACE', 'DEFINE', 'END-OF-DEFINITION', 'TEXT',
]);

/**
 * The statements ABAP runs as an implicit START-OF-SELECTION: executable statements at program level, outside every
 * event block, routine, method and class (scaffold 15, 16.10.2026). A report without the keyword runs them when it is
 * started, and they were nowhere in the orchestrator's lines: the model wrote the main path from the reading-order
 * comment alone. Consecutive statements form one range; a macro's body is skipped.
 */
export function implicitStartOfSelection(statements: readonly AbapStatement[], containers: Container[]): Array<{ lineStart: number; lineEnd: number; routine: string }> {
  const ranges: Array<{ lineStart: number; lineEnd: number; routine: string }> = [];
  let inMacro = false;
  let open = false;
  for (const s of statements) {
    if (s.keyword === 'DEFINE') inMacro = true;
    const runs = !inMacro && !NOT_RUN_AT_PROGRAM_LEVEL.has(s.keyword) && containerAt(containers, s.lineStart) === null;
    if (s.keyword === 'END-OF-DEFINITION') inMacro = false;
    if (!runs) {
      open = false;
      continue;
    }
    const last = ranges[ranges.length - 1];
    if (open && last) last.lineEnd = Math.max(last.lineEnd, s.lineEnd);
    else ranges.push({ lineStart: s.lineStart, lineEnd: s.lineEnd, routine: 'START-OF-SELECTION (implicit)' });
    open = true;
  }
  return ranges;
}

/** The local class a METHOD container implements (upper case), or null when it stands in none. */
export function ownerClassOf(containers: readonly Container[], method: Container): string | null {
  return containers.find((k) => k.kind === 'class' && k.lineStart <= method.lineStart && method.lineEnd <= k.lineEnd)?.name ?? null;
}

/** `LCL_INVOICE=>CALCULATE_TAX`: a method by its class, the bare name where the source shows no class. */
export const methodKey = (owner: string | null, name: string) => (owner ? `${owner}=>${name}` : name);

/** The plan's key of a FORM or METHOD container: the FORM's name, a method by its class (`methodKey`). */
export function routineKeyOf(containers: readonly Container[], c: Container): string {
  return c.kind === 'method' ? methodKey(ownerClassOf(containers, c), c.name) : c.name;
}

/**
 * The FORMs the original is called at when it has no entry point of its own (scaffold 17, 18.10.2026): no event
 * block, no module, no function module and no statement at program level. The process map then begins at every FORM
 * no PERFORM of the source names — its caller is outside this source (`formEntries`, lib/abap/process-skeleton.ts;
 * DESIGN.md §5.8) — and draws what those perform as their steps. The transformation said the same program had no
 * entry point and dropped the FORM as never reached: the order-integrity example's only process was in no package.
 * Both now say one thing — no entry point, the process begins at these FORMs, called from outside — and these FORMs
 * and the ones they perform are carried. Empty when the original has an entry point. In source order.
 */
export function calledFromOutsideOf(facts: Pick<EngineFacts, 'statements' | 'blocks' | 'graph'>): string[] {
  const { statements, blocks, graph } = facts;
  if (blocks.containers.some((c) => c.kind === 'event' || c.kind === 'module' || c.kind === 'function')) return [];
  if (implicitStartOfSelection(statements, blocks.containers).length > 0) return [];
  const forms = new Set(graph.forms.map((f) => f.name));
  const roots = graph.neverPerformed.filter((n) => forms.has(n));
  // Routines that only perform one another in a ring: the process map's own fallback, every unreached FORM.
  const beginnings = roots.length > 0 ? roots : graph.unreachable.filter((n) => forms.has(n));
  const unreached = new Set(graph.unreachable);
  const out = new Set<string>();
  const visit = (name: string) => {
    if (out.has(name) || !forms.has(name) || !unreached.has(name)) return;
    out.add(name);
    for (const e of graph.edges) if (e.from === name && e.fromKind === 'form') visit(e.to);
  };
  for (const b of beginnings) visit(b);
  return graph.forms.filter((f) => out.has(f.name)).map((f) => f.name);
}

/* ------------------------------------------------------- the routines */

export interface Routine {
  /**
   * The routine's key in the plan: the FORM's name, or `CLASS=>METHOD` for a method of a local class (scaffold 17,
   * 18.10.2026). Methods of different classes share names — `CALCULATE_TAX` of an invoice and of a credit note — and
   * keyed by the bare name the second replaced the first: the order-integrity example's five methods became three
   * units, and the two lost ones were in no list of what is not carried.
   */
  key: string;
  name: string;
  kind: 'form' | 'method';
  lineStart: number;
  lineEnd: number;
  parameters: FormDefinition['parameters'];
  /** For a method: the local class. */
  owner: string | null;
}

/** What the classification reads of a source's facts. */
export type RoutineFacts = Pick<EngineFacts, 'source' | 'statements' | 'blocks' | 'graph' | 'contract' | 'material'>;

/** Every routine of the source, who calls it, and which of them get no unit of their own. */
export interface RoutineScope {
  /** FORMs, then methods of local classes, in source order. */
  routines: Routine[];
  byName: Map<string, Routine>;
  /** The key of the routine a FORM or METHOD container is (`routineKeyOf`). */
  keyOf(c: Container): string;
  /** A caller by its key: a method's PERFORM is the call of that class's method, not of every method of its name. */
  fromKey(e: { from: string | null; lineStart: number }): string | null;
  callers: Map<string, Set<string>>;
  /** FORMs nothing in the source reaches. */
  unreachable: Set<string>;
  /** No entry point: the FORMs the process map begins at, called from outside — carried, not unreachable. */
  outsideCalled: Set<string>;
  reachable: Routine[];
  /** Small routines folded into their single caller. */
  helper: Set<string>;
  /** Demo-data routines. */
  fixture: Set<string>;
  /** Routines wholly inside the lines a key user configures. */
  configured: Set<string>;
  /** The routine a helper is folded into: a key, `(program)` for the orchestrator, null when it cannot be told. */
  hostOf(name: string): string | null;
}

/** The routines of a source, classified. `keyUserRanges`: the lines a key user configures (`PlanInput.keyUser`). */
export function classifyRoutines(facts: RoutineFacts, keyUserRanges: ReadonlyArray<{ lineStart: number; lineEnd: number }> = []): RoutineScope {
  const { blocks, graph, contract, material } = facts;

  // ---- routines: FORMs, then methods of local classes (in source order)
  const routines: Routine[] = graph.forms.map((f) => ({ key: f.name, name: f.name, kind: 'form', lineStart: f.lineStart, lineEnd: f.lineEnd, parameters: f.parameters, owner: null }));
  for (const c of blocks.containers) {
    if (c.kind !== 'method') continue;
    const owner = ownerClassOf(blocks.containers, c);
    routines.push({ key: methodKey(owner, c.name), name: c.name, kind: 'method', lineStart: c.lineStart, lineEnd: c.lineEnd, parameters: [], owner });
  }
  const byName = new Map(routines.map((r) => [r.key, r]));
  /** The key of the routine a FORM or METHOD container is (`routineKeyOf`). */
  const keyOf = (c: Container) => routineKeyOf(blocks.containers, c);
  const unreachable = new Set(graph.unreachable);
  // No entry point (scaffold 17): the FORMs the process map begins at, called from outside — carried, not unreachable.
  const outsideCalled = new Set(calledFromOutsideOf(facts));

  // ---- callers (PERFORM edges; '(program)' for event blocks and program level), as the measurement counts them
  // A caller by its key: a method's PERFORM is the call of that class's method, not of every method of its name.
  const fromKey = (e: { from: string | null; lineStart: number }): string | null => {
    const c = e.from === null ? null : containerAt(blocks.containers, e.lineStart);
    return c && (c.kind === 'form' || c.kind === 'method') && c.name === e.from ? keyOf(c) : e.from;
  };
  const callers = new Map<string, Set<string>>();
  for (const e of graph.edges) {
    if (!callers.has(e.to)) callers.set(e.to, new Set());
    callers.get(e.to)!.add(fromKey(e) ?? '(program)');
  }
  const within = (line: number, r: { lineStart: number; lineEnd: number }) => line >= r.lineStart && line <= r.lineEnd;
  const rulesIn = (r: Routine) => material.filter((m) => (m.routine ?? '').toUpperCase() === r.name && (r.kind === 'form' || m.ranges.some((x) => within(x.lineStart, r)))).length;
  const guardsIn = (r: Routine) => contract.guards.filter((g) => within(g.line, r)).length;
  const writesIn = (r: Routine) => graph.databaseWrites.filter((w) => within(w.lineStart, r)).length;

  const reachable = routines.filter((r) => r.kind === 'method' || !unreachable.has(r.name) || outsideCalled.has(r.name));
  const helper = new Set<string>();
  const fixture = new Set<string>();
  // The original's demo cases, read by their shape rather than their name (`golden-master.ts`): the routine
  // that builds the baseline rows from literals and the one that holds the case switch are demo data too.
  // The QM acceptance program's BUILD_BASELINE (580 lines of literal rows) went to the model in five parts,
  // and the PM program's APPLY_CASE as a unit over budget (scaffold 15, 16.10.2026).
  const demoCases = readGoldenMaster(facts.source);
  const demoByShape = new Set(demoCases ? [demoCases.baseRoutine.name, demoCases.caseRoutine.name].filter(Boolean).map((n) => n.toUpperCase()) : []);
  for (const r of reachable) {
    if (r.kind !== 'form') continue;
    const span = r.lineEnd - r.lineStart + 1;
    const nCallers = callers.get(r.name)?.size ?? 0;
    // Demo data first: a small demo routine is still demo data, not a helper of its caller.
    if (DEMO_NAME.test(r.name) || demoByShape.has(r.name)) fixture.add(r.name);
    else if (span < FOLD_MAX_LINES && rulesIn(r) === 0 && guardsIn(r) === 0 && writesIn(r) === 0 && nCallers === 1) helper.add(r.name);
  }
  // Scaffold 20 (3.0.19): a routine wholly inside the lines a key user configures is no unit (`PlanInput.keyUser`).
  const configured = new Set<string>();
  for (const r of reachable) {
    if (fixture.has(r.name) || helper.has(r.name)) continue;
    if (keyUserRanges.some((k) => r.lineStart >= k.lineStart && r.lineEnd <= k.lineEnd)) configured.add(r.key);
  }
  for (let changed = configured.size > 0; changed; ) {
    changed = false;
    for (const r of reachable) {
      if (r.kind !== 'form' || configured.has(r.key) || fixture.has(r.name)) continue;
      const from = callers.get(r.name);
      if (!from || from.size === 0 || graph.callbacks.some((c) => c.to === r.name)) continue;
      if ([...from].every((c) => configured.has(c))) {
        configured.add(r.key);
        helper.delete(r.name);
        changed = true;
      }
    }
  }
  // Reached only from demo-data routines: also a fixture (§7.1 rule 6).
  for (let changed = true; changed; ) {
    changed = false;
    for (const r of reachable) {
      if (r.kind !== 'form' || helper.has(r.name) || fixture.has(r.name)) continue;
      const from = callers.get(r.name);
      if (!from || from.size === 0 || graph.callbacks.some((c) => c.to === r.name)) continue;
      if ([...from].every((c) => fixture.has(c))) {
        fixture.add(r.name);
        changed = true;
      }
    }
  }

  // ---- folding: a helper goes into its single caller; chains resolve to the first non-folded host
  const hostOf = (name: string, depth = 0): string | null => {
    if (!helper.has(name)) return name;
    if (depth > 64) return null;
    const from = [...(callers.get(name) ?? [])][0];
    if (!from || from === '(program)') return '(program)';
    const r = byName.get(from);
    if (!r) return '(program)'; // called from an event block or module: the orchestrator
    return hostOf(from, depth + 1);
  };

  return { routines, byName, keyOf, fromKey, callers, unreachable, outsideCalled, reachable, helper, fixture, configured, hostOf: (name) => hostOf(name) };
}

/** A routine the rebuild leaves out because of the source alone — no decision, no configuration. */
export interface RoutineNotCarried {
  routine: string;
  reason: 'unreachable' | 'fixture';
  lineStart: number;
  lineEnd: number;
}

/**
 * The routines no package of this source carries, whatever is decided about its rules: those nothing reaches, the
 * demo-data routines, and a helper folded into one of them. A function of the source alone, so the engine cases that
 * read it stay reproducible from the signed source. In source order.
 */
export function routinesNotCarried(facts: RoutineFacts): RoutineNotCarried[] {
  const s = classifyRoutines(facts);
  const out: RoutineNotCarried[] = [];
  for (const r of s.routines) {
    const at = { routine: r.name, lineStart: r.lineStart, lineEnd: r.lineEnd };
    if (r.kind === 'form' && s.unreachable.has(r.name) && !s.outsideCalled.has(r.name)) out.push({ ...at, reason: 'unreachable' });
    else if (s.fixture.has(r.name)) out.push({ ...at, reason: 'fixture' });
    else if (r.kind === 'form' && s.helper.has(r.name) && s.fixture.has(s.hostOf(r.name) ?? '')) out.push({ ...at, reason: 'fixture' });
  }
  return out;
}
