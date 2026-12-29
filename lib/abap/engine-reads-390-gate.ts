import { engineVersionAtLeast } from '../score-rule';

/**
 * The engine version gate of release 3.9.0, engine 5 (owner decision 29.12.2026: raise the engine measurably). One gate
 * for every reading that release changes. A change ships behind it only when it was measured before and after on the
 * learning programs and holds on programs its author never saw; the readings are listed in ADR-151.
 *
 * A run of an older engine keeps what it signed: every reader passes the run's engine version.
 *
 * Pure: no imports beyond the version comparison.
 */
export const ENGINE_READS_390_FROM = '3.9.0';

/** True when a run of this engine version carries the 3.9.0 readings. A missing or unreadable version does not. */
export function engineReads390Apply(engineVersion: string | null | undefined): boolean {
  return engineVersionAtLeast(engineVersion, ENGINE_READS_390_FROM);
}
