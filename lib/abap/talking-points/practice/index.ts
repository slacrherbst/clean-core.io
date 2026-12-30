import { readingOf, type Reading } from '../outcome/reading';
import type { TalkingPoint, TalkingPointDetector } from '../types';
import { addedBeforeTheCheck, calendarDays, emptyStep, restIsDropped } from './amounts';
import { firstEntryCounts, laterRuleWins, oneDecidesForAll, onlyAWarning, onOneExactDay, recognisedByText, stopsAtANumber } from './decisions';
import { checkOnlyWhenFilled, endsBeforeTheChecks, firstProblemOnly, kindsWithoutTreatment, leftOutSilently } from './left-out';
import { lastRecordForAll, oneItemStopsAll, onlyNormalDocuments, permissionForAPart, reversalsLeftOut, stockOfAllLocations, successByOneMessage } from './sap-data';
import { leftToTheCaller, outBeforeMarked, savedInsideTheCall, storedBeforeTheStep, testCountsAsDone } from './saving';
import { defaultWhenNotFound, fixedOrganization, keptForTheSession, onlyOpenEnded } from './settings';

const reading = (detect: (r: Reading) => TalkingPoint[]): TalkingPointDetector => (source, options) => {
  const r = readingOf(source, options.engineVersion);
  return r ? detect(r) : [];
};

/** What the daily work meets and nobody reads in the code: cases without a rule, silent skips, fixed values, half saved work. */
export const PRACTICE_DETECTORS: readonly TalkingPointDetector[] = [
  ...[storedBeforeTheStep, savedInsideTheCall, outBeforeMarked, leftToTheCaller, testCountsAsDone].map(reading),
  permissionForAPart, oneItemStopsAll, laterRuleWins, lastRecordForAll, kindsWithoutTreatment, endsBeforeTheChecks, checkOnlyWhenFilled, defaultWhenNotFound, onlyAWarning,
  oneDecidesForAll, addedBeforeTheCheck, emptyStep, calendarDays, restIsDropped, firstEntryCounts, stopsAtANumber, onOneExactDay, successByOneMessage, reversalsLeftOut, onlyOpenEnded, keptForTheSession,
  recognisedByText, fixedOrganization, leftOutSilently, firstProblemOnly, stockOfAllLocations, onlyNormalDocuments,
];
