import { engineReads391Apply } from '../../lib/abap/engine-reads-391-gate';
import { APP_VERSION } from '../../lib/version';

/** Does the engine of this checkout carry the readings of 3.9.1? */
export const READS_391 = engineReads391Apply(APP_VERSION);

/** What a reader sees since engine 3.9.1, or what the engine before it wrote: both stay asserted in full. */
export const since391 = <T>(now: T, before: T): T => (READS_391 ? now : before);
