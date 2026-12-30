'use client';

import React, { useCallback, useState } from 'react';
import StageFrame from '@/components/StageFrame';
import StageHeader from '@/components/StageHeader';
import DemoStrip from '@/components/demo/DemoStrip';
import EconomicsView from '@/components/economics/EconomicsView';
import { SourceDialog } from '@/components/ui393';
import { useBrowserReady } from '@/hooks/useBrowserReady';
import { initialCostAssumptions } from '@/lib/cost-options';
import { proposeEffort, proposeMaintenanceBaseline, type CostAssumptions } from '@/lib/cost-assumptions';
import { economicsPlanOf } from '@/lib/economics-plan';
import { economicsWhereNext } from '@/lib/next-step-rule';
import { routeLabel } from '@/lib/sap-naming';
import { DEMO_ROUTE } from '@/lib/demo-marks';
import type { RailStep } from '@/lib/workflow-steps';

/**
 * Economics in the demo (3.9.3): the product's own view on the example the engine read. The figures can be moved like
 * in a project; they live in this page only and are gone with it. Nothing is stored, signed or sent to a model.
 */
export default function DemoEconomics({ title, programName, rail, source, loc, score, route, missingFiles }: { title: string; programName: string; rail: RailStep[]; source: string; loc: number; score: number | null; route: string | null; missingFiles: { count: number; lines: number[] } }) {
  const [assumptions, setAssumptions] = useState<CostAssumptions>(initialCostAssumptions);
  const ready = useBrowserReady();
  const [modelLoc, setModelLoc] = useState<number | null>(null);
  const proposalsFor = useCallback((lines: number | null) => ({ effort: proposeEffort(lines), baseline: proposeMaintenanceBaseline(lines, score) }), [score]);
  return (
    <StageFrame stage="tco" className="cc pb-12" data-demo-economics="" data-demo-ready={ready ? 'true' : 'false'} data-testid="demo-stage-tco">
      <DemoStrip />
      <StageHeader opening stage="tco" tools={{ steps: rail, base: DEMO_ROUTE }} projectName={title} />
      <EconomicsView
        programName={programName}
        assumptions={assumptions}
        proposalsFor={proposalsFor}
        loc={modelLoc ?? loc}
        sourceLoc={loc}
        missingFiles={missingFiles}
        score={score}
        scoreStale={false}
        route={route ? routeLabel(route) : null}
        editable
        onChange={(next) => {
          setAssumptions(next.assumptions);
          setModelLoc(next.modelLoc);
        }}
        onReset={() => {
          setAssumptions(initialCostAssumptions());
          setModelLoc(null);
        }}
        saved="Nothing in the demo. In a project of your own the figures are stored as you change them, never as part of the signed analysis."
        plan={economicsPlanOf(null)}
        decideHref={`${DEMO_ROUTE}/redesign`}
        designHref={`${DEMO_ROUTE}/design`}
        chosen={null}
        whereNext={economicsWhereNext(null)}
      />
      <SourceDialog source={source} />
    </StageFrame>
  );
}
