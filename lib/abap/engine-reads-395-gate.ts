import { engineVersionAtLeast } from '../score-rule';

/**
 * What engine 3.9.5 reads beyond 3.9.4: a step whose own name explains nothing is named by what its routine does
 * (`step-content.ts`), and the register asks one question once and reads three more kinds of limit
 * (`deciding-conditions.ts`, `business-rule-set.ts`).
 *
 * A run of an engine before it keeps every reading it was signed with.
 */
export const ENGINE_READS_395_FROM = '3.9.5';
export function engineReads395Apply(engineVersion: string | null | undefined): boolean {
  return engineVersionAtLeast(engineVersion, ENGINE_READS_395_FROM);
}
