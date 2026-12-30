import type { TalkingPoint } from '../types';
import type { Act } from './acts';
import { listed } from './acts';
import { assume } from './assume';
import { options } from './options';
import type { Reading } from './reading';
import type { Program } from './program';

/** The act is told to test itself: the module gets the option, or a fixed test sign. */
function toldToTest(p: Program, act: Act, values: ReadonlyMap<string, string>): boolean {
  const u = p.units[act.statement];
  return u.some((x, i) => /TEST|SIMU|CHECK_?ONLY|NO_?COMMIT/.test(x) && u[i + 1] === '=') || u.some((x, i) => u[i - 1] === '=' && values.has(p.key(x, act.statement)));
}

/**
 * A test, preview or "list only" run that still leaves something behind.
 *
 * The rule: with the option at the value of a test run, every decision that reads it is settled (`assume`). What the
 * run then still comes to happens in a test run too. The option counts as a test option only when its name says so
 * and when it really keeps at least one act from happening — the program itself treats it as one.
 */
export function testRun(r: Reading): TalkingPoint[] {
  const { p, acts } = r;
  const out: TalkingPoint[] = [];
  const said = new Set<number>();
  const outward = acts.filter((a) => !['commit', 'rollback', 'lock', 'unlock'].includes(a.kind));
  if (!outward.length) return out;
  for (const o of options(p)) {
    const test = assume(p, o.values);
    const real = r.whole;
    const held = acts.filter((a) => real.has(a.statement) && (!test.walk.seen.has(a.statement) || toldToTest(p, a, test.values)));
    if (!held.length) continue;
    const kept = held.filter((a) => outward.includes(a));
    const isBack = (i: number) => acts.some((a) => a.statement === i && a.kind === 'rollback');
    const isSave = (i: number) => acts.some((a) => a.statement === i && a.kind === 'commit');
    const still = outward.filter((a) => {
      if (!test.walk.seen.has(a.statement) || said.has(a.statement) || toldToTest(p, a, test.values)) return false;
      if (a.undone) {
        const next = p.after(a.statement).filter((x) => x >= 0);
        // What a rollback takes back on every way leaves no trace.
        const later = p.walk([a.statement], { known: test.known, stop: (i) => isBack(i) });
        if (!later.ends.size && next.length) return false;
        // A posting is stored only with a save after it.
        if (['post', 'message', 'folder', 'workflow'].includes(a.kind) && ![...later.seen].some((i) => i !== a.statement && isSave(i))) return a.kind === 'folder';
      }
      return true;
    });
    if (!still.length) continue;
    const phrases = [...new Set(still.map((a) => a.phrase))];
    still.sort((a, b) => rank(b) - rank(a) || a.statement - b.statement);
    const top = [...new Set(still.map((a) => a.phrase))].slice(0, 3);
    const lead = still[0];
    const keeps = [...new Set(kept.map((a) => a.phrase))].filter((x) => !phrases.includes(x)).slice(0, 2);
    for (const a of still) said.add(a.statement);
    const run = o.sort === 'test' ? 'A test run' : o.held ? 'Without the option to book or save, the program' : 'A run that should only show the result';
    out.push({
      kind: 'test-run-leaves-traces',
      title: `${run} can still ${listed(top)}.`,
      detail: `${o.sort === 'test' ? 'The program has an option for a test run' : o.held ? 'The program has an option that has to be set before it books or saves' : 'The program has an option that only shows the result'}.${keeps.length ? ` It keeps the program from going on to ${listed(keeps)}.` : ' It holds back other steps.'} ${still.length > 1 ? 'The steps named above do' : 'This step does'} not depend on it.`,
      question: o.sort === 'test' ? 'What may a test run leave behind, and does everybody who starts one know about it?' : 'Should a run without storing leave nothing behind, or is this wanted?',
      lineStart: p.row(lead.statement),
      lineEnd: p.list[lead.statement].end.row,
      proof: [...new Set([p.row(o.statement), ...still.map((a) => p.row(a.statement))])].sort((a, b) => a - b),
      weight: still.some((a) => rank(a) >= 3) ? 3 : 2,
    });
  }
  return out;
}

function rank(a: Act): number {
  if (a.kind === 'mail' || a.kind === 'post' || a.kind === 'message' || a.kind === 'deleteFile') return 4;
  if (a.kind === 'store' && !a.log) return 3;
  if (a.kind === 'file' || a.kind === 'job' || a.kind === 'folder' || a.kind === 'workflow') return 2.5;
  return a.log ? 2 : 1;
}
