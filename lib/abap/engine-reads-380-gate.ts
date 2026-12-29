import { engineVersionAtLeast } from '../score-rule';

/**
 * The engine version gate of release 3.8.0 (improvement plan of 29.12.2026, owner decision the same day). One gate for
 * four readings; each one removes a statement two real test programs showed to be false:
 *
 *   1. **A constant a condition reads is never "not used"** (`readCondition`, `lib/abap/business-rules.ts`). In
 *      `( netwr - ref ) / ref * 100 > gc_tol_pct` the reader took the `100` for the whole left side, saw two fixed
 *      values and dropped the comparison; `gc_dun_max >= 3` and a constant compared with a counter or a system field
 *      were dropped as well. The constant then stood in the register as "declared, not used" beside the very condition
 *      that names it. From this version such a comparison is a candidate of its own.
 *   2. **A schema is no table** (`withoutNativeSchemas`, `lib/abap/input-hygiene.ts`). `UPDATE SAPSR3.ZSD_LOG` between
 *      `EXEC SQL` and `ENDEXEC` was a write to an SAP standard table SAPSR3. The object is the table behind the dot.
 *   3. **Code no run reaches costs no points** (`scoreRuleFor`, `lib/score-rule.ts`; owner decision 29.12.2026, which
 *      replaces "charged all the same" of the SD review CR-A6). The finding stays, marked, and the breakdown says what
 *      it would cost. A dynamic `PERFORM` whose target the source closes no longer makes reachability uncertain. And no
 *      routine is called unreached where a caller outside the source is possible (`calledFromOutside`): a user exit, a
 *      routine of output control, a pool that runs nothing by itself, or a program with an include that was not read.
 *   4. **An RFC to another system chooses no route** (`routeDrivers`, `lib/abap/extensibility-router.ts`; owner decision
 *      29.12.2026). The integration is externalized the same way on either target, so it is no reason to split.
 *
 * A run of an older engine keeps what it signed: every reader passes the run's engine version. Repro spec:
 * `tests/engine-380-improvement-plan.spec.ts`.
 *
 * Pure: no imports beyond the version comparison.
 */
export const ENGINE_READS_380_FROM = '3.8.0';

/** True when a run of this engine version carries the 3.8.0 readings. A missing or unreadable version does not. */
export function engineReads380Apply(engineVersion: string | null | undefined): boolean {
  return engineVersionAtLeast(engineVersion, ENGINE_READS_380_FROM);
}
