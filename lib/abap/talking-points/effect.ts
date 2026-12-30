import {
  capAfterRounding, keyWithoutFunction, onlyWholeUnits, oneDirectionOnly, secondPersonByLastChange, settingOverruled,
} from './effect/calculations';
import { listedWithoutAnswer } from './effect/answers';
import { everythingWhenEmpty, recordsReadAgain, valuesCarriedOver } from './effect/carried-over';
import { checksLeftOut, limitWithoutCurrency, settingSwitchesOff } from './effect/exemptions';
import { groupsInPieces } from './effect/groups';
import { branchesCaughtBefore, limitsReadTwoWays } from './effect/ladders';
import { checkBehindSetting, failureCountsAsZero, missingBasis, mixedCurrencyTotal, onlyOneUnitConverted, validToday } from './effect/missing-values';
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
  listedWithoutAnswer,
  everythingWhenEmpty,
  groupsInPieces,
  stepsThatNeverRun,
  emptySteps,
  errorsTurnedIntoNotes,
  keyWithoutFunction,
  missingBasis,
  failureCountsAsZero,
  onlyOneUnitConverted,
  checkBehindSetting,
  validToday,
  mixedCurrencyTotal,
  onlyWholeUnits,
  oneDirectionOnly,
  capAfterRounding,
  settingOverruled,
  secondPersonByLastChange,
  checksLeftOut,
  settingSwitchesOff,
  limitWithoutCurrency,
];
