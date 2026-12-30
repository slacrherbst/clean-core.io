'use client';

import React, { useMemo, useState } from 'react';
import StageFrame from '@/components/StageFrame';
import StageHeader from '@/components/StageHeader';
import DemoStrip from '@/components/demo/DemoStrip';
import DecideView from '@/components/decide/DecideView';
import { useBrowserReady } from '@/hooks/useBrowserReady';
import { initialCostAssumptions } from '@/lib/cost-options';
import { SourceDialog } from '@/components/ui393';
import { proposeEffort, proposeMaintenanceBaseline } from '@/lib/cost-assumptions';
import { decideCostLine } from '@/lib/decide';
import type { DecideFacts } from '@/lib/decide-view';
import type { DecisionOption } from '@/lib/decision-options';
import { DEMO_ROUTE } from '@/lib/demo-marks';
import type { RailStep } from '@/lib/workflow-steps';

/**
 * Decide in the demo (3.9.3): the product's own view on the example the engine read. The ways, the reasons and the
 * three answers work as in a project. Choosing needs an account, so the green button opens "Sign in to do this": the
 * demo has no signed run and no decision on record.
 */
export default function DemoDecide({ title, programName, rail, source, loc, score, edition, facts }: { title: string; programName: string; rail: RailStep[]; source: string; loc: number; score: number | null; edition: string; facts: Omit<DecideFacts, 'cost' | 'chosen'> }) {
  const [at, setAt] = useState<DecisionOption>(facts.indicated ?? 'rebuild');
  const ready = useBrowserReady();
  const cost = useMemo(
    () => decideCostLine({ stored: null, seed: initialCostAssumptions(), proposals: { effort: proposeEffort(loc), baseline: proposeMaintenanceBaseline(loc, score) } }),
    [loc, score],
  );
  return (
    <StageFrame stage="redesign" className="cc pb-12" data-redesign="ready" data-demo-redesign="" data-decide-state="demo" data-demo-ready={ready ? 'true' : 'false'}>
      <DemoStrip />
      <StageHeader opening tools={{ steps: rail, base: DEMO_ROUTE }} projectName={title} place="redesign" />
      <DecideView
        programName={programName}
        facts={{ ...facts, cost, chosen: null }}
        at={at}
        onLook={setAt}
        refusal={null}
        pick={{ onChoose: () => undefined }}
        picked={null}
        route={{ options: [], note: 'The analysis names this place, from what the program uses. In a project of your own you can choose another one.' }}
        questions={null}
        checkHref={`${DEMO_ROUTE}/analyze?view=it`}
        kept={{
          account: 'The signed-in account and the moment of the click',
          rests: 'The signed analysis of this version of the program, and the cost figures. The demo is never signed, so nothing is kept here.',
          reason: null,
          history: [],
        }}
        economicsHref={`${DEMO_ROUTE}/tco`}
        designHref={`${DEMO_ROUTE}/design`}
        edition={edition}
      />
      <SourceDialog source={source} />
    </StageFrame>
  );
}
