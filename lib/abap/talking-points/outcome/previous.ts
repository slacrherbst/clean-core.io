import type { TalkingPoint } from '../types';
import { variableWords, newTrace } from '../../../business-language/context-words';
import { isCustomerName } from '../../../engine4/conventions';
import { declared } from './assume';
import type { Use } from './names';
import { point } from './point';
import type { Program } from './program';
import type { Reading } from './reading';
import { outcomeOf } from './result';
import { askedBy, fixedValue, sameBranch } from './settled';

/**
 * A record is handled with a value that belongs to the record before it.
 *
 * The rule: a variable keeps its content from one pass of a loop to the next. `SELECT SINGLE` and `READ TABLE` leave
 * their target unchanged when they find nothing, and a branch that is not taken assigns nothing. The point is made
 * where one pass can fill the variable and use it, and the next can use it without filling or clearing it.
 *
 * Left alone, because it is meant that way: a value kept for a group of records (`AT NEW`, a comparison with the key
 * of the record before), a value that decides itself whether it is filled, a running total, a sign that only says "yes".
 */
export function valueOfPrevious(r: Reading): TalkingPoint[] {
  const { p } = r;
  const out: TalkingPoint[] = [];
  for (const [key, uses] of p.uses) {
    const e = declared(p, key);
    if (!e || !['data', 'attribute', 'inline'].includes(e.kind) || e.type.table) continue;
    if (uses.some((x) => x.mode === 'fill' || x.mode === 'open' && !['CallFunction', 'Perform', 'CallMethod', 'MethodCall'].includes(p.list[x.statement].kind))) continue;
    const writes = uses.filter((x) => x.mode === 'write' && r.whole.has(x.statement));
    const reads = uses.filter((x) => (x.mode === 'read' || x.mode === 'test') && r.whole.has(x.statement) && !uses.some((y) => y.statement === x.statement && y.mode !== 'read' && y.mode !== 'test'));
    if (!writes.length || !reads.length || onlyYes(p, writes)) continue;
    // A running total or a text that grows, and a value that is compared before it is set.
    if (writes.some((w) => reads.some((x) => x.statement === w.statement) || uses.some((x) => x !== w && x.statement === w.statement) || askedBy(p, w.statement).some((g) => p.usesAt(g).some((x) => x.key === key)))) continue;
    // Emptied or filled at the start of a group: kept for its records on purpose.
    if (uses.some((x) => x.mode !== 'read' && x.mode !== 'test' && inGroup(p, x.statement))) continue;
    const hit = found(r, uses, writes, reads, e.scope);
    if (!hit) continue;
    const said = r.words.source ? variableWords(e.name, { ...r.words.source, trace: newTrace() }) : null;
    const what = said && /^[a-z][a-z ]{2,30}$/i.test(said) ? said.toLowerCase() : null;
    out.push(point(p, 'value-of-previous-record', 2, hit.lead, [hit.write.statement, hit.read.statement],
      what ? `A record can be handled with the ${what} of the record before it.` : 'A record can be handled with a value of the record before it.',
      hit.missed ? 'When the program finds nothing for a record, it does not empty the value it read for the record before, and goes on with it.' : 'The program sets this value only in some cases. In the others it goes on with what the record before left behind.',
      hit.missed ? 'What should apply to a record for which nothing is found?' : 'What should apply to a record that fits none of these cases?'));
    if (out.length === 2) break;
  }
  return out;
}

/** Only ever one fixed value: a sign that stays on. */
function onlyYes(p: Program, writes: readonly Use[]): boolean {
  const values = writes.map((w) => fixedValue(p, w.statement)?.value ?? null);
  return values.every((v) => v !== null) && new Set(values.filter((v) => v !== '')).size < 2;
}

/** A write of the whole variable, or of the component that is read, or of a part of it. */
const covers = (write: string, read: string) => write === read || read.startsWith(`${write}-`) || write.startsWith(`${read}-`);

function found(r: Reading, uses: readonly Use[], writes: readonly Use[], reads: readonly Use[], scope: string): { write: Use; read: Use; missed: boolean; lead: number } | null {
  const { p } = r;
  const local = scope.startsWith('routine:') ? writes[0] && p.routineOf(writes[0].statement) : null;
  for (const read of reads) {
    const own = p.loops(read.statement);
    const stops = new Map<number, Use>();
    for (const x of uses) if (x.mode !== 'read' && x.mode !== 'test' && covers(x.name, read.name)) stops.set(x.statement, x);
    for (const write of writes) {
      if (!covers(write.name, read.name) || write.statement === read.statement) continue;
      const loop = p.loops(write.statement).find((x) => own.includes(x));
      if (loop === undefined) continue;
      // A local variable starts empty with every call of its routine.
      if (local && p.routineOf(loop) !== local) continue;
      const looks = mayMiss(p, write.statement);
      if (looks && p.list[read.statement].kind === 'Write') continue;
      if (p.list[write.statement].kind === 'ReadTable' && read.mode !== 'test' && !['If', 'ElseIf', 'Case', 'Check'].includes(p.list[read.statement].kind)) continue;
      if (looks && !mayBeMissing(p, write.statement)) continue;
      const guards = [...askedBy(p, write.statement), ...(p.routineOf(loop) === p.routineOf(write.statement) ? [] : p.callers(p.routineOf(write.statement)).flatMap((e) => askedBy(p, e.statement)))].filter((g) => p.loops(g).includes(loop) || p.loops(write.statement)[0] === loop);
      if (!looks && (!guards.length || guards.every((g) => fixedForRun(p, g)) || !guards.every((g) => p.list[g].kind !== 'Case' || fromData(p, g)))) continue;
      if (guards.some((g) => p.usesAt(g).some((x) => x.key === write.key || lastSeen(p, x.key, g, write.statement, loop)))) continue;
      const stop = (i: number) => i === loop || stops.has(i);
      // This pass: filled, then used, and still there when the next one starts.
      const on = p.walk(p.after(write.statement).filter((i) => i >= 0), { stop, up: true, known: r.real.known }).seen;
      if (!on.has(read.statement) || !on.has(loop)) continue;
      // The next pass: used without being filled.
      const start = p.after(loop)[0];
      if (start === undefined || start < 0) continue;
      const plain = p.walk([start], { stop, known: r.real.known }).seen;
      let missed = false;
      let bare = plain.has(read.statement) && !looks;
      if (looks && plain.has(write.statement)) {
        const end = outcomeOf(p, write.statement);
        const miss = end.checked ? end.failed : end.worked;
        bare = missed = p.walk(miss, { stop, known: r.real.known }).seen.has(read.statement);
      }
      if (!bare || told(p, write.statement, read.statement, looks)) continue;
      const around = askedBy(p, read.statement);
      return { write, read, missed, lead: missed ? write.statement : guards.filter((g) => !around.includes(g)).at(-1) ?? write.statement };
    }
  }
  return null;
}

/**
 * A setting or a price that nobody maintained is an everyday case; the customer of an existing order is not. Looked at
 * are own tables and records found by several keys together.
 */
function mayBeMissing(p: Program, i: number): boolean {
  const u = p.units[i];
  if (p.list[i].kind === 'ReadTable') return true;
  const where = u.indexOf('WHERE');
  const table = u[u.indexOf('FROM') + 1] ?? '';
  return isCustomerName(table) || (where > 0 && u.slice(where).includes('AND'));
}

/** The question is about an option of the program only: every record of a run gets the same answer. */
const fixedForRun = (p: Program, i: number): boolean => {
  const asked = p.usesAt(i);
  return p.list[i].kind === 'Else' || p.list[i].kind === 'Case' && !asked.length || (asked.length > 0 && asked.every((x) => ['parameter', 'constant'].includes(declared(p, x.key)?.kind ?? '')));
};

/** The question goes over a field of the data, not over a sign the program sets itself. */
function fromData(p: Program, i: number): boolean {
  const x = p.units[i][1] ?? '';
  return /-/.test(x) && !(p.uses.get(p.key(x, i)) ?? []).some((w) => w.mode === 'write' && w.name === x);
}

/** `SELECT SINGLE` and `READ TABLE`: nothing found, nothing written. An aggregate always gives a row. */
function mayMiss(p: Program, i: number): boolean {
  const u = p.units[i];
  if (p.list[i].kind === 'ReadTable') return u.includes('INTO') && !u.includes('INDEX');
  return p.list[i].kind === 'Select' && u.includes('SINGLE') && !u.some((x, k) => /^(?:SUM|MAX|MIN|AVG|COUNT)$/.test(x) && u[k + 1] === '(') && !u.includes('COUNT(*)');
}

/** Filled once per group of records. */
function inGroup(p: Program, i: number): boolean {
  for (let b = p.tree.blocks[p.tree.owner[i]] ?? null; b; b = b.parent!) if (['at', 'onchange', 'on'].includes(b.kind) || (b.opener !== null && ['At', 'AtNew', 'AtFirst', 'AtLast', 'AtEndOf', 'OnChange'].includes(p.list[b.opener].kind))) return true;
  return false;
}

/** The guard compares with something the loop itself sets behind it: the key of the record before. */
function lastSeen(p: Program, key: string, guard: number, write: number, loop: number): boolean {
  return (p.uses.get(key) ?? []).some((x) => x.statement > guard && ['write', 'clear'].includes(x.mode) && p.loops(x.statement).includes(loop) && p.list[x.statement].kind === 'Assignment' && (askedBy(p, x.statement).includes(guard) || (p.routineOf(guard) !== p.routineOf(write) && p.routineOf(x.statement) === p.routineOf(write))));
}

/** The use stands under a question that goes with the filling one: the two are never apart. */
function told(p: Program, write: number, read: number, looks: boolean): boolean {
  const heads = askedBy(p, read);
  const before = (at: number): void => {
    for (let k = p.range(p.routineOf(at)).first; k < at; k++) {
      const leaves = ['Continue', 'Exit', 'Return'].includes(p.list[k].kind) && askedBy(p, k).length > 0;
      if (leaves || (p.list[k].kind === 'Check' && sameBranch(p, k, at))) heads.push(k, ...askedBy(p, k));
    }
  };
  for (const e of p.callers(p.routineOf(read))) { heads.push(...askedBy(p, e.statement)); before(e.statement); }
  before(read);
  // A question around both says nothing about the one without the other.
  const around = askedBy(p, write);
  const names = (list: readonly number[]) => list.flatMap((h) => p.usesAt(h).filter((x) => x.mode === 'read' || x.mode === 'test').map((x) => x.name));
  const asked = new Set(names(heads.filter((h) => !around.includes(h))));
  const linked = new Set(names(around.filter((h) => !heads.includes(h))));
  // What is set next to the filling, right behind the search, or as a sign in the same routine says whether it happened.
  const { first, last } = p.range(p.routineOf(write));
  for (let k = first; k <= last; k++) {
    if (k === write) continue;
    if (fixedValue(p, k) || (sameBranch(p, k, write) && around.length > 0) || (looks && k > write && k < write + 8)) for (const x of p.usesAt(k)) if (x.mode !== 'read' && x.mode !== 'test') linked.add(x.name);
  }
  for (const x of p.usesAt(write)) if (x.mode === 'write') linked.delete(x.name);
  return [...asked].some((k) => linked.has(k));
}
