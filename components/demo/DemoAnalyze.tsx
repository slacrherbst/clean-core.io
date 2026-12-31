'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AnalyzeEndings from '@/components/analyze/AnalyzeEndings';
import EvidenceFindingsTable, { type LevelLookup } from '@/components/analyze/EvidenceFindingsTable';
import CleanCoreScoreDialog from '@/components/analyze/CleanCoreScoreDialog';
import { EditionRule, ScoreDeductions, ScoreScale } from '@/components/analyze/CleanCoreScoreSection';
import ConstructFindings from '@/components/analyze/ConstructFindings';
import CoverageVerdict from '@/components/analyze/CoverageVerdict';
import { FoldedPart } from '@/components/analyze/FoldedSection';
import ItTouches from '@/components/analyze/ItTouches';
import MissingDependencyPrompt from '@/components/analyze/MissingDependencyPrompt';
import NotDeterminedSide, { type OpenItem } from '@/components/analyze/NotDeterminedSide';
import RouteCard from '@/components/analyze/RouteCard';
import UnassessedConstructs from '@/components/analyze/UnassessedConstructs';
import BusinessView from '@/components/analyze/view/BusinessView';
import ItView from '@/components/analyze/view/ItView';
import ManagementView from '@/components/analyze/view/ManagementView';
import DemoMap from '@/components/demo/DemoMap';
import DemoWalkThrough from '@/components/demo/DemoWalkThrough';
import ReviewTasks, { reviewTasksTitle } from '@/components/ReviewTasks';
import StageFrame from '@/components/StageFrame';
import StageHeader from '@/components/StageHeader';
import { Actions, jumpTo, Pill, showLines, SourceDialog, UiButton } from '@/components/ui393';
import { DdicTypesCard } from '@/components/workspace/ItAnswers';
import OpenQuestions from '@/components/workspace/OpenQuestions';
import type { TourMove } from '@/components/workspace/ProcessTour';
import StandardTouchCard from '@/components/workspace/StandardTouchCard';
import { gradeKey } from '@/lib/abap/abcd-classification';
import { buildClassModel } from '@/lib/abap/class-model-resolver';
import { coverageCaveat } from '@/lib/abap/coverage';
import { routeDrivers } from '@/lib/abap/extensibility-router';
import { detectFindings, summarize } from '@/lib/abap/findings-detector';
import { deriveReviewTasks } from '@/lib/abap/review-tasks';
import { analyzeLinesFromHash } from '@/lib/analyze-entry';
import { BUSINESS_MAP_ID } from '@/lib/business-layers';
import type { DemoAnalyzeData } from '@/lib/demo-analyze';
import { DEMO_END_ROUTE } from '@/lib/demo-guide';
import { DEMO_ROUTE } from '@/lib/demo-marks';
import { accessUseOfKind, findingTotals } from '@/lib/findings-view';
import { useBrowserReady } from '@/hooks/useBrowserReady';
import { useFollowHash } from '@/hooks/useFollowHash';
import { stageViewOf, useLocationSearch } from '@/lib/location-search';
import { catalogForReader } from '@/lib/messages/demo';
import { DECIDE_NOTE } from '@/lib/next-step-rule';
import type { MapSpotlight } from '@/lib/process-map-spotlight';
import { demoRedesignHref } from '@/lib/redesign';
import { sapNamesForDisplay, TARGET_EDITION_NAMES } from '@/lib/sap-naming';
import { otherEditionFigure } from '@/lib/score-hero';
import { APP_VERSION } from '@/lib/version';
import { walkedAll, wt } from '@/lib/workspace-messages';

/** Reads the query, which a page built ahead of time has to bound: alone in its boundary, the page itself stays in the HTML. */
function FollowHash() {
  useFollowHash();
  return null;
}

/**
 * Analyze in the demo (3.9.3): the product's own three views on the example the engine read (`lib/demo-analyze.ts`).
 * One page, the view in the address, as in a project. It opens for anyone: no account, no model, no write, and nothing
 * is kept in the browser. What needs an account opens "Sign in to do this".
 */
export default function DemoAnalyze({ data }: { data: DemoAnalyzeData }) {
  const view = stageViewOf(useLocationSearch());
  const ready = useBrowserReady();
  return (
    <StageFrame stage="analyze" className="cc" data-testid="demo-stage-analyze" data-demo-ready={ready ? 'true' : 'false'} data-demo-analyze={view} {...{ [`data-analyze-${view}`]: 'ready' }}>
      {/* It reads the address, which a prerendered page does not have: alone in its boundary, so the page itself is static. */}
      <Suspense fallback={null}>
        <FollowHash />
      </Suspense>
      <StageHeader opening stage="analyze" tools={{ steps: data.rail, base: DEMO_ROUTE }} projectName={data.title} />
      {view === 'it' ? <It data={data} /> : view === 'management' ? <Management data={data} /> : <Business data={data} />}
      <SourceDialog source={data.source} fileName={data.fileName} />
    </StageFrame>
  );
}

function Business({ data }: { data: DemoAnalyzeData }) {
  const [walking, setWalking] = useState(false);
  const [move, setMove] = useState<TourMove | null>(null);
  const [walked, setWalked] = useState<number | null>(null);
  const [lit, setLit] = useState<MapSpotlight | null>(null);
  const walk = useCallback(() => {
    setWalking(true);
    jumpTo(BUSINESS_MAP_ID);
  }, []);
  const onMove = useCallback((next: TourMove | null) => {
    setMove(next);
    if (next?.end) setWalked(next.total);
  }, []);
  // The focus comes back to the button that started the walk.
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !walking) window.requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-analyze-walk]')?.focus());
    was.current = walking;
  }, [walking]);
  const light = useCallback((next: MapSpotlight | null) => {
    setLit(next);
    if (next) document.getElementById(BUSINESS_MAP_ID)?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, []);
  return (
    <BusinessView
      title={data.title}
      state="ready"
      reading={data.reading}
      source={data.source}
      engineVersion={APP_VERSION}
      model={data.processMap}
      stand={<Pill>Demo, never signed</Pill>}
      walk={{ label: walked === null ? wt('abiz.walk') : wt('abiz.walkAgain'), onWalk: walk, done: walked === null ? null : walkedAll(walked), again: walked !== null }}
      touring={walking}
      here={move?.station ? { nodeId: move.station.id, line: move.station.anchor?.lineStart ?? null } : null}
      lit={lit?.key ?? null}
      onLight={light}
      redesign={{ href: demoRedesignHref() }}
      shareHref={`${DEMO_ROUTE}/delivery`}
      designQuestionsHref={`${DEMO_ROUTE}/design`}
      otherHref={DEMO_END_ROUTE}
      map={
        <div id={BUSINESS_MAP_ID} data-analyze-map="" data-shot="analyze-map" className="scroll-mt-20">
          {walking ? (
            <DemoWalkThrough
              model={data.processMap}
              source={data.source}
              designHref={`${DEMO_ROUTE}/design`}
              open
              onOpenChange={setWalking}
              onMove={onMove}
              endings={<AnalyzeEndings variant="compact" owner rules={data.reading.rules.length} designHref={demoRedesignHref()} anotherHref={DEMO_END_ROUTE} />}
            />
          ) : (
            <DemoMap model={data.processMap} source={data.source} catalogTarget={data.catalogTarget} spotlight={lit} onClearSpotlight={() => setLit(null)} onWalk={walk} />
          )}
        </div>
      }
    />
  );
}

const NO_MODEL = 'A language model writes this summary in a project of your own, beside the findings. The demo calls none and shows no made-up text.';

function It({ data }: { data: DemoAnalyzeData }) {
  const [explained, setExplained] = useState(false);
  const [atLine, setAtLine] = useState<number | null>(null);
  const { it, source, fileName, deployment, score, breakdown, findings, design } = data;

  // `#L42`: the code explorer at that line, as on a project.
  useEffect(() => {
    const read = () => {
      const lines = analyzeLinesFromHash(window.location.hash);
      if (!lines) return;
      setAtLine(lines.lineStart);
      window.requestAnimationFrame(() => jumpTo('read-the-code'));
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  const levels: LevelLookup = useMemo(
    () => ({ status: 'ready', of: (f) => (f.objectName ? data.levels[gradeKey(f.objectName.trim().toUpperCase(), accessUseOfKind(f.kind))] ?? 'Unknown' : null) }),
    [data.levels],
  );
  const { constructs, constructSummary, missingDeps } = useMemo(() => {
    const sources = [{ file: fileName, content: source }];
    const model = buildClassModel(sources);
    const detected = detectFindings(model, sources);
    return { constructs: detected, constructSummary: summarize(detected, model), missingDeps: model.missing };
  }, [source, fileName]);
  const review = useMemo(() => deriveReviewTasks(source), [source]);
  const other = useMemo(() => otherEditionFigure(findings, breakdown.unassessedKinds, deployment, APP_VERSION), [findings, breakdown, deployment]);

  const openItems: OpenItem[] = [];
  if (coverageCaveat(data.coverage)) {
    openItems.push({ key: 'coverage', title: 'Statements outside the engine’s checks', reason: 'Nobody has judged these statements either way. They are not defects, and not cleared either.', body: <UnassessedConstructs coverage={data.coverage} /> });
  }
  if (missingDeps.length) {
    openItems.push({
      key: 'missing-objects',
      title: `${missingDeps.length} ${missingDeps.length === 1 ? 'object' : 'objects'} the code refers to but were not supplied`,
      reason: 'Without their source the engine cannot resolve what this code inherits or calls through them.',
      body: <MissingDependencyPrompt missing={missingDeps} />,
    });
  }
  if (review.counts.total) {
    openItems.push({ key: 'check-tasks', title: reviewTasksTitle(review.counts.total), reason: 'Each one is a question, not a result: it names the line and the one step that would settle it.', body: <ReviewTasks result={review} /> });
  }

  return (
    <>
      <ItView
        data={it.view}
        stand={<Pill>Demo, never signed</Pill>}
        glance={it.glance}
        source={source}
        objectsState="ready"
        atLine={atLine}
        sequence={it.sequence}
        risks={it.risks}
        scoreDetail={
          <div className="flex flex-col gap-4" data-analyze-it-provenance="" data-analysis-meta="">
            <div data-analyze-score-value={String(score)}>
              <ScoreScale score={score} />
            </div>
            <ScoreDeductions bare score={score} breakdown={breakdown} model={it.model} edition={deployment} signedLabel="Clean Core Score of the example" onOpenLine={showLines} questionsHref={null} rerunHref={null} />
            <EditionRule score={score} edition={deployment} freeWrites={breakdown.freeOwnTableWrites} other={other} engine={APP_VERSION} />
            <p className="u3-sub break-words" data-score-run="">
              {`No signed run: a demo is never signed. Engine ${APP_VERSION}, catalog ${catalogForReader(data.catalogVersion)}, ${TARGET_EDITION_NAMES[deployment]} assumed. ${fileName}, ${data.lines} lines. No model was involved.`}
            </p>
            <Actions>
              <UiButton onClick={() => setExplained(true)}>How it is computed</UiButton>
            </Actions>
          </div>
        }
        findingsTotals={findingTotals(findings)}
        findingsDetail={
          <EvidenceFindingsTable
            layout="list"
            findings={findings}
            sourceLines={data.lines}
            source={source}
            levels={levels}
            steps={data.steps}
            notAssessed={it.gaps}
            notes={data.notes}
            pointsOf={(kind) => breakdown.lines.find((l) => l.kind === kind)?.points ?? 0}
            fileName={fileName}
          />
        }
        objectsDetail={<ItTouches id="analyze-touch-all" title="Every object, with its statement" objects={it.objects} source={source} onOpenLine={showLines} />}
        openCount={data.questions.open}
        openDetail={
          <NotDeterminedSide
            items={openItems}
            summary={{ places: it.gaps.reduce((n, g) => n + Math.max(0, g.count), 0), kinds: it.gaps.length, points: breakdown.unassessedPoints }}
            questions={<OpenQuestions questions={data.questions} projectId="demo" view="it" owner={false} hasRun={false} demo />}
          />
        }
        routeDetail={
          <RouteCard
            route={design.route}
            overridden={false}
            targetArtifact={design.targetArtifact}
            confidence={design.confidence}
            rationale={design.rationale ? sapNamesForDisplay(design.rationale) : null}
            deployment={deployment}
            derived={{ drivers: routeDrivers({ findings }, deployment, APP_VERSION), assumptions: design.assumptions }}
            notRecorded={[]}
            decideHref={demoRedesignHref('decide')}
            openLine={showLines}
          />
        }
        summary={{ mode: 'not-generated', body: <p className="m-0">{NO_MODEL}</p> }}
        technical={
          <div className="space-y-8">
            <FoldedPart title="Language constructs the engine resolved" data-analysis-constructs={constructs.length}>
              <CoverageVerdict findings={constructs} summary={constructSummary} />
              <ConstructFindings findings={constructs} />
            </FoldedPart>
            <FoldedPart title="Where it touches SAP standard" data-analyze-it-standard="">
              <div id="standard" className="scroll-mt-32">
                <StandardTouchCard touch={it.touch} />
              </div>
            </FoldedPart>
            {it.ddicTypes.length ? <DdicTypesCard groups={it.ddicTypes} /> : null}
          </div>
        }
        exportMenu={
          <UiButton account variant="secondary">
            Export
          </UiButton>
        }
        redesignHref={demoRedesignHref()}
      />
      <CleanCoreScoreDialog open={explained} onClose={() => setExplained(false)} />
    </>
  );
}

function Management({ data }: { data: DemoAnalyzeData }) {
  const m = data.management;
  return (
    <ManagementView
      state="ready"
      stand={<Pill>Demo, never signed</Pill>}
      purpose={m.purpose}
      settles={m.settles}
      stakes={m.stakes}
      standard={m.standard}
      cost={m.cost}
      options={m.options}
      weighs={m.weighs}
      decision={{ decided: false, answer: null, who: null }}
      consequences={m.consequences}
      risks={m.risks}
      distance={m.distance}
      levels={m.levels}
      needs={m.needs}
      stillOpen={m.stillOpen}
      next={{ href: demoRedesignHref('decide'), label: 'Decide what happens to it', note: DECIDE_NOTE, kind: 'decide' }}
      onOnePager={() => undefined}
    />
  );
}
