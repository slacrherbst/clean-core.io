import type { TalkingPoint } from '../types';
import type { Act } from './acts';
import { both, type Known } from './conditions';
import { isName, keyOf } from './names';
import { point } from './point';
import type { Program } from './program';
import type { Reading } from './reading';
import { outcomeOf } from './result';
import { askedBy, settled } from './settled';

const isSaved = (r: Reading) => { const s = new Set(r.acts.filter((a) => a.kind === 'commit').map((a) => a.statement)); return (i: number) => s.has(i); };
const isBack = (r: Reading) => { const s = new Set(r.acts.filter((a) => a.kind === 'rollback').map((a) => a.statement)); return (i: number) => s.has(i); };


/**
 * A file, a mail or a saved change stands although the step it belongs to did not work.
 *
 * The rule: a file on the server, a sent mail and a committed change are not taken back by `ROLLBACK WORK` or by the
 * end of the program. The point is made only where the source itself reckons with the later step failing (it asks for
 * the result), the later step follows the first one in the same pass, and the way after the failure neither deletes
 * the file nor changes the same record again.
 */
export function tooEarly(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  const out: TalkingPoint[] = [];
  const saved = isSaved(r);
  const back = isBack(r);
  const later = acts.filter((a) => a.kind === 'post' || a.kind === 'store');
  const told = new Set<string>();
  for (const a of acts) {
    if (!r.whole.has(a.statement)) continue;
    const loops = new Set(p.loops(a.statement));
    const pass = (i: number) => loops.has(i);
    let from: number[] = [];
    let first: string | null = null;
    let kind = '';
    let sign: Known | null = null;
    /** What comes before the later step. */
    let before: ((b: number) => ReadonlySet<number>) | null = null;
    if (a.kind === 'file' && isServerFile(p, a)) {
      // The file is complete with its last line; what fails before that is part of writing it.
      const lines = p.list.filter((s) => s.kind === 'Transfer' && sameName(p, a, s.index)).map((s) => s.index);
      if (!lines.length) continue;
      from = [lines[lines.length - 1]];
      first = 'The file is already written'; kind = 'file-before-booking';
    } else if (a.kind === 'mail') { from = [a.statement]; first = 'The e-mail is already sent'; kind = 'mail-before-booking'; }
    else if (a.kind === 'store' && !a.log && a.undone) {
      const done = outcomeOf(p, a.statement);
      sign = settled(p, a.statement);
      const known = both(done.known, sign);
      const w = p.walk(done.worked, { known, stop: (i) => saved(i) || back(i) || pass(i) });
      from = [...w.seen].filter(saved);
      before = (b) => p.walk(done.worked, { known, stop: (i) => saved(i) || back(i) || pass(i) || i === b }).seen;
      first = a.thing ? `The change to ${a.thing} is already saved` : 'The first change is already saved'; kind = 'saved-before-next-step';
    }
    if (!from.length || !first) continue;
    sign ??= settled(p, a.statement);
    const ahead = p.walk(from, { stop: pass, known: sign }).seen;
    for (const b of later) {
      if (b === a || !ahead.has(b.statement) || b.statement === a.statement || b.object === a.object) continue;
      if (kind === 'saved-before-next-step' && b.kind !== 'post') continue;
      if (kind === 'file-before-booking' && /\bfile\b/.test(b.phrase)) continue;
      if (b.log && kind !== 'file-before-booking') continue;
      // Both stand in one pass the other way round too: no first and second.
      if (p.walk([b.statement], { stop: (i) => p.loops(b.statement).includes(i) }).seen.has(a.statement)) continue;
      const end = outcomeOf(p, b.statement);
      if (!end.checked || !end.failed.length) continue;
      if (before) { const first = before(b.statement); if (!from.some((i) => first.has(i))) continue; }
      const after = p.walk(end.failed, { stop: pass }).seen;
      // Already there, so it is changed instead: no failure.
      if (acts.some((x) => x !== b && x.kind === 'store' && x.object === b.object && after.has(x.statement))) continue;
      if (acts.some((x) => after.has(x.statement) && ((x.kind === 'deleteFile' && a.kind === 'file') || (x.kind === 'store' && x.object === a.object && a.kind === 'store')))) continue;
      const id = `${kind}|${a.object}`;
      if (told.has(id)) break;
      told.add(id);
      const second = b.log ? 'record the run' : b.phrase;
      out.push(point(p, kind, 3, a.statement, [...from.filter((i) => i !== a.statement).slice(0, 1), b.statement, end.at ?? b.statement],
        `${first} before the program tries to ${second}.`,
        `If the program then cannot ${second}, ${a.kind === 'file' ? 'the file stays where it is' : a.kind === 'mail' ? 'the e-mail is out all the same' : 'the first part stays as it is'}; nothing in the program takes it back.`,
        a.kind === 'file' ? 'What happens with a file whose second step failed: does the receiver notice?' : a.kind === 'mail' ? 'Who corrects the message when the second step fails?' : 'Who finds and finishes the cases where only the first part was done?'));
      break;
    }
  }
  return out;
}

const isServerFile = (p: Program, a: Act) => p.list[a.statement].kind === 'OpenDataset';
function sameName(p: Program, a: Act, transfer: number): boolean {
  const name = a.object;
  const u = p.units[transfer];
  const to = u[u.indexOf('TO') + 1];
  return !!name && !!to && (to === name || (isName(to) && isName(name) && keyOf(p.graph.symbols, to, transfer) === keyOf(p.graph.symbols, name, a.statement)));
}

/**
 * A rollback also takes back work that had gone well.
 *
 * The rule: `ROLLBACK WORK` undoes every database change since the last `COMMIT WORK`, whichever record it belongs to.
 * Two shapes prove it: the way from a change that worked, through the head of the loop, to the rollback of a later pass
 * holds no commit; or the changes of a whole loop are still unsaved when a step outside that loop fails.
 */
function breaksOff(p: Program, i: number): boolean {
  for (let at = p.after(i), n = 0; n < 4 && at.length === 1 && at[0] >= 0; n++) {
    if (p.list[at[0]].kind === 'Message' && p.after(at[0])[0] < 0) return true;
    at = p.after(at[0]);
  }
  return false;
}

export function takesBackEarlier(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  const saved = isSaved(r);
  const back = isBack(r);
  const changes = acts.filter((a) => a.undone && (a.kind === 'store' || a.kind === 'post') && r.real.walk.seen.has(a.statement));
  for (const b of acts) {
    if (b.kind !== 'rollback' || !r.whole.has(b.statement)) continue;
    // The run breaks off with a message: all or nothing, and somebody is told.
    if (breaksOff(p, b.statement)) continue;
    const loops = p.loops(b.statement);
    const hit = changes.find((a) => {
      const own = p.loops(a.statement);
      const done = outcomeOf(p, a.statement);
      if (a.kind === 'post' && !done.checked) return false;
      const w = p.walk(done.worked, { known: both(done.known, r.real.known), stop: (i) => saved(i) || back(i) }).seen;
      if (own.filter((x) => loops.includes(x)).some((loop) => w.has(loop) && p.walk([loop], { known: r.real.known, stop: (i) => saved(i) || back(i) }).seen.has(b.statement))) return true;
      return own.some((x) => !loops.includes(x)) && w.has(b.statement) && (a.kind === 'post' || !!a.thing);
    });
    if (!hit) continue;
    const loop = p.loops(hit.statement).some((x) => loops.includes(x));
    return [point(p, 'rollback-takes-earlier-work', 3, b.statement, [hit.statement, ...askedBy(p, b.statement).slice(0, 1)],
      loop ? 'One failed record also takes back records that were fine.' : 'One failure also takes back work that had gone well.',
      `When ${loop ? 'a record' : 'this step'} fails, the program undoes everything since it last saved. ${loop ? 'It does not save after every record, so' : 'It did not save before, so all'} ${hit.thing ? `changes to ${hit.thing}` : 'changes'} ${loop ? 'of earlier records that had worked are lost with it' : 'made up to then are lost with it'}.`,
      'Is it noticed today which good records were undone, and who runs them again?')];
  }
  return [];
}

/**
 * The input file is deleted before its content is safely stored.
 *
 * The rule: `DELETE DATASET` removes the file at once, whatever the program does afterwards.
 */
export function inputDeleted(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  const out: TalkingPoint[] = [];
  for (const d of acts) {
    if (d.kind !== 'deleteFile' || !r.whole.has(d.statement) || !isName(d.object ?? '')) continue;
    const key = keyOf(p.graph.symbols, d.object!, d.statement);
    const loops = new Set(p.loops(d.statement));
    // The file is read first: a run comes from the read to the deletion within one pass.
    const read = p.list.find((s) => s.kind === 'ReadDataset' && !p.dead(s.index) && isName(p.units[s.index][2]) && keyOf(p.graph.symbols, p.units[s.index][2], s.index) === key
      && p.walk([s.index], { stop: (i) => loops.has(i) }).seen.has(d.statement));
    if (!read) continue;
    const after = p.walk([d.statement], { stop: (i) => loops.has(i) }).seen;
    const next = acts.find((a) => (a.kind === 'post' || (a.kind === 'store' && !a.log)) && after.has(a.statement));
    if (!next) continue;
    out.push(point(p, 'input-deleted-first', 3, d.statement, [read.index, next.statement],
      'The incoming file is deleted before its content is processed.',
      `The program reads the file, deletes it, and only then tries to ${next.phrase}. If the run stops in between, the original is gone.`,
      'Is there another copy of the file that a repeated run could use?'));
  }
  return out;
}

