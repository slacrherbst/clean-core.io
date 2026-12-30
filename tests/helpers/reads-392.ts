import { engineReads392Apply } from '../../lib/abap/engine-reads-392-gate';
import { APP_VERSION } from '../../lib/version';

/** Does the engine of this checkout carry the readings of 3.9.2? */
export const READS_392 = engineReads392Apply(APP_VERSION);

/** What a reader sees since engine 3.9.2, or what the engine before it wrote: both stay asserted in full. */
export const since392 = <T>(now: T, before: T): T => (READS_392 ? now : before);
