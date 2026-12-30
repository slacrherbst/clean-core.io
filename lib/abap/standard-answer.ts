/**
 * The answer to "Could SAP standard already do this?" as the screens and documents show it (release 3.9.2): its shape and
 * its fixed sentences. The matcher that fills it is `lib/abap/standard-match.ts`, the data `lib/standard-library.ts`.
 *
 * No imports, so a client component can use it: the matcher brings the readers of the engine, the library 650 kB.
 */

export type MatchStrength = 'strong' | 'likely';

export interface StandardSign {
  kind: 'words' | 'table' | 'field' | 'function' | 'transaction';
  /** The sign as the program writes it. */
  text: string;
  /** Up to three lines, ascending. */
  lines: number[];
}

export interface StandardMatch {
  id: string;
  area: string;
  task: string;
  name: string;
  does: string;
  where: string;
  editions: 'private' | 'public' | 'both' | 'unclear';
  strength: MatchStrength;
  /** The sentence for a reader. */
  sentence: string;
  signs: StandardSign[];
  check: string[];
  gaps: string[];
  sources: Array<{ label: string; ref: string; url: string | null }>;
}

/** The small typed answer a screen and the delivery package show. */
export interface StandardAnswer {
  outcome: 'known' | 'none';
  /** One sentence, always shown. */
  sentence: string;
  matches: StandardMatch[];
  /** How many functions the library holds, so "none" can be read for what it is. */
  librarySize: number;
}

/** What the answer rests on, shown next to it. */
export const STANDARD_ANSWER_LIMIT =
  'Read from the code only. Whether the standard function fits, is licensed and is set up in your system has to be checked by you.';

export const STANDARD_NONE_SENTENCE =
  'No SAP standard function in our library matches this program well enough to name it. That does not mean that SAP has none.';

/** The lines a match rests on, ascending: the first of each sign shown. */
export function linesOfMatch(match: StandardMatch): number[] {
  return [...new Set(match.signs.map((s) => s.lines[0]))].sort((a, b) => a - b);
}
