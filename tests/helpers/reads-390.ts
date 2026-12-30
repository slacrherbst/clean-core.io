import { engineReads390Apply } from '../../lib/abap/engine-reads-390-gate';
import { APP_VERSION } from '../../lib/version';

/** Does the engine of this checkout write the business language of 3.9.0 (ADR-151)? */
export const READS_390 = engineReads390Apply(APP_VERSION);

/** What a reader sees since engine 3.9.0, or what the engine before it wrote: both wordings stay asserted in full. */
export const since390 = <T>(now: T, before: T): T => (READS_390 ? now : before);
