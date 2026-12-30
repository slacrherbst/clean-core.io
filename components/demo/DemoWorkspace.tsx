'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight, PencilLine } from 'lucide-react';
import { SourceDialog, UiButton } from '@/components/ui393';
import StageHeader from '@/components/StageHeader';
import StageFrame from '@/components/StageFrame';
import DemoTesting from '@/components/demo/DemoTesting';
import { CcTag } from '@/components/cc/Tag';
import type { PhaseKey } from '@/lib/workflow-steps';
import type { DemoProject } from '@/lib/demo-project';
import DemoDelivery from '@/components/delivery/DemoDelivery';
import TransformationObjectPage from '@/components/transformation/TransformationObjectPage';
import { trackOfRoute } from '@/lib/transformation-view';
import DemoDocumentation from './DemoDocumentation';
import type { DocumentationReading } from '@/lib/documentation-reading';
import type { AroundTheMapText } from '@/lib/around-the-map';
import DemoDesign from './DemoDesign';
import DemoRequirements from './DemoRequirements';
import { reachedFindings } from '@/lib/abap/reached-findings';
import { useBrowserReady } from '@/hooks/useBrowserReady';
import { proposeEffort, proposeMaintenanceBaseline } from '@/lib/cost-assumptions';
import { initialCostAssumptions } from '@/lib/cost-options';
import { effectiveAssumptions } from '@/lib/economics-view';
import { APP_VERSION } from '@/lib/version';
import type { DemoDesignData } from '@/lib/demo-design';
import {
  DEMO_SOURCE_FILE,
  DEMO_TAG,
} from '@/lib/demo-marks';

/**
 * The demo project's seven stages — roadmap step 0.10, `DESIGN.md` §6.1.2.
 *
 * Everything on screen arrives as a prop from `lib/demo-project.ts`, which built
 * it on the server from a real engine run over the example file. This component
 * adds no figure of its own; what it owns is the part a reader can operate, and that
 * lives on the page and nowhere else: the demo writes nothing to the browser (ADR-154).
 *
 * Nothing here talks to Firestore, to `/api/runs/create`, or to any route that
 * signs, charges or stores. That is not a habit, it is the mechanism: the demo
 * cannot consume a run because there is no code path from this file to one, and
 * `tests/demo-project.spec.ts` fails if one appears.
 *
 * Block D (D.22b): the stages wear what a real project's stages wear — the
 * stage header of §2.3, cards, tables, fields and buttons from `components/cc`,
 * tokens instead of the palette, severity through `CcSeverity`. The demo marks
 * are a tag and a message strip, not badges of their own.
 */

export default function DemoWorkspace({
  demo,
  stage,
  design = null,
  source = null,
  documentation = null,
  around = null,
  sub = null,
}: {
  demo: DemoProject;
  stage: PhaseKey;
  /** The Design stage's contract and findings (`lib/demo-design.ts`); built for that stage only. */
  design?: DemoDesignData | null;
  /** The example's source, for the program lines the Documentation stage quotes; read for that stage only. */
  source?: string | null;
  /** The Documentation stage's rules, questions and gaps (`lib/documentation-reading.ts`); built for that stage only. */
  documentation?: DocumentationReading | null;
  /** The phases, the roles and the open questions of the Documentation stage: Analyze's own text around the map. */
  around?: AroundTheMapText | null;
  /** A page under the stage — the Design tool's requirements workspace (ADR-078). */
  sub?: 'requirements' | null;
}) {
  const ready = useBrowserReady();
  // The typical figures the demo's Economics and Decide show too, so every page names the same amounts.
  const typical = useMemo(() => {
    const { loc, scoreBefore } = demo.economics;
    return effectiveAssumptions(initialCostAssumptions(), { effort: proposeEffort(loc), baseline: proposeMaintenanceBaseline(loc, scoreBefore) });
  }, [demo]);
  const current = demo.rail.find((r) => r.key === stage) ?? demo.rail[0];

  return (
    // The width of a real stage: the shell's own column, no narrower one of
    // the demo's (the stages are compared side by side with a project's).
    <StageFrame stage={stage} className="cc pb-24" data-demo-ready={ready ? 'true' : 'false'}>
      {/* `stage` for the header's identity, `title` because the demo's title
          must carry "Demo ·" — a reader may never mistake it for a project of
          their own (§6.1.2, `tests/demo-project.spec.ts`). The seven tools
          under it are the bar every real stage carries (ADR-060), in place of
          the old stepper — one way across, not two. No cast: `DemoRailStep`
          has to stay assignable to the product's own `RailStep`, so a future
          field that drifts apart is a type error here. */}
      <StageHeader
        stage={stage}
        tools={{ steps: demo.rail, base: '/demo' }}
        projectName={demo.title}
        opening={sub !== 'requirements'}
        title={sub === 'requirements' ? 'Requirements specification' : undefined}
        eyebrow={
          <>
            <CcTag>{DEMO_TAG}</CcTag>
            <CcTag>{current.badge}</CcTag>
            {sub === 'requirements' ? (
              <Link href="/demo/design" data-spec-back-design="" className="text-[13px] font-semibold text-cc-information underline-offset-2 hover:underline">
                ‹ Design
              </Link>
            ) : null}
          </>
        }
      >
        {sub === 'requirements'
          ? 'The functional and non-functional requirements of the new solution, as one document an external implementer can build from — the engine’s draft of the example, read-only.'
          : current.detail}
      </StageHeader>

      <div data-testid={`demo-stage-${stage}`} className="space-y-6">
        {stage === 'design' && sub === 'requirements' && <DemoRequirements demo={demo} data={design} />}
        {stage === 'design' && sub !== 'requirements' && <DemoDesign demo={demo} data={design} economics={typical} />}
        {stage === 'transformation' && <Transformation demo={demo} />}
        {stage === 'documentation' && <DemoDocumentation demo={demo} source={source} reading={documentation} around={around} />}
        {stage === 'testing' && <DemoTesting demo={demo} />}
        {stage === 'delivery' && <DemoDelivery demo={demo} />}
      </div>
    </StageFrame>
  );
}

/**
 * The Transformation tool of the demo — the same Object Page as a real
 * project (proposal A, owner decision 01.10.2026), from the same engine run.
 * `files={null}`: a demo makes no model call, so the package and every
 * "generated change" say where the demo stops instead of showing a file.
 * The route of each finding is its own (`findingTarget`), not the first
 * option of its kind — that column used to read "Developer Extensibility /
 * RAP" on every row of a side-by-side demo.
 */
function Transformation({ demo }: { demo: DemoProject }) {
  const track = trackOfRoute(demo.design.recommendedRoute);
  return (
    <div data-testid="demo-plan">
      <TransformationObjectPage
        eyebrow={`What would become of ${DEMO_SOURCE_FILE.replace(/\.abap$/i, '')}?`}
        findings={reachedFindings(demo.analyze.findings, APP_VERSION)}
        coverage={demo.analyze.coverage}
        track={track}
        codeKind={track === 'side-by-side' ? 'Node.js (TypeScript)' : 'ABAP Cloud (RAP)'}
        files={null}
        program={DEMO_SOURCE_FILE.replace(/\.abap$/i, '')}
        legacySource={demo.analyze.source}
        engineVersion={APP_VERSION}
        hrefOf={(action) => (action === 'business' ? '/demo/analyze?view=business' : `/demo/${action}`)}
        action={
          <UiButton account variant="primary" icon={<PencilLine size={20} aria-hidden={true} />}>
            Write the draft
          </UiButton>
        }
        actionNote="A language model writes it in a project of your own. Free, and your code stays in your project."
        closing={{
          title: 'Next: describe it in words',
          text: 'Documentation explains the old program in a text your team can keep. It does not need the draft.',
          actions: (
            <>
              <UiButton href="/demo/design" variant="secondary">
                Back to Design
              </UiButton>
              <UiButton href="/demo/documentation" variant="primary" iconEnd={<ArrowRight size={20} aria-hidden={true} />}>
                Go to Documentation
              </UiButton>
            </>
          ),
        }}
      />
      <SourceDialog source={demo.analyze.source} fileName={DEMO_SOURCE_FILE} />
    </div>
  );
}
