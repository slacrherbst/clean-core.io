import { readingOf, type Reading } from '../outcome/reading';
import type { TalkingPoint } from '../types';

/** The lines that write into a file opened at a statement. */
function writes(r: Reading, open: number): number[] {
  const { p } = r;
  const name = p.units[open][2];
  return p.list.filter((s) => s.kind === 'Transfer' && p.units[s.index][p.units[s.index].indexOf('TO') + 1] === name).map((s) => s.index);
}

/** The line that tells the reader it worked, right behind a call. */
function success(r: Reading, call: number): number[] {
  const { p } = r;
  const said = p.list.find((s) => s.index > call && s.index < call + 14 && p.routineOf(s.index) === p.routineOf(call) && ['Write', 'Message'].includes(s.kind) && p.units[s.index].some((x) => /CREATED|POSTED|SAVED|ANGELEGT|GEBUCHT|GESICHERT/i.test(x)));
  return said ? [said.index] : [];
}

/**
 * More lines for points that name a step but not where it shows: the lines a test run writes into the file it opens,
 * and the message of success for something that is never saved. The statements of the points stay as they are.
 */
export function withEvidence(points: readonly TalkingPoint[], source: string, engineVersion: string | null): TalkingPoint[] {
  const wanted = points.some((x) => x.kind === 'test-run-leaves-traces' || x.kind === 'never-saved');
  const r = wanted ? readingOf(source, engineVersion) : null;
  if (!r) return [...points];
  const { p, acts } = r;
  return points.map((x) => {
    const more = x.kind === 'test-run-leaves-traces' ? acts.filter((a) => a.kind === 'file' && x.proof.includes(p.row(a.statement))).flatMap((a) => writes(r, a.statement)).slice(0, 3)
      : x.kind === 'never-saved' ? acts.filter((a) => a.kind === 'post' && x.proof.includes(p.row(a.statement))).flatMap((a) => success(r, a.statement)) : [];
    return more.length ? { ...x, proof: [...new Set([...x.proof, ...more.map((i) => p.row(i))])].sort((a, b) => a - b) } : x;
  });
}
