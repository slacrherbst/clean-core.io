import { engineVersionAtLeast } from '../score-rule';

/**
 * The engine version gate of release 3.9.0, engine 5 (owner decision 29.12.2026: raise the engine measurably). One gate
 * for every reading that release changes. A change ships behind it only when it was measured before and after on the
 * learning programs and holds on programs its author never saw; the readings are listed in ADR-151.
 *
 * It also gates what the engine cases of a source are (spec `tests/engine-390-testing.spec.ts`):
 *
 *   1. **No case for a check the rebuild leaves out** (`deriveEngineCasesFor`, `lib/engine-case-provenance.ts`): a check
 *      in a routine nothing reaches, or in demo data, is listed with its reason (`EngineCaseDerivation.notApplicable`).
 *   2. **The package says which checks it knows** (`CONTRACT.guards`, `lib/transformation/scaffold-node.ts`): a case that
 *      asks a check in neither list ends the run before anything is stored.
 *   3. **A case for every rule a condition reads, at its boundary, and one for every external call that can fail without
 *      the original noticing** (`lib/testing-rule-cases.ts`), or its reason (`EngineCaseDerivation.rulesWithoutCase`).
 *
 * A run of an older engine keeps what it signed and the cases it had: every reader passes the run's engine version.
 *
 * Pure: no imports beyond the version comparison.
 */
export const ENGINE_READS_390_FROM = '3.9.0';

/** True when a run of this engine version carries the 3.9.0 readings. A missing or unreadable version does not. */
export function engineReads390Apply(engineVersion: string | null | undefined): boolean {
  return engineVersionAtLeast(engineVersion, ENGINE_READS_390_FROM);
}
