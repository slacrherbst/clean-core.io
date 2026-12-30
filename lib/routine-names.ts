/**
 * One name for a routine on every page (3.9.3): the product's plain words, read with the program's context, as the map
 * and Design say them ("READ_VENDOR" is "Read supplier"). Where the business language library does not know a name, its
 * own words stand, never the sentence of the map that the code does not describe the step: here the code name is the point.
 */
import { UNKNOWN_STEP, humaniseRoutine, plainContext, wordingEngine, type PlainContext } from './abap/plain-language';

export type RoutineNamer = (name: string) => string;

const ownWords: RoutineNamer = (name) => humaniseRoutine(name) || name;

export function routineNamer(source: string, engineVersion: string | null | undefined): RoutineNamer {
  if (!source.trim() || !wordingEngine(engineVersion)) return ownWords;
  let context: PlainContext | null = null;
  return (name) => {
    context ??= plainContext(source, { engineVersion: wordingEngine(engineVersion) });
    const said = humaniseRoutine(name, context);
    return !said || said === UNKNOWN_STEP ? ownWords(name) : said;
  };
}
