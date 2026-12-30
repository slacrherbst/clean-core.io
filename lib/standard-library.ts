import library from '@/lib/generated/standard-library.json';
import type { StandardAnswer } from '@/lib/abap/standard-answer';
import { matchStandard, readStandardFacts, type StandardFunction } from '@/lib/abap/standard-match';

/**
 * The library of SAP standard functions and the answer for one source (release 3.9.2).
 *
 * **Server-only.** The data file is about 650 kB. The screens get the answer for their program from
 * `/api/projects/[projectId]/findings` and import types only (`tests/engine-392-standard-match.spec.ts` walks the imports).
 *
 * Built by `scripts/standard-library/build.mjs`: own wording, a source per entry, and no entry that rests on professional
 * knowledge alone.
 */
export const STANDARD_LIBRARY = library as unknown as readonly StandardFunction[];

/** The standard functions known for what this source does, or openly none. */
export function standardAnswerOf(source: string, engineVersion: string | null | undefined): StandardAnswer {
  return matchStandard(readStandardFacts(source, engineVersion), STANDARD_LIBRARY);
}
