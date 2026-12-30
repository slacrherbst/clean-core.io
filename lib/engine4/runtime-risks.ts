/**
 * Engine 5 (release 3.9.0): what a program risks while it runs — the second half of the statement inventory.
 *
 * `statement-verdicts.ts` answers a statement by its kind. These risks need the statement's surroundings: the loop
 * around a read, the check in front of `FOR ALL ENTRIES`, the lock before a change. Every rule is one of the ABAP
 * language and stands with its subject in `RISKS`; none depends on a name of a program, and none is about the
 * language version, so none of them says anything about clean core.
 *
 * Where the source cannot settle a risk, the reading says nothing rather than something wrong: a check found
 * anywhere it could count silences the finding, and the text says "in this source" where a check may stand outside.
 * Only an `IF` that provably lets the empty table through to the read does not count (`letsEmptyThrough`). A lock counts
 * for the whole program: which tables a lock object covers stands in the dictionary, not in the source, and the lock on
 * a document's header is how its items are protected.
 *
 * Pure: imports only within `lib/engine4/`. On the product path from engine 3.9.0 (`lib/abap/construct-findings.ts`).
 */
import { enclosingBlocks, type Block, type BlockTree } from './blocks';
import type { CallEdge } from './calls';
import { isCustomerName } from './conventions';
import type { Effect, EffectSummary } from './effects';
import type { Reference, ReferenceTable } from './references';
import { unitsOf, type StatementKind } from './statement-kinds';
import type { SubjectText } from './statement-verdicts';
import type { Statement } from './statements';
import { scopeKey } from './symbols';

export type RiskSubject =
  | 'read-in-loop' | 'all-entries' | 'any-rows' | 'for-update' | 'wait' | 'cursor-commit' | 'no-lock'
  | 'dynamic-module' | 'dynamic-class' | 'dynamic-destination' | 'idoc-direct';

const risk = (severity: SubjectText['severity'], title: string, why: string, by: string): SubjectText => ({ verdict: 'risk', say: 'risk', severity, title, why, by });

export const RISKS: Readonly<Record<RiskSubject, SubjectText>> = {
  'read-in-loop': risk('Medium', 'Database read inside a loop',
    'The read runs once for every pass of the loop, here or in the routine the loop calls, so the run time grows with the number of rows.',
    'Read all rows once before the loop — with a join, or with the keys of the table — and take them from an internal table inside it.'),
  'all-entries': risk('High', 'FOR ALL ENTRIES without a check for an empty table',
    'When the driver table is empty, the database ignores every condition that uses it and can return the whole table. No check that keeps an empty table from this read was found in this source.',
    'Run the read only when the driver table is not empty (IF … IS NOT INITIAL), or replace it with a join.'),
  'any-rows': risk('Low', 'UP TO n ROWS without ORDER BY',
    'Which rows come back is not defined without ORDER BY: the same data can give another result after an upgrade, a new index or a move of the database.',
    'Add ORDER BY with the sort order the program expects. Where only the existence of a row matters, say so with a SELECT for a constant.'),
  'for-update': risk('Medium', 'Database lock with SELECT … FOR UPDATE',
    'The row stays locked in the database until the next commit or rollback, and others wait for it. SAP programs do not see this lock: they work with lock objects.',
    'Set the lock through a lock object before the read, and release it with the end of the transaction.'),
  wait: risk('Medium', 'Program waits (WAIT)',
    'WAIT gives up the work process and with it triggers a database commit: changes made before it are final and a later ROLLBACK WORK does not take them back. Open database cursors are closed.',
    'Remove the fixed waiting time and react to the event it waits for, or move the follow-up step into a job of its own.'),
  'cursor-commit': risk('High', 'Commit, rollback or WAIT while a database cursor is open',
    'A database commit or rollback closes the cursor of a SELECT … ENDSELECT and of a FETCH loop. The next pass then ends in a runtime error, with part of the data processed.',
    'Read a package into an internal table, close the cursor, and commit after the package is processed.'),
  'no-lock': risk('Medium', 'Table is read and changed without a lock',
    'Between the read and the change another user or job can change the same row, and one of the two changes is lost. No lock request was found in this source.',
    'Set the lock through the lock object of the table before the read; in a RAP business object the framework does it.'),
  'dynamic-module': risk('Medium', 'Called function module is chosen at run time',
    'The source does not say which function module runs, so neither this analysis nor a where-used list can name it, and whoever controls the value controls what is called.',
    'Call through an interface with one class per variant, chosen by configuration, or check the name against a fixed list first.'),
  'dynamic-class': risk('Medium', 'Class or method is chosen at run time',
    'The name of the class or method comes from a value, so neither this analysis nor a where-used list can say which code runs, and a wrong name ends in a runtime error.',
    'Keep the allowed names in one configured place, let every class implement one interface, and catch the exception for an unknown name.'),
  'dynamic-destination': risk('Low', 'System that is called is chosen at run time',
    'The RFC destination comes from a variable, so the source does not say which system receives the call.',
    'Read the destination from one configured place and document the system behind it; for the target architecture it becomes a communication arrangement or a destination service entry.'),
  'idoc-direct': risk('High', 'IDoc inbound function called directly',
    'The function posts the document without the IDoc layer around it: no IDoc is stored, so there is no status, no restart and no protection against posting twice.',
    'Hand the message to the inbound interface, which stores the IDoc first, or post through a released API of the business object.'),
};

export interface RuntimeRisk {
  subject: RiskSubject;
  /** Index of the statement the risk stands on. */
  statement: number;
  /** What the title names (`no-lock`: the table, `idoc-direct`: the function module). */
  object?: string;
}

/** The read source with the readings of L4 and L5 this module asks. */
export interface RiskSource {
  list: readonly Statement[];
  tree: BlockTree;
  references: ReferenceTable;
  effects: EffectSummary;
}

/**
 * The program each statement belongs to, counted from 0: an upload can hold several, one after the other, and a
 * check or a lock of one says nothing about another.
 */
export function programUnits(list: readonly Statement[]): number[] {
  let unit = 0;
  let seen = false;
  return list.map((s) => {
    if (s.context === 'abap' && (s.kind === 'Report' || s.kind === 'Program' || s.kind === 'FunctionPool')) {
      if (seen) unit += 1;
      seen = true;
    }
    return unit;
  });
}

const LOOPS = new Set(['loop', 'do', 'while', 'select', 'provide']);
const READS = new Set<StatementKind>(['Select', 'SelectLoop', 'With', 'WithLoop', 'OpenCursor']);
const CONDITIONS = new Set<StatementKind>(['If', 'ElseIf', 'Check', 'While', 'Case', 'Assert']);
/** Calls that commit or roll back the database at once. */
const DATABASE_COMMIT = /^(?:DB_COMMIT|DB_ROLLBACK)$/;
/** SAP's naming of the function modules that process an inbound IDoc. */
const IDOC_INBOUND = /^IDOC_INPUT_\w+$/;

/** What the readings below share: units, loops and call sites, each computed once per statement. */
class Reading {
  private readonly units: string[][];
  readonly unitOf: number[];
  readonly routineOf = new Map<number, string>();
  readonly edgesAt = new Map<number, CallEdge[]>();
  readonly callersOf = new Map<string, CallEdge[]>();
  /** The `IF` block a statement opens. */
  readonly ifAt = new Map<number, Block>();

  constructor(readonly s: RiskSource) {
    this.units = s.list.map((x) => (x.context === 'native' ? [] : unitsOf(x.tokens)));
    this.unitOf = programUnits(s.list);
    const keyOfBlock = new Map(s.effects.graph.routines.map((r) => [r.block, r.key]));
    for (const x of s.list) {
      const routine = [...enclosingBlocks(s.tree, x.index)].reverse().find((b) => keyOfBlock.has(b.id));
      this.routineOf.set(x.index, routine ? keyOfBlock.get(routine.id)! : 'PROGRAM');
    }
    for (const b of s.tree.blocks) if (b.kind === 'if' && b.opener !== null) this.ifAt.set(b.opener, b);
    for (const e of s.effects.graph.edges) {
      push(this.edgesAt, e.statement, e);
      if (e.to) push(this.callersOf, e.to, e);
    }
  }

  u(i: number): string[] { return this.units[i] ?? []; }

  /** The loops around a statement, innermost last; a statement that opens a loop does not stand in it. */
  loops(i: number) {
    return enclosingBlocks(this.s.tree, i).filter((b) => LOOPS.has(b.kind) && b.opener !== i);
  }
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const held = map.get(key);
  if (held) held.push(value);
  else map.set(key, [value]);
}

/** Every effect a call from this statement certainly reaches in this source. */
function reachedFrom(r: Reading, i: number): Effect[] {
  return (r.edgesAt.get(i) ?? [])
    .filter((e) => e.to && (e.how === 'static' || e.how === 'dispatch'))
    .flatMap((e) => r.s.effects.routines.get(e.to!)?.reached ?? []);
}

function readsInLoops(r: Reading, direct: readonly Effect[]): RuntimeRisk[] {
  const out = new Set<number>();
  for (const e of direct) if (e.kind === 'dbRead' && r.loops(e.statement).length) out.add(e.statement);
  for (const i of r.edgesAt.keys()) if (r.loops(i).length && reachedFrom(r, i).some((e) => e.kind === 'dbRead')) out.add(i);
  return [...out].map((statement) => ({ subject: 'read-in-loop', statement }));
}

/** Is `name` tested for rows by statement `i`? `IS [NOT] INITIAL` and `lines( )` test it, wherever the result goes. */
function testsRows(r: Reading, i: number, name: string): boolean {
  const u = r.u(i);
  if (!u.includes(name)) return false;
  const kind = r.s.list[i].kind;
  if (CONDITIONS.has(kind) || kind === 'Assignment') return u.includes('INITIAL') || u.includes('LINES');
  // `DESCRIBE TABLE t LINES n` tests nothing until a condition reads `n`.
  if (kind !== 'Describe') return false;
  const count = u[u.indexOf('LINES') + 1];
  return !!count && r.s.list.some((x) => x.index > i && CONDITIONS.has(x.kind) && r.u(x.index).includes(count));
}

/**
 * `SELECT … INTO TABLE t`, `READ TABLE t` followed by a condition on SY-SUBRC: the program knows whether rows came to
 * the read at `at`. A read that only takes `t` as its own driver table says nothing about the rows of `t`.
 */
function resultTested(r: Reading, i: number, name: string, at: number): boolean {
  const s = r.s.list[i];
  if (!(s.kind === 'Select' || s.kind === 'ReadTable') || !r.u(i).some((x, k, u) => x === name && !(u[k - 1] === 'IN' && u[k - 2] === 'ENTRIES') && !(u[k - 1] === '@' && u[k - 2] === 'IN'))) return false;
  for (let k = i + 1; k < r.s.list.length && r.routineOf.get(k) === r.routineOf.get(i); k++) {
    if (CONDITIONS.has(r.s.list[k].kind) && r.u(k).some((x) => x === 'SY-SUBRC' || x === 'SY-DBCNT') && !letsEmptyThrough(r, k, name, at, true)) return true;
    if (READS.has(r.s.list[k].kind) || r.s.list[k].kind === 'ReadTable') return false;
  }
  return false;
}

/** What one comparison is when `name` has no rows: `never` true, `always` true, or open. `afterRead`: SY-SUBRC and SY-DBCNT tell it too. */
function whenEmpty(test: string, name: string, afterRead: boolean): 'never' | 'always' | null {
  const rows = [`${name} IS NOT INITIAL`, `NOT ${name} IS INITIAL`, ...(afterRead ? ['SY-SUBRC = 0', 'SY-SUBRC EQ 0', 'SY-SUBRC IS INITIAL'] : [])];
  const none = [`${name} IS INITIAL`, ...(afterRead ? ['SY-SUBRC <> 0', 'SY-SUBRC NE 0', 'SY-SUBRC IS NOT INITIAL'] : [])];
  for (const count of [`LINES ( ${name} )`, ...(afterRead ? ['SY-DBCNT'] : [])]) {
    rows.push(...['> 0', 'GT 0', '<> 0', 'NE 0', '>= 1', 'GE 1'].map((x) => `${count} ${x}`));
    none.push(...['= 0', 'EQ 0', '< 1', 'LT 1'].map((x) => `${count} ${x}`));
  }
  return rows.includes(test) ? 'never' : none.includes(test) ? 'always' : null;
}

const LIST_OUTPUT = new Set<StatementKind>(['Write', 'Uline', 'Skip', 'NewLine', 'NewPage', 'Format', 'Position']);

/** A statement that neither leaves, nor calls anything, nor can put a row into `name`: output and plain values. */
function changesNothing(r: Reading, i: number, name: string): boolean {
  const u = r.u(i);
  const kind = r.s.list[i].kind;
  if (r.s.list[i].context !== 'abap') return false;
  if (u.includes(name)) return LIST_OUTPUT.has(kind);
  if (LIST_OUTPUT.has(kind)) return !u.includes('(');
  if (kind === 'Message') return !u.includes('RAISING') && (/^[SI]\d{3}$/.test(u[1] ?? '') || /^'[SI]'$/.test(u[u.indexOf('TYPE') + 1] ?? ''));
  return (kind === 'Assignment' || kind === 'Clear') && !u.some((x) => x === '(' || /^<|->|=>/.test(x));
}

/**
 * Does the read at `at` run with an empty table although the `IF` at `test` asks for its rows? Said only where the
 * source settles it: the `IF` is closed before the read, on the read's own path; the branch an empty table takes — or
 * none — leaves nothing, calls nothing and fills nothing; and no other condition stands between the two that could
 * repeat what the `IF` found out. `IF t IS NOT INITIAL. SORT t. ENDIF. SELECT … FOR ALL ENTRIES IN t` is the case.
 */
function letsEmptyThrough(r: Reading, test: number, name: string, at: number, afterRead: boolean): boolean {
  const b = r.ifAt.get(test);
  if (!b || b.closer === null || b.last >= at || r.routineOf.get(test) !== r.routineOf.get(at)) return false;
  const around = new Set(enclosingBlocks(r.s.tree, test).map((x) => x.id));
  if (enclosingBlocks(r.s.tree, at).some((x) => x.id === b.id || !around.has(x.id))) return false;
  for (let i = b.last + 1; i < at; i++) if (CONDITIONS.has(r.s.list[i].kind)) return false;
  for (let k = 0; k < b.branches.length; k++) {
    const head = b.branches[k].head;
    if (head === null) return false;
    const condition = r.s.list[head].kind === 'Else' ? '' : r.u(head).slice(1).filter((x) => x !== '[' && x !== ']' && x !== '@').join(' ');
    const joined = !/ (?:OR|EQUIV|BETWEEN) |\(/.test(condition.split(`LINES ( ${name} )`).join(''));
    const tests = condition.split(' AND ');
    if (joined && tests.some((x) => whenEmpty(x, name, afterRead) === 'never')) continue;
    const end = b.branches[k + 1]?.head ?? b.closer;
    for (let i = head + 1; i < end; i++) if (!changesNothing(r, i, name)) return false;
    if (tests.length === 1 && whenEmpty(condition, name, afterRead) === 'always') break;
  }
  return true;
}

/** Is the driver table known to have rows where statement `at` runs — checked before it, looped over, or just filled? */
function rowsKnown(r: Reading, name: string, at: number, depth = 0): boolean {
  const routine = r.routineOf.get(at)!;
  const around = new Set(enclosingBlocks(r.s.tree, at).map((b) => b.id));
  for (const b of enclosingBlocks(r.s.tree, at)) if (b.kind === 'loop' && b.opener !== null && r.u(b.opener).includes(name)) return true;
  // A name no routine declares can be checked anywhere in the program; a local one only in its own routine.
  const local = scopeKey(r.s.effects.graph.symbols, name, at).startsWith('routine:');
  for (const x of r.s.list) {
    if (r.unitOf[x.index] !== r.unitOf[at]) continue;
    if (local && (r.routineOf.get(x.index) !== routine || x.index >= at)) continue;
    if ((testsRows(r, x.index, name) && !letsEmptyThrough(r, x.index, name, at, false)) || (x.index !== at && resultTested(r, x.index, name, at))) return true;
    // A row appended on every path to the read.
    if (x.index < at && r.routineOf.get(x.index) === routine && (x.kind === 'Append' || x.kind === 'Insert') && r.u(x.index).includes(name)
      && enclosingBlocks(r.s.tree, x.index).every((b) => around.has(b.id))) return true;
  }
  if (!local || depth > 2) return false;
  // A parameter: every call in this source stands behind a check of the table it passes.
  const calls = r.callersOf.get(routine) ?? [];
  return calls.length > 0 && calls.every((e) => r.u(e.statement).some((actual) => /^[A-Z_<]/.test(actual) && rowsKnown(r, actual, e.statement, depth + 1)));
}

function selectForms(r: Reading): RuntimeRisk[] {
  const out: RuntimeRisk[] = [];
  for (const s of r.s.list) {
    if (s.context === 'native' || !READS.has(s.kind)) continue;
    const u = r.u(s.index);
    const words = (...w: string[]) => u.findIndex((_, i) => w.every((x, k) => u[i + k] === x));
    const driver = words('ENTRIES', 'IN');
    if (driver > 0 && s.context === 'abap') {
      const name = u.slice(driver + 2).find((x) => x !== '@') ?? '';
      if (!rowsKnown(r, name, s.index)) out.push({ subject: 'all-entries', statement: s.index });
    }
    if (words('UP', 'TO') > 0 && words('ORDER', 'BY') < 0 && !u.includes('COUNT')) out.push({ subject: 'any-rows', statement: s.index });
    if (words('FOR', 'UPDATE') > 0) out.push({ subject: 'for-update', statement: s.index });
  }
  return out;
}

/** The cursor a commit at this statement would close: a SELECT loop around it, or a loop that fetches. */
function openCursorAround(r: Reading, i: number, held: ReadonlySet<string>): boolean {
  return r.loops(i).some((b) => {
    if (b.kind === 'select') return true;
    for (let k = b.first; k <= b.last; k++) {
      if (r.s.list[k].kind !== 'Fetch') continue;
      const u = r.u(k);
      if (!held.has(u.slice(u.indexOf('CURSOR') + 1).find((x) => x !== '@') ?? '')) return true;
    }
    return false;
  });
}

function commitsAndWaits(r: Reading, direct: readonly Effect[]): RuntimeRisk[] {
  const out: RuntimeRisk[] = [];
  const ends = new Set<number>();
  for (const e of direct) if (e.kind === 'commit' || e.kind === 'rollback') ends.add(e.statement);
  for (const s of r.s.list) {
    if (s.context !== 'abap') continue;
    if (s.kind === 'Wait') { out.push({ subject: 'wait', statement: s.index }); ends.add(s.index); }
    if (reachedFrom(r, s.index).some((e) => e.kind === 'commit' || e.kind === 'rollback')) ends.add(s.index);
  }
  for (const x of r.s.references.references) if (x.kind === 'functionModule' && x.name && DATABASE_COMMIT.test(x.name)) ends.add(x.statement);
  // `OPEN CURSOR WITH HOLD c` keeps the cursor over a database commit.
  const held = new Set(r.s.list.filter((s) => s.kind === 'OpenCursor' && r.u(s.index).includes('HOLD')).map((s) => r.u(s.index).slice(r.u(s.index).indexOf('HOLD') + 1).find((x) => x !== '@') ?? ''));
  for (const i of ends) if (openCursorAround(r, i, held)) out.push({ subject: 'cursor-commit', statement: i });
  return out;
}

/** `SELECT` a row, `UPDATE` or `MODIFY` it, and nothing in the program asks for a lock. */
function unlockedChanges(r: Reading, direct: readonly Effect[]): RuntimeRisk[] {
  const unit = (e: Effect) => r.unitOf[e.statement];
  const locked = new Set(direct.filter((e) => e.kind === 'lock').map(unit));
  for (const s of r.s.list) {
    if (s.kind === 'SetLocks' || (READS.has(s.kind) && r.u(s.index).join(' ').includes('FOR UPDATE'))) locked.add(r.unitOf[s.index]);
  }
  const read = new Set(direct.filter((e) => e.kind === 'dbRead' && e.object).map((e) => `${unit(e)}|${e.object}`));
  return direct
    .filter((e) => e.kind === 'dbWrite' && e.object && !locked.has(unit(e)) && read.has(`${unit(e)}|${e.object}`)
      && ['Update', 'Modify'].includes(r.s.list[e.statement].kind))
    .map((e) => ({ subject: 'no-lock', statement: e.statement, object: e.object! }));
}

function calls(r: Reading): RuntimeRisk[] {
  const out: RuntimeRisk[] = [];
  const modules = r.s.references.references.filter((x: Reference) => x.kind === 'functionModule');
  for (const x of modules) {
    if (!x.name && !(x.candidates?.length === 1)) out.push({ subject: 'dynamic-module', statement: x.statement });
    if (x.name && IDOC_INBOUND.test(x.name)) out.push({ subject: 'idoc-direct', statement: x.statement, object: x.name });
    const u = r.u(x.statement);
    const at = u.indexOf('DESTINATION');
    // `DESTINATION IN GROUP g` runs on this system.
    if (at > 0 && u[at + 1] !== 'IN' && /^[A-Z_<]/.test(u[at + 1] ?? '')) out.push({ subject: 'dynamic-destination', statement: x.statement });
  }
  for (const s of r.s.list) {
    if (s.context === 'native' || (s.kind !== 'CreateObject' && s.kind !== 'CallMethod')) continue;
    // `CREATE OBJECT o TYPE (name)`, `CALL METHOD o->(name)`, `CALL METHOD (class)=>m`: a name in parentheses.
    const u = r.u(s.index);
    const before = s.kind === 'CreateObject' ? ['TYPE'] : ['METHOD', '->', '=>'];
    if (u.some((x, i) => before.includes(x) && u[i + 1] === '(' && /^[A-Z_<]/.test(u[i + 2] ?? '') && u[i + 3] === ')')) out.push({ subject: 'dynamic-class', statement: s.index });
  }
  return out;
}

/** Every runtime risk of a read source, by statement; one per subject, statement and object. */
export function runtimeRisks(source: RiskSource): RuntimeRisk[] {
  const r = new Reading(source);
  const direct = [...source.effects.routines.values()].flatMap((x) => x.direct);
  const all = [...readsInLoops(r, direct), ...selectForms(r), ...commitsAndWaits(r, direct), ...unlockedChanges(r, direct), ...calls(r)];
  const seen = new Set<string>();
  return all
    .filter((x) => { const k = `${x.subject}|${x.statement}|${x.object ?? ''}`; return !seen.has(k) && !!seen.add(k); })
    .sort((a, b) => a.statement - b.statement);
}

/** A row of an SAP table is changed: the lost change is SAP's document, not the program's own list. */
export function riskSeverity(x: RuntimeRisk): SubjectText['severity'] {
  return x.subject === 'no-lock' && x.object && !isCustomerName(x.object) ? 'High' : RISKS[x.subject].severity;
}
