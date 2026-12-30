import { engineVersionAtLeast } from '../score-rule';

/** The engine version gate of release 3.9.3: what a branch does is named where a run of 3.9.2 said that it does nothing. */
export const ENGINE_READS_393_FROM = '3.9.3';

/** True when a run of this engine version carries the 3.9.3 readings. A missing or unreadable version does not. */
export function engineReads393Apply(engineVersion: string | null | undefined): boolean {
  return engineVersionAtLeast(engineVersion, ENGINE_READS_393_FROM);
}
