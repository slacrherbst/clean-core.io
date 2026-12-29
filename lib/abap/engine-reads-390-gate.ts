import { engineVersionAtLeast } from '../score-rule';

/**
 * The engine version gate of release 3.9.0, testing part (improvement plan of 29.12.2026, items 4.1 and 4.2; owner
 * decision the same day). One gate for what the engine cases of a source are:
 *
 *   1. **No case for a check the rebuild leaves out** (`deriveEngineCasesFor`, `lib/engine-case-provenance.ts`). The
 *      cases were derived from every check in the source, the package carries only those of the routines it keeps. A
 *      check in a routine nothing reaches, or in demo data, is now listed with its reason instead
 *      (`EngineCaseDerivation.notApplicable`), read by the plan's own reading (`lib/transformation/routine-scope.ts`).
 *   2. **The package says which checks it knows** (`CONTRACT.guards`, `lib/transformation/scaffold-node.ts`). A case
 *      that asks a check in neither list ends the run before anything is stored.
 *   3. **A case for every rule a condition reads, at its boundary, and one for every external call that can fail
 *      without the original noticing** (`lib/testing-rule-cases.ts`). A rule without a case has its reason
 *      (`EngineCaseDerivation.rulesWithoutCase`).
 *
 * A run of an older engine keeps the cases it had, byte for byte: every caller passes the run's engine version, and
 * `engineCaseProvenance` recomputes stored cases with it. Spec: `tests/engine-390-testing.spec.ts`.
 *
 * Pure: no imports beyond the version comparison.
 */
export const ENGINE_READS_390_FROM = '3.9.0';

/** True when a run of this engine version carries the 3.9.0 engine cases. A missing or unreadable version does not. */
export function engineReads390Apply(engineVersion: string | null | undefined): boolean {
  return engineVersionAtLeast(engineVersion, ENGINE_READS_390_FROM);
}
