import { engineVersionAtLeast } from '../score-rule';

/**
 * What engine 6b (3.9.4) reads beyond engine 6: the business-object statements of RAP and the background unit of bgRFC
 * as the effects they are, limits inside a SQL `CASE` and `HAVING`, and — on the Decide page and everywhere the four
 * options are shown — reasons for and against each option in place of one option the evidence points to.
 *
 * A run of an engine before it keeps every reading it was signed with.
 */
export const ENGINE_READS_394_FROM = '3.9.4';
export function engineReads394Apply(engineVersion: string | null | undefined): boolean {
  return engineVersionAtLeast(engineVersion, ENGINE_READS_394_FROM);
}
