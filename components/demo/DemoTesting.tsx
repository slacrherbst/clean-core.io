'use client';

import React, { useMemo } from 'react';
import { ArrowRight, FileUp, ListChecks } from 'lucide-react';
import { ActionNote, Actions, Fold, InlineLink, SourceDialog, StepList, UiButton } from '@/components/ui393';
import CounterChecks from '@/components/testing/CounterChecks';
import HandChecks, { type HandCheckGap } from '@/components/testing/HandChecks';
import TestingView from '@/components/testing/TestingView';
import { buildTestingScreen } from '@/lib/testing-screen';
import { normaliseSeverity } from '@/lib/severity';
import { APP_VERSION } from '@/lib/version';
import type { DemoProject } from '@/lib/demo-project';

/**
 * The demo's Testing tool: the product's own view (`TestingView`) over the engine's reading of the shipped example
 * (`lib/demo-project.ts`). The cases, the rules and the open places are real. The demo has no model, no runner and no
 * account, so there is no new code, no small check and no result, and the page says so instead of showing a figure.
 */
export default function DemoTesting({ demo }: { demo: DemoProject }) {
  const { coverage, source, findings } = demo.analyze;
  const screen = useMemo(() => buildTestingScreen(source, APP_VERSION, coverage), [source, coverage]);
  const gaps: HandCheckGap[] = coverage.gaps.map((g) => ({
    label: g.label,
    count: g.count,
    firstLine: g.firstLine,
    why: coverage.unassessed.find((u) => u.gap === g.gap)?.why,
  }));
  const ticks = findings.flatMap((f) => {
    const severity = normaliseSeverity(f.severity);
    return severity ? [{ id: f.id, line: f.lineStart, severity, title: f.title }] : [];
  });

  return (
    <div data-demo-testing="">
      <TestingView
        eyebrow="Demo · Z_MM_PO_APPROVAL: does the new version do what it should?"
        screen={screen}
        program="Z_MM_PO_APPROVAL"
        code="none"
        here={{
          tells: 'The text of the new code has no mistake these checks can see.',
          not: 'Whether SAP accepts it, or whether it does the right thing.',
          today: (
            <>
              <b>Nothing to check.</b> The demo has no new code.
            </>
          ),
        }}
        draftToday={
          <>
            <b>Not in the demo.</b> It is written in a project of your own.
          </>
        }
        folds={
          <>
            <Fold id="testing-developers" title="Get the test code and run it in SAP" note="not in the demo" data-testing-console="">
              <p>
                <b data-testing-answer="demo">The demo tests nothing: it calls no language model and runs no code.</b>
              </p>
              <p>In your own project a language model writes a test class with small checks for the new code. SAP has not activated or run them.</p>
              <StepList items={['Copy the class into your development tools, next to the class it tests.', 'Run the unit tests there, or in your build pipeline.', 'Save the result as a file (JUnit XML) and bring it back here.']} />
              <Actions>
                <UiButton account icon={<ListChecks size={20} aria-hidden={true} />}>
                  Write the scenarios
                </UiButton>
              </Actions>
            </Fold>
            <Fold id="testing-ran" title="Bring back a result file" note="nothing recorded" data-testing-ran="">
              <p>The results of the small checks are shown next to your own, and never mixed with them. The file name and its fingerprint are kept. The result reads “from your file”, never “proven”.</p>
              <Actions>
                <UiButton account icon={<FileUp size={20} aria-hidden={true} />}>
                  Choose a result file
                </UiButton>
              </Actions>
            </Fold>
            <Fold title="Check by hand, place by place" note={`${screen.places} ${screen.places === 1 ? 'place' : 'places'}`} data-testing-byhand="">
              <p>Every place in the code nobody could judge, with the line it starts on. A test cannot stand in for a person here.</p>
              <div id="testing-hand" data-testid="demo-manual-areas" className="scroll-mt-32">
                <HandChecks
                  noSource={false}
                  gaps={gaps}
                  strip={{
                    lines: demo.totalLines,
                    bands: demo.testing.routines,
                    ticks,
                    marks: gaps.map((g) => ({ line: g.firstLine, label: `${g.count} × ${g.label.toLowerCase()}` })),
                  }}
                />
              </div>
            </Fold>
          </>
        }
        coverage={
          <>
            <p>
              <b>In the words of the code.</b> This list also holds the conditions nobody can prepare a record for.
            </p>
            <CounterChecks source={source} engineVersion={APP_VERSION} />
          </>
        }
        goOn={{
          children: (
            <>
              <p>That is possible. The first page of the package then says that nothing is tested.</p>
              <Actions>
                <UiButton href="/demo/delivery">Continue without a result</UiButton>
              </Actions>
              <ActionNote>
                Your own program is tested in a project. <InlineLink href="/dashboard">Upload your own program</InlineLink>
              </ActionNote>
            </>
          ),
        }}
        closing={{
          actions: (
            <UiButton href="/demo/delivery" variant="primary" iconEnd={<ArrowRight size={20} aria-hidden={true} />}>
              Continue to Delivery
            </UiButton>
          ),
        }}
      />
      <SourceDialog source={source} fileName="Z_MM_PO_APPROVAL" />
    </div>
  );
}
