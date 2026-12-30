import type { TalkingPoint } from '../types';
import type { Act } from '../outcome/acts';
import { isCustomerName } from '../outcome/engine';
import { assume } from '../outcome/assume';
import { options } from '../outcome/options';
import { point } from '../outcome/point';
import type { Program } from '../outcome/program';
import type { Reading } from '../outcome/reading';

/** The name of the routine SAP calls at a point of its own process: a user exit, a form of the order screens, a BAdI. */
function exitAround(p: Program, i: number): string | null {
  for (let b = p.tree.blocks[p.tree.owner[i]] ?? null; b; b = b.parent!) {
    const name = b.name?.toUpperCase() ?? '';
    if (b.kind === 'function' && /^EXIT_/.test(name)) return name;
    if (b.kind === 'form' && /^USEREXIT_/.test(name)) return name;
    if (b.kind === 'method' && /IF_EX_\w+~/.test(name)) return name;
  }
  return null;
}

/**
 * The program stores its own record while the standard step is still open.
 *
 * The rule: a user exit or a BAdI runs inside a step of SAP that is not saved yet. A direct change there does not wait
 * for the save (`IN UPDATE TASK` would): the next screen, or a later stop, decides on its own what stays.
 */
export function storedBeforeTheStep(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  for (const a of acts) {
    if (a.kind !== 'store' || !r.whole.has(a.statement) || !a.object || !isCustomerName(a.object)) continue;
    const name = exitAround(p, a.statement);
    // The exits of the save itself, and of the update, are the right place.
    if (!name || /SAVE_DOCUMENT(?!_PREPARE)|IN_UPDATE|~(?:POST|IN_|AT_POST|UPDATE|AFTER|BEFORE_UPDATE|BEFORE_COMMIT)|_POST_/.test(name)) continue;
    const raised = p.units[a.statement].some((x) => /^[+-]$/.test(x));
    return [point(p, 'stored-before-the-step', 3, a.statement, [],
      raised ? 'The program counts the case before the main step is saved' : 'The program stores its own record before the main step is saved',
      `This part runs while SAP is still working on the entry of the user. The change ${a.thing && !a.log ? `to ${a.thing} ` : ''}does not wait for the save, so it can stay behind when the entry is refused later or left without saving.`,
      'Are there records of this program for entries that were never saved?')];
  }
  return [];
}

/** Where the routine tells its caller that it worked: a result of the interface set to "yes", or a message of type S. */
function answered(p: Program, from: number): number[] {
  const own = new Set(p.graph.symbols.symbols.filter((x) => /parameter/i.test(x.kind)).map((x) => x.name));
  const s = p.list.find((x) => x.index > from && ((x.kind === 'Assignment' && own.has(p.units[x.index][0]) && /OK$|SUCC|DONE|CREATED|POSTED|SAVED|RESULT/.test(p.units[x.index][0]) && ["'X'", 'ABAP_TRUE'].includes(p.units[x.index][2])) || (x.kind === 'Message' && /^S\d/.test(p.units[x.index][1] ?? ''))));
  return s ? [s.index] : [];
}

/**
 * A function that changes data and leaves the saving to whoever calls it.
 *
 * The rule: a change is stored for good with a commit. The source has none, and it does not run by itself.
 */
export function leftToTheCaller(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  if (p.standalone || acts.some((a) => a.kind === 'commit')) return [];
  // The source commits through a routine nobody can read here.
  const work = acts.filter((a) => (a.kind === 'store' || (a.kind === 'post' && /^BAPI_/.test(a.object ?? ''))) && r.whole.has(a.statement) && !exitAround(p, a.statement) && !p.units[a.statement].includes('TASK'));
  if (!work.length || p.graph.routines.every((x) => x.kind !== 'function' && x.kind !== 'method')) return [];
  if (p.graph.routines.some((x) => x.kind === 'module')) return [];
  if (p.list.some((s) => exitAround(p, s.index)) || p.units.some((u) => u.some((x) => /COMMIT/.test(x)))) return [];
  const last = work[work.length - 1];
  const out = acts.filter((a) => (a.kind === 'mail' || a.kind === 'file') && r.whole.has(a.statement))[0];
  return [point(p, 'left-to-the-caller', 2, last.statement, [...work.slice(0, 3).map((a) => a.statement), ...answered(p, last.statement)],
    'The program does not save for good by itself',
    `It prepares its changes and leaves the final saving to the program that calls it. If that one does not save, everything is gone, although this part has already answered.${out ? ` What it has already sent out stays.` : ''}`,
    'Which programs call this one, and do all of them save?')];
}

/**
 * A called step saves at once, before the rest of the work is done.
 *
 * The rule: the call is told to commit (`…COMMIT… = 'X'`). What follows in the same run is saved later, on its own.
 */
export function savedInsideTheCall(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  for (const s of p.list) {
    if (s.kind !== 'CallFunction' || !r.whole.has(s.index)) continue;
    const u = p.units[s.index];
    const i = u.findIndex((x, k) => /^(?!NO).*COMMIT/.test(x) && u[k + 1] === '=' && ["'X'", 'ABAP_TRUE'].includes(u[k + 2]));
    if (i < 0 || u[2]?.includes('TRANSACTION')) continue;
    const loops = new Set(p.loops(s.index));
    const ahead = p.walk(p.after(s.index).filter((x) => x >= 0), { stop: (x) => loops.has(x) }).seen;
    const later = acts.find((a) => (a.kind === 'store' || a.kind === 'post') && a.statement !== s.index && ahead.has(a.statement));
    if (!later) continue;
    const what = r.words.module((u[2] ?? '').replace(/['`]/g, ''));
    return [{
      ...point(p, 'saved-inside-the-call', 3, s.index, [later.statement],
        what ? `The program saves at once when it has to ${what}, before its own record is safe` : 'One step is saved at once, before the program has stored its own record',
        `The step is told to save by itself. When the program then cannot ${later.phrase}, the first part stays and nothing takes it back; a repeated run can do it a second time.`,
        'Who finds the cases where only the first part was saved?'),
    }];
  }
  return [];
}

/**
 * The file goes out first, the records are marked afterwards.
 *
 * The rule: a written file is not taken back. A change that comes behind it in the same run can fail or never happen.
 */
export function outBeforeMarked(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  for (const f of acts) {
    if (f.kind !== 'file' || !r.whole.has(f.statement)) continue;
    const name = p.units[f.statement][2];
    const lines = p.list.filter((s) => s.kind === 'Transfer' && p.units[s.index].at(p.units[s.index].indexOf('TO') + 1) === name).map((s) => s.index);
    if (!lines.length) continue;
    const from = lines[lines.length - 1];
    const loops = new Set(p.loops(from));
    const ahead = p.walk([from], { known: r.real.known }).seen;
    const mark = acts.find((a) => a.kind === 'store' && !/ERR|FEHL/.test(a.object ?? '') && ahead.has(a.statement) && !p.loops(a.statement).some((x) => loops.has(x)) && !p.walk([a.statement]).seen.has(f.statement));
    if (!mark) continue;
    const log = mark.log;
    return [point(p, 'file-before-marked', 2, mark.statement, [f.statement, from],
      log ? 'The file is complete before the run is recorded' : 'The file is written before the change is stored',
      `When the run stops in between, the file is already there, but the program did not ${mark.phrase}. A new run writes the file a second time.`,
      'Would the receiver notice when the same records come twice?')];
  }
  return [];
}

/**
 * A test run counts like a real one.
 *
 * The rule: with the test option on, the run does not come to the posting, but it does come to the statement that raises
 * the number of handled records, and the program shows this number.
 */
export function testCountsAsDone(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  for (const o of options(p)) {
    const test = assume(p, o.values);
    const held = acts.filter((a): a is Act => (a.kind === 'post' || a.kind === 'store') && !a.log && r.whole.has(a.statement) && !test.walk.seen.has(a.statement));
    for (const a of held) {
      const loop = p.loops(a.statement)[0];
      if (loop === undefined) continue;
      const line = new Set([p.routineOf(a.statement), ...p.callers(p.routineOf(a.statement)).map((e) => p.routineOf(e.statement))]);
      const count = p.list.find((s) => {
        if (!test.walk.seen.has(s.index) || !line.has(p.routineOf(s.index)) || !p.loops(s.index).includes(loop)) return false;
        const u = p.units[s.index];
        const one = (s.kind === 'Add' && u[1] === '1') || (s.kind === 'Assignment' && u.length === 5 && u[3] === '+' && u[4] === '1');
        const fill = one ? p.usesAt(s.index).find((x) => x.mode === 'fill') : undefined;
        if (!fill || /ERR|FEHL|FAIL|BAD|NOK|REJ|TOT|ALL|READ|GES|SEL|FOUND|LINE|IDX|TABIX|TRY|NR$|STEP|POS|LOOP|SKIP/.test(fill.name)) return false;
        // What it counts was really done in the test as well.
        const near = p.tree.owner[s.index];
        if (acts.some((x) => (x.kind === 'store' || x.kind === 'post') && x.statement !== s.index && test.walk.seen.has(x.statement) && p.tree.owner[x.statement] === near && Math.abs(x.statement - s.index) < 4)) return false;
        const shown = (p.uses.get(fill.key) ?? []).some((x) => x.mode === 'read' && ['Write', 'Message', 'Concatenate'].includes(p.list[x.statement].kind));
        return shown;
      });
      if (!count) continue;
      return [point(p, 'test-counts-as-done', 2, count.index, [o.statement, a.statement],
        'The numbers of a run without posting look like those of a real one',
        `Without the final step the program still raises the number it shows at the end, although it did not ${a.phrase}.`,
        'Can the reader of the list tell a test from a real run?')];
    }
  }
  return [];
}
