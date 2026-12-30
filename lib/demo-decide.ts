/**
 * What the demo's Decide page stands on (3.9.3): the reading a project gets, on the example the engine read. The same
 * functions as behind a project's page (`hooks/useFitByPlatform.ts`, `hooks/useProgramDecision.ts`), run on the server
 * over the example file. Nothing here is a run, a signature or a decision.
 *
 * Server-only: reads the file and reaches the catalog.
 */
import { missingFilesOf, openCallsOf } from '@/lib/abap/missing-files';
import { classifyObjectEntries } from '@/lib/abap/classify-batch';
import { gradeKey, type ObjectUse } from '@/lib/abap/abcd-classification';
import type { EvidenceFinding } from '@/lib/abap/evidence-model';
import { publicCloudFitLookupObjects, resolvePublicCloudFit } from '@/lib/abap/public-cloud-fit-resolver';
import type { DecideFacts } from '@/lib/decide-view';
import { criteriaOfRun } from '@/lib/decision-criteria';
import { decisionOptionsView } from '@/lib/decision-option-signals';
import { DEMO_OBJECT_NAME } from '@/lib/demo-marks';
import type { DemoWorkspaceData } from '@/lib/demo-workspace';
import { recommendationOfRoute } from '@/lib/project-commands';
import { sapCallsOf, standardFit } from '@/lib/standard-fit';
import { standardTouch } from '@/lib/standard-touch';
import { APP_VERSION } from '@/lib/version';

export function demoDecideFacts({ demo, source, itFindings }: Pick<DemoWorkspaceData, 'demo' | 'source' | 'itFindings'>): Omit<DecideFacts, 'cost' | 'chosen'> {
  const rows = itFindings.rows.map((r) => ({ objectName: r.objectName ?? '', kind: r.kind as EvidenceFinding['kind'] }));
  const calls = sapCallsOf(itFindings);
  const { grades, noPath } = classifyObjectEntries(publicCloudFitLookupObjects(rows, calls), demo.catalogSnapshot, { partner: true, engineVersion: APP_VERSION });
  const deps = {
    gradeObjectUse: (name: string, use: ObjectUse | null) => grades[gradeKey(name, use)] ?? { grade: 'Unknown' as const, provenance: 'heuristic' as const },
    hasNoPath: (name: string) => noPath[name] ?? false,
  };
  const base = { findings: rows, calls, usageReport: null, catalogBasis: null };
  const fit = standardFit({
    mode: 'demo',
    hasRun: false,
    analyzeState: 'done',
    signedSourceSha256: null,
    findings: { state: 'ready', value: itFindings },
    fit: {
      state: 'ready',
      value: {
        target: demo.deployment,
        private: resolvePublicCloudFit({ ...base, targetPlatform: 'private' }, deps),
        public: resolvePublicCloudFit({ ...base, targetPlatform: 'public' }, deps),
      },
    },
  });
  const route = demo.design.recommendedRoute ? recommendationOfRoute({ recommendedRoute: demo.design.recommendedRoute }) : null;
  const criteria = criteriaOfRun(APP_VERSION, itFindings);
  const options = decisionOptionsView({
    subject: DEMO_OBJECT_NAME,
    mode: 'demo',
    // The evidence was read; that it carries no signed run is said by the page's strip and its "What is kept".
    hasRun: true,
    fit,
    decision: null,
    status: null,
    confirmation: null,
    signOff: null,
    engineRoute: route,
    usage: null,
    economics: null,
    ...(criteria !== undefined ? { criteria } : {}),
  });
  return {
    cards: options.cards,
    indicated: options.proposed,
    findings: itFindings,
    touch: standardTouch(itFindings),
    route,
    missing: missingFilesOf(source, APP_VERSION),
    dynamic: openCallsOf(source, APP_VERSION),
  };
}
