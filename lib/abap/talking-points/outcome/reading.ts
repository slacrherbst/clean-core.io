import { actsOf, wordsFor, type Act, type Words } from './acts';
import { assume, type Assumed } from './assume';
import { realRun } from './options';
import { programOf, type Program } from './program';

/** What every outcome detector starts from: the program, what it does to the world, and the words for it. */
export interface Reading {
  p: Program;
  acts: readonly Act[];
  words: Words;
  /** Every statement a run can come to. */
  whole: ReadonlySet<number>;
  /** The run with every test option off. */
  real: Assumed;
}

const cache = new Map<string, Reading | null>();

export function readingOf(source: string, engineVersion: string | null): Reading | null {
  const id = `${engineVersion}|${source}`;
  const hit = cache.get(id);
  if (hit !== undefined) return hit;
  const p = programOf(source, engineVersion);
  let out: Reading | null = null;
  if (p) {
    const words = wordsFor(source, engineVersion);
    const whole = assume(p, new Map());
    const live = realRun(p);
    out = { p, words, acts: actsOf(p, words), whole: whole.walk.seen, real: live.size ? assume(p, live) : whole };
  }
  cache.set(id, out);
  if (cache.size > 2) cache.delete(cache.keys().next().value as string);
  return out;
}
