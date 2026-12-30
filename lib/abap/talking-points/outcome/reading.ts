import { actsOf, wordsFor, type Act, type Words } from './acts';
import { assume } from './assume';
import { programOf, type Program } from './program';

/** What every outcome detector starts from: the program, what it does to the world, and the words for it. */
export interface Reading {
  p: Program;
  acts: readonly Act[];
  words: Words;
  /** Every statement a run can come to. */
  whole: ReadonlySet<number>;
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
    out = { p, words, acts: actsOf(p, words), whole: assume(p, new Map()).walk.seen };
  }
  cache.set(id, out);
  if (cache.size > 2) cache.delete(cache.keys().next().value as string);
  return out;
}
