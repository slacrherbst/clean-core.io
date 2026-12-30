'use client';

import React, { useMemo } from 'react';
import { ArrowRight, FileText, FolderOpen } from 'lucide-react';
import { ActionNote, Definitions, SourceDialog, UiButton } from '@/components/ui393';
import { PHASES } from '@/lib/workflow-steps';
import { routeLabel } from '@/lib/sap-naming';
import { APP_VERSION } from '@/lib/version';
import { catalogForReader } from '@/lib/messages/demo';
import { scoreWithBand } from '@/lib/clean-core-score';
import { DEMO_PROJECT_TITLE } from '@/lib/demo-marks';
import { proofRows, type DeliveryFacts } from '@/lib/delivery-view';
import { deliveryFolders, firstPage, plainDash, type DeliveryFolder, type DeliveryStep, type FolderKey, type StepKey } from '@/lib/delivery-screen';
import { buildTestingScreen } from '@/lib/testing-screen';
import { REDESIGN_LABEL } from '@/lib/redesign';
import type { DemoProject } from '@/lib/demo-project';
import type { HandoverProject } from '@/lib/handover';
import DeliveryView, { deliveryFacts, type FileExtra } from './DeliveryView';

/**
 * The demo's Delivery tool: the product's own view (`DeliveryView`), fed by the engine run of `lib/demo-project.ts`.
 * The demo signs nothing, so there is no download, no signed file and no check of one here: the capability is absent
 * rather than disabled (`tests/demo-project.spec.ts`). What is real is on the page: the analysis, the description read
 * from the code, the cases, the open places, and what a package of this program would hold.
 */

export interface DemoDeliveryState {
  targetConfirmed: boolean;
}

/** The proof table's statements without a project: every row reads "not yet". */
const DEMO_FACTS: DeliveryFacts = {
  program: '',
  blockers: [],
  exportedAt: null,
  stillNeeded: [],
  chain: [],
  phases: [],
  parts: { code: false, tests: false, documentation: false, bpmn: false, spec: false, slides: false },
};

export default function DemoDelivery({ demo, state }: { demo: DemoProject; state: DemoDeliveryState }) {
  const route = routeLabel(demo.design.recommendedRoute);
  const screen = useMemo(() => buildTestingScreen(demo.analyze.source, APP_VERSION, demo.analyze.coverage), [demo]);
  const steps: DeliveryStep[] = [
    { key: 'analyze', done: true, detail: `${demo.analyze.distinctFindings} findings in the code. Clean Core Score ${scoreWithBand(demo.analyze.cleanCoreScore)}.` },
    { key: 'documentation', done: true, detail: `${screen.rules} rules and the steps of the program, each with its lines.` },
    { key: 'tco', done: false, detail: 'The figures start empty. You enter your own.' },
    { key: 'transformation', done: false, detail: 'A language model writes it in a real project. The demo has none.' },
    { key: 'decision', done: false, detail: 'Nobody has chosen.' },
    { key: 'design', done: state.targetConfirmed, detail: state.targetConfirmed ? `${route}. Confirmed here, in this browser only.` : `The evidence points to ${route}. Pending sign-off.` },
    { key: 'testing', done: false, detail: 'None of the cases has been tried.' },
    { key: 'audit-pack', done: false, detail: 'Sealed only for a signed analysis, and a demo has none.' },
  ];
  const place = (step: StepKey) =>
    step === 'audit-pack'
      ? { label: 'On this page', href: '#audit-pack' }
      : step === 'decision'
        ? { label: REDESIGN_LABEL, href: '/demo/redesign' }
        : { label: PHASES.find((p) => p.key === step)?.label ?? step, href: `/demo/${step}` };
  const page = firstPage({ steps, needed: [], travels: [], cases: screen.cases.length, unread: demo.analyze.coverage.unassessed.map((u) => u.line), place });

  // Every file a real package of this program holds, by its name; the pill says what of it exists here.
  const HERE: Partial<Record<FolderKey, DeliveryFolder['pill']>> = { description: { text: 'Read from the code', tone: 'info' }, rules: { text: 'Decision open', tone: 'warning' } };
  const folders = deliveryFolders({
    zip: true,
    code: 'abap',
    codeStale: false,
    documentation: true,
    businessDocumentation: false,
    documentationStale: false,
    bpmn: true,
    spec: true,
    analysis: true,
    design: true,
    rules: screen.rules,
    costs: true,
    decided: false,
    tests: true,
    engineCases: true,
    testsWord: 'Not yet',
    slides: false,
    packWord: 'Not available',
    signed: true,
  }).map((f) => ({ ...f, pill: HERE[f.key] ?? { text: 'Not in the demo', tone: 'neutral' as const } }));
  const files: Record<string, FileExtra> = {
    documentation: { text: 'read from the code; look at it in Documentation' },
    bpmn: { text: 'BPMN 2.0, for SAP Signavio and other process tools; look at it in Analyze' },
    spec: { text: 'a draft from the code; look at it in Design' },
    slides: { text: 'built from a signed analysis; you look at them on this page' },
  };

  return (
    <div data-demo-delivery="">
      <DeliveryView
        demo
        eyebrow={`${DEMO_PROJECT_TITLE}: what you can hand over`}
        opening={{
          title: 'What a package of this program would hold.',
          lead: 'This is the real page with a real analysis of the example program. A demo hands nothing over: there is no package and no signed file.',
          verdict: 'demo',
        }}
        actions={
          <>
            <UiButton variant="primary" jump="in-the-package" icon={<FolderOpen size={20} aria-hidden={true} />}>
              See what is inside
            </UiButton>
            <UiButton variant="secondary" jump="before-go-live" icon={<FileText size={20} aria-hidden={true} />}>
              See the first page
            </UiButton>
          </>
        }
        next={{ kind: 'demo', note: 'With your own program this page offers the package and the signed file.' }}
        facts={deliveryFacts({ lines: demo.totalLines, analyzed: true, code: null, decision: null, signed: false, demo: true })}
        program={DEMO_PROJECT_TITLE}
        page={page}
        folders={folders}
        files={files}
        more={{
          signed: (
            <Definitions
              lined
              items={[
                { title: 'Fingerprint', text: 'None. A demo is not signed.' },
                { title: 'Design target', text: state.targetConfirmed ? `${route}. Confirmed here, in this browser only.` : `${route}. Pending sign-off.` },
                { title: 'Engine', text: `${APP_VERSION}, catalog ${catalogForReader(demo.catalogVersion)}` },
                { title: 'Model', text: 'No language model took part in this analysis.' },
              ]}
            />
          ),
        }}
        foot={
          <ActionNote>
            <span data-testid="demo-no-pack">
              There is no download here. A signed file belongs to a signed analysis and to the account that made it. A demo has neither, and a file out of a demo would only look like evidence.
            </span>
          </ActionNote>
        }
        proof={proofRows({} as HandoverProject, DEMO_FACTS)}
        importLead="For a developer, and only into a development system. The demo has no code to import; these are the steps of a real project."
        importSteps={[
          'Check the package first. A changed file is no longer what was checked.',
          'Read the first page and the check report.',
          'Create an empty package in the development system and import the ZIP with abapGit, the usual tool for this.',
          'Activate the code and correct what SAP reports.',
          'Try the cases and record the results in Testing.',
        ]}
        happened={
          <Definitions
            items={PHASES.map((p) => ({ title: p.label, text: p.key === 'delivery' ? 'Nothing was handed over.' : plainDash(steps.find((s) => s.key === p.key)?.detail ?? '') }))}
          />
        }
        closing={{
          title: 'What is missing now is a decision',
          text: 'Keep, rebuild, use SAP standard or retire: look at how the evidence speaks for each way.',
          actions: (
            <UiButton variant="primary" href="/demo/redesign" iconEnd={<ArrowRight size={20} aria-hidden={true} />}>
              Go to {REDESIGN_LABEL}
            </UiButton>
          ),
        }}
      />
      <SourceDialog source={demo.analyze.source} fileName={demo.sourceFile} />
    </div>
  );
}
