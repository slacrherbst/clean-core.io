import { APP_VERSION } from '../version';
import { isCustomerLockModule } from './abcd-classification';
import { readConstructs } from './construct-findings';
import { assessCoverage, type CoverageReport } from './coverage';
import { tokenize } from './declaration-parser';
import { resolveDynamicCalls } from './dynamic-call-resolution';
import { engineReads390Apply } from './engine-reads-390-gate';
import { engineReads391Apply } from './engine-reads-391-gate';
import { engineReads392Apply } from './engine-reads-392-gate';

/**
 * The gaps of a run as a page can read them, without SAP's catalog.
 *
 * From engine 3.9.0 the statement inventory answers what earlier engines listed as a gap: a list, a macro at its use, a
 * file statement. The evidence engine hands it to `assessCoverage`; a page that called `assessCoverage(source)` alone
 * went on counting those as not determined beside the findings that answer them. A run of an earlier engine keeps the
 * reading it had.
 *
 * What only SAP's files answer stays in the list here: a local call of a listed module. The server says how many those
 * are (`coverage.answered` in `it-findings-build.ts`).
 *
 * `engineVersion`: the engine of the project's signed run (`engineVersionOfProject`); this release when absent.
 */
export function gapsOfRun(source: string, engineVersion: string | null = APP_VERSION): CoverageReport {
  if (!engineReads390Apply(engineVersion)) return assessCoverage(source);
  const constructs = readConstructs(source);
  const reads392 = engineReads392Apply(engineVersion);
  return assessCoverage(source, {
    datasetAssessed: true,
    macroUsesNamed: true,
    multiLineTemplates: true,
    scopedConstants: true,
    localCallSentence355: true,
    builtNames: true,
    resolvedCalls: resolveDynamicCalls(tokenize(source, { multiLineTemplates: true })),
    constructs: {
      openMacros: constructs.openMacros,
      openStatements: constructs.open,
      macroOrder: engineReads391Apply(engineVersion),
      // From 3.9.2 the lock request on an own lock object is a finding.
      answersModule: (name) => constructs.ownModules.has(name) || (reads392 && /^ENQUEUE_/i.test(name) && isCustomerLockModule(name)),
    },
  });
}
