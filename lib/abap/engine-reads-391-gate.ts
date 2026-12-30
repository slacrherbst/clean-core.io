import { engineVersionAtLeast } from '../score-rule';

/**
 * The engine version gate of release 3.9.1. One gate for every reading that release changes; a change ships behind it
 * only when it was measured before and after on the learning programs. A run of an older engine keeps what it signed:
 * every reader passes the run's engine version.
 *
 * Pure: no imports beyond the version comparison.
 */
export const ENGINE_READS_391_FROM = '3.9.1';

/** True when a run of this engine version carries the 3.9.1 readings. A missing or unreadable version does not. */
export function engineReads391Apply(engineVersion: string | null | undefined): boolean {
  return engineVersionAtLeast(engineVersion, ENGINE_READS_391_FROM);
}
