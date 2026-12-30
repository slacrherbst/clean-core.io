'use client';

import { useMemo, useState } from 'react';
import DesignView from '@/components/design/DesignView';
import type { DesignScreen } from '@/components/design/design-screen';
import RoutingRationale from '@/components/design/RoutingRationale';
import SectionBoundary from '@/components/SectionBoundary';
import { Honest, SourceDialog, UiButton } from '@/components/ui393';
import { FileText, PencilLine } from 'lucide-react';
import type { SupportFinding } from '@/lib/abap/class-model';
import { buildClassModel } from '@/lib/abap/class-model-resolver';
import { detectFindings } from '@/lib/abap/findings-detector';
import type { DemoDesignData } from '@/lib/demo-design';
import type { DemoProject } from '@/lib/demo-project';
import { ARCHITECTURE_OF_ROUTE } from '@/lib/design-recommendation';
import { DEMO_SUBJECT } from '@/lib/demo-marks';
import { managementMoney } from '@/lib/design-money';
import type { CostAssumptions } from '@/lib/cost-assumptions';
import { NO_DESIGN_DECISION } from '@/lib/design-views';
import { stageViewOf, useLocationSearch } from '@/lib/location-search';
import type { StateChoiceInput, StateEntry } from '@/lib/process-states';
import { demoRedesignHref } from '@/lib/redesign';
import { TARGET_EDITION_NAMES } from '@/lib/sap-naming';

/**
 * Design in the demo: the same view a project opens (`components/design/DesignView.tsx`), filled from the server
 * (`lib/demo-design.ts`). Two things differ, and both are said on the page:
 *
 *   - an answer to a rule stays in this browser tab. It is kept in memory only, belongs to nobody and is gone on reload;
 *   - the design document is a model's work. The demo calls none and shows none.
 */
const DOCUMENT_PARTS = ['Architecture overview', 'Project blueprint', 'API endpoints', 'SAP standard API mapping', 'Cloud services', 'Data sync pattern', 'Security hardening', 'Roadmap', 'Non-functional requirements'];

/** An answer as the views read it. No account and no time: nobody recorded it. */
const entryOf = (c: StateChoiceInput): StateEntry => ({ subject: c.subject, kind: c.kind, state: c.state, note: c.note ?? null, account: { uid: '', name: '' }, confirmedAt: '', revision: 0, valueSource: c.valueSource ?? null, appliesTo: c.appliesTo ?? [] }) as StateEntry;

export default function DemoDesign({ demo, data, economics }: { demo: DemoProject; data: DemoDesignData | null; economics: CostAssumptions | null }) {
  const view = stageViewOf(useLocationSearch());
  const [entries, setEntries] = useState<Record<string, StateEntry>>({});
  const edition = TARGET_EDITION_NAMES[demo.deployment === 'private' ? 'private' : 'public'];
  const code = data?.contract ? ARCHITECTURE_OF_ROUTE[data.contract.route.chosen] : null;

  const findings = useMemo<SupportFinding[]>(() => {
    if (!data?.source) return [];
    const sources = [{ file: demo.sourceFile, content: data.source }];
    try {
      return detectFindings(buildClassModel(sources), sources);
    } catch {
      return [];
    }
  }, [data?.source, demo.sourceFile]);

  const screen: DesignScreen = {
    name: DEMO_SUBJECT,
    reading: data?.reading ?? null,
    readingState: data ? 'ready' : { reason: 'The example could not be read. Reload the page to try again.' },
    contract: data?.contract ?? null,
    target: `${edition}, assumed`,
    decision: NO_DESIGN_DECISION,
    outside: false,
    money: managementMoney(economics),
    rules: {
      state: data ? 'ready' : 'failed',
      explanation: data?.explanation ?? null,
      entries,
      rules: data?.rules ?? [],
      owner: true,
      busy: false,
      error: null,
      onRecord: (choices) => setEntries((before) => ({ ...before, ...Object.fromEntries(choices.map((c) => [c.subject, entryOf(c)])) })),
      say: (text) => ({ text, engine: text, worded: false }),
      registerHref: '/demo/analyze?view=it',
      note: 'In the demo your answers stay in this browser tab and are gone when you reload.',
    },
    hrefs: {
      decide: demoRedesignHref(),
      economics: '/demo/tco',
      build: '/demo/transformation',
      requirements: '/demo/design/requirements',
      view: (v, hash = '') => `/demo/design?view=${v}${hash}`,
    },
    requirements: { kind: 'not-started', state: 'read-only in the demo', wait: null },
    document: {
      note: 'not written in the demo',
      open: false,
      content: (
        <div data-testid="demo-design-document">
          <Honest
            icon={<FileText aria-hidden={true} />}
            title="The demo stops where the model begins"
            text={`In a project of your own a language model writes this document from the facts on this page and your answers: ${DOCUMENT_PARTS.join(', ')}. It is a draft to be reviewed.`}
            next="The demo calls no model and shows no made-up document."
            actions={
              <UiButton variant="secondary" account icon={<PencilLine aria-hidden={true} />}>
                Write the design document
              </UiButton>
            }
          />
        </div>
      ),
    },
    folds: [
      {
        key: 'rationale',
        title: 'Why this route, in detail',
        note: 'from the analysis',
        content: (
          <SectionBoundary name="Routing Rationale">
            <RoutingRationale extensibilityRoute={demo.design.recommendedRoute} cleanCoreScore={demo.design.cleanCoreScore} s4Deployment={demo.deployment} findings={findings} targetArchitecture={code} />
          </SectionBoundary>
        ),
      },
    ],
  };
  return (
    <div data-testid="demo-design">
      <DesignView view={view} screen={screen} />
      <SourceDialog source={data?.source} fileName={demo.sourceFile} />
    </div>
  );
}
