import { everythingWhenEmpty, recordsReadAgain, valuesCarriedOver } from './effect/carried-over';
import { groupsInPieces } from './effect/groups';
import { branchesCaughtBefore, limitsReadTwoWays } from './effect/ladders';
import { emptySteps, errorsTurnedIntoNotes, stepsThatNeverRun } from './effect/never-runs';
import { replacedInputs, replacedValues } from './effect/replaced';
import type { TalkingPointDetector } from './types';

/** Values, limits and branches that do not take effect the way a reader of the screen or of the rule expects. */
export const EFFECT_DETECTORS: readonly TalkingPointDetector[] = [
  replacedInputs,
  replacedValues,
  branchesCaughtBefore,
  limitsReadTwoWays,
  recordsReadAgain,
  valuesCarriedOver,
  everythingWhenEmpty,
  groupsInPieces,
  stepsThatNeverRun,
  emptySteps,
  errorsTurnedIntoNotes,
];
