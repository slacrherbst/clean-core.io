import type { TalkingPoint } from '../types';
import { point } from './point';
import type { Reading } from './reading';
import { outcomeOf } from './result';
import { askedBy } from './settled';

/**
 * A record stays locked for others after the program has left.
 *
 * The rule: a lock of `ENQUEUE_…` is held until its `DEQUEUE_…`, a commit or rollback, or the end of the whole session.
 * Leaving a function, a method or a screen releases nothing. A report ends its session with itself, so there only a
 * lock that is carried from one record to the next counts.
 */
export function lockKept(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  const out: TalkingPoint[] = [];
  // In a screen program the way from one screen to the next is not in the source.
  if (p.graph.routines.some((x) => x.kind === 'module')) return out;
  const object = (name: string | null) => (name ?? '').replace(/^.*?(?:ENQUEUE|DEQUEUE)_|_(?:ENQUEUE|DEQUEUE)$/, '');
  // A routine of another program that is called to unlock.
  const elsewhere = p.list.filter((s) => s.kind === 'Perform' && /UNLOCK|RELEASE_?LOCK|DEQ|ENTSPERR/.test(p.units[s.index][1] ?? '')).map((s) => s.index);
  for (const l of acts) {
    if (l.kind !== 'lock' || !l.object || !r.whole.has(l.statement)) continue;
    const frees = new Set([...elsewhere, ...acts.filter((a) => a.kind === 'commit' || a.kind === 'rollback' || (a.kind === 'unlock' && (object(a.object) === object(l.object) || object(a.object) === 'ALL'))).map((a) => a.statement)]);
    const unlocks = acts.filter((a) => a.kind === 'unlock' && frees.has(a.statement));
    const got = outcomeOf(p, l.statement);
    if (!got.checked) continue;
    const w = p.walk(got.worked, { known: got.known, stop: (i) => frees.has(i) || i === l.statement });
    const leaves = [...w.ends].filter((i) => !frees.has(i)).filter((i) => {
      const kind = p.list[i].kind;
      return ['Exit', 'Return', 'Check', 'Raise', 'RaiseException', 'Message'].includes(kind) && !p.standalone && (kind !== 'Message' || p.units[i].includes('RAISING'));
    });
    const again = p.loops(l.statement).find((x) => w.seen.has(x) && p.routineOf(x) === p.routineOf(l.statement));
    if (!p.standalone && !unlocks.length && again !== undefined) {
      out.push(point(p, 'lock-kept', 2, l.statement, [again],
        'The program locks one record after the other and releases none of them.',
        'It locks each record it looks at, also those it does not use in the end. They stay locked for everybody else until the calling program saves or ends.',
        'Do people run into locked records although nobody works on them?'));
      continue;
    }
    const early = leaves.length > 0 && unlocks.length > 0;
    if (p.standalone) {
      // In a report: the next record is taken while the lock of this one is still held.
      const loop = p.loops(l.statement)[0];
      if (loop === undefined || !unlocks.length || !w.seen.has(loop)) continue;
      const by = [...w.seen].find((i) => ['Continue', 'Check'].includes(p.list[i].kind) && p.after(i).includes(loop));
      if (by === undefined) continue;
      out.push(point(p, 'lock-kept', 2, by, [l.statement, ...unlocks.map((a) => a.statement)],
        'A record that is skipped stays locked for everybody else.',
        'The program locks each record before it works on it and unlocks it at the end. On one way it goes on to the next record before it comes to the unlocking, so the record stays locked until the whole run is over.',
        'Do people run into locked records while this program is running?'));
      continue;
    }
    if (!early) continue;
    const lead = leaves.sort((a, b) => a - b)[0];
    out.push(point(p, 'lock-kept', 2, lead, [l.statement, ...leaves.slice(0, 6), ...leaves.slice(0, 6).flatMap((i) => askedBy(p, i).slice(0, 1)), ...unlocks.map((a) => a.statement).slice(0, 2)],
      'When the program stops early, the record stays locked for everybody else.',
      `The program locks the record at the start and unlocks it at the regular end. ${leaves.length > 1 ? `On ${leaves.length} other ways out` : 'On another way out'} it leaves without unlocking, so the record stays locked until the person or the calling program ends the session.`,
      'Do colleagues sometimes find a record locked although nobody works on it?'));
  }
  return out;
}
