import type { TalkingPoint } from '../types';
import type { Act } from './acts';
import { both as joined } from './conditions';
import { declared } from './assume';
import { point } from './point';
import type { Program } from './program';
import type { Reading } from './reading';
import { outcomeOf } from './result';

/**
 * Nobody looks whether a step worked.
 *
 * The rule: a BAPI and a function module with classic exceptions report a failure only in their return parameters and
 * in `SY-SUBRC`; the program goes on either way. The point is made where the program neither asks `SY-SUBRC` nor uses
 * the returned messages before both are lost.
 */
export function neverChecked(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  const open = acts.filter((a) => ['post', 'mail', 'job', 'message'].includes(a.kind) && r.whole.has(a.statement) && p.list[a.statement].kind !== 'MethodCall' && p.list[a.statement].kind !== 'CallMethod' && p.list[a.statement].kind !== 'Assignment' && !outcomeOf(p, a.statement).checked);
  const found: Act[] = [];
  for (const a of open) {
    const u = p.units[a.statement];
    // Without `EXCEPTIONS` a function module that fails stops the program; a BAPI and a screen entry never do.
    if (p.list[a.statement].kind === 'CallFunction' && !u.includes('EXCEPTIONS') && !/^BAPI_/.test(a.object ?? '')) continue;
    // Handed on: the result goes to the caller of this source.
    if (p.usesAt(a.statement).some((x) => { const e = declared(p, x.key); return (x.mode === 'open' || x.mode === 'write') && (!e || ['formParameter', 'methodParameter', 'functionParameter', 'attribute'].includes(e.kind)); }) && !p.standalone) continue;
    // Preparing and closing a tool is no business of its own.
    if (/^(?:start|open|close|initialize) the /.test(a.phrase) || /^CHANGEDOCUMENT_/.test(a.object ?? '')) continue;
    found.push(a);
  }
  if (!found.length) return [];
  const only = found.every((a) => a.kind === 'mail');
  const lead = found.find((a) => a.kind !== 'mail') ?? found[0];
  const phrases = [...new Set([lead, ...found].map((a) => a.phrase))].slice(0, 2);
  return [point(p, 'result-never-checked', only ? 1 : 3, lead.statement, found.map((a) => a.statement),
    `Nobody notices when the program cannot ${phrases.join(' or ')}.`,
    'The step reports whether it worked, but the program does not look at the answer and goes on as if it had.',
    'How would somebody find out today that this step failed?')];
}

/**
 * A record is marked, or counted, as done although the step before it failed.
 *
 * The rule: the source asks whether the step worked, and the way after the failure comes to the same marking or
 * counting statement as the way after the success, in the same pass and without a value that tells the two apart.
 */
export function doneAllTheSame(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  const out: TalkingPoint[] = [];
  const told = new Set<number>();
  /** The routine of the step, and those that call it. */
  const above = (i: number): ReadonlySet<string> => {
    const seen = new Set([p.routineOf(i)]);
    for (const k of seen) for (const e of p.callers(k)) seen.add(p.routineOf(e.statement));
    return seen;
  };
  for (const b of acts) {
    if (!['post', 'mail', 'file', 'message'].includes(b.kind) || !r.whole.has(b.statement)) continue;
    const end = outcomeOf(p, b.statement);
    if (!end.checked || !end.failed.length) continue;
    const loops = new Set(p.loops(b.statement));
    const stop = (i: number) => loops.has(i);
    const bad = p.walk(end.failed, { known: r.real.known, stop }).seen;
    const good = p.walk(end.worked, { known: joined(end.known, r.real.known), stop }).seen;
    // What the two ways set differently: a status, an error sign.
    const onlyBad = new Set([...bad].filter((i) => !good.has(i)).flatMap((i) => p.usesAt(i)).filter((x) => ['write', 'fill', 'clear'].includes(x.mode)).map((x) => x.key));
    const onlyGood = new Set([...good].filter((i) => !bad.has(i)).flatMap((i) => p.usesAt(i)).filter((x) => ['write', 'fill', 'clear'].includes(x.mode)).map((x) => x.key));
    // What takes over one of these values says it too.
    for (let grew = true; grew;) {
      grew = false;
      for (const i of bad) if (good.has(i) && p.usesAt(i).some((x) => (x.mode === 'read' || x.mode === 'open') && (onlyBad.has(x.key) || onlyGood.has(x.key)))) for (const x of p.usesAt(i)) if (['write', 'fill', 'open'].includes(x.mode) && !onlyBad.has(x.key)) { onlyBad.add(x.key); grew = true; }
    }
    // Another way of doing the same step is tried.
    if (acts.some((a) => a.kind === b.kind && a !== b && bad.has(a.statement) && !good.has(a.statement))) continue;
    const told2 = (i: number) => p.usesAt(i).some((x) => onlyBad.has(x.key) || onlyGood.has(x.key));
    const both = [...bad].filter((i) => good.has(i));
    // Statements that depend on what tells the ways apart say something true.
    const asks = new Set(both.filter((i) => ['If', 'ElseIf', 'Check', 'Case'].includes(p.list[i].kind) && told2(i)));
    const free = asks.size ? p.walk(end.failed, { known: r.real.known, stop: (i) => stop(i) || asks.has(i) }).seen : bad;
    // A routine both ways call from their own place may be handed something else each time.
    const ownCall = (i: number) => p.callers(p.routineOf(i)).some((e) => bad.has(e.statement) !== good.has(e.statement));
    const mark = acts.find((m) => ((m.kind === 'store' && !m.log) || (m.kind === 'post' && m.phrase.startsWith('mark '))) && m !== b && both.includes(m.statement) && free.has(m.statement) && !told2(m.statement) && !ownCall(m.statement) && p.loops(m.statement).every((x) => loops.has(x)));
    if (mark && !told.has(mark.statement)) {
      told.add(mark.statement);
      out.push(point(p, 'marked-done-although-failed', 3, mark.statement, [b.statement, end.at ?? b.statement],
        `The record is kept as done even when the program could not ${b.phrase}.`,
        `The program notices the failure, but then goes on to ${mark.phrase} exactly as after a success. A later run finds the record done and does not try again.`,
        'Who picks up the cases where this step failed?'));
      continue;
    }
    const line = above(b.statement);
    const count = both.find((i) => free.has(i) && counts(p, i) && line.has(p.routineOf(i)) && !told.has(i) && !told2(i) && !ownCall(i) && !totalName(p, i) && shown(p, i));
    if (count !== undefined && !(end.failed.some((i) => counts(p, i)))) {
      told.add(count);
      out.push(point(p, 'count-includes-failures', 2, count, [b.statement, end.at ?? b.statement],
        'The number at the end also counts cases that failed.',
        `The program raises the number after it tried to ${b.phrase}, whether that worked or not.`,
        'Who reads this number, and do they take it for the cases that went through?'));
    }
  }
  return out;
}

const counts = (p: Program, i: number): boolean => p.usesAt(i).some((x) => x.mode === 'fill') && (p.list[i].kind === 'Add' || p.list[i].kind === 'Assignment') && p.units[i].includes('1');
const totalName = (p: Program, i: number): boolean => /ERR|FEHL|FAIL|BAD|NOK|REJ|TOT|ALL|READ|GES|SEL|FOUND|LINE|IDX|TABIX|TRY|NR$|STEP/.test(p.usesAt(i).find((x) => x.mode === 'fill')?.name ?? '');
const shown = (p: Program, i: number): boolean => { const k = p.usesAt(i).find((x) => x.mode === 'fill')!.key; return (p.uses.get(k) ?? []).some((x) => x.mode === 'read' && ['Write', 'Message', 'Concatenate', 'Assignment'].includes(p.list[x.statement].kind)); };

