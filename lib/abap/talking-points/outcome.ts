import { readingOf, type Reading } from './outcome/reading';
import { inputDeleted, takesBackEarlier, tooEarly } from './outcome/half-done';
import { folderOnly, namedPerson, neverSaved, notAwaited, pastTheStandard } from './outcome/left-to-others';
import { lockKept } from './outcome/locks';
import { doneAllTheSame, neverChecked } from './outcome/outcome-of-steps';
import { neverShown } from './outcome/unseen';
import { valueOfPrevious } from './outcome/previous';
import { endsUntold, neverAppears } from './outcome/silent-end';
import { testRun } from './outcome/test-run';
import type { TalkingPoint, TalkingPointDetector } from './types';

const reading = (detect: (r: Reading) => TalkingPoint[]): TalkingPointDetector => (source, options) => {
  const r = readingOf(source, options.engineVersion);
  return r ? detect(r) : [];
};

/** What is changed, kept, lost or left unsaid at the end of a run. */
export const OUTCOME_DETECTORS: readonly TalkingPointDetector[] = [
  testRun, notAwaited, tooEarly, inputDeleted, takesBackEarlier, neverSaved, doneAllTheSame, neverChecked, neverShown, valueOfPrevious, endsUntold, neverAppears, folderOnly, lockKept, pastTheStandard, namedPerson,
].map(reading);
