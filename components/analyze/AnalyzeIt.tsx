'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Actions, jumpTo, showLines, SourceDialog, Statements, UiButton } from '@/components/ui393';
import ItView from '@/components/analyze/view/ItView';
import { buildItView, itGlance } from '@/lib/analyze-it-view';
import { FoldedPart } from '@/components/analyze/FoldedSection';
import EvidenceFindingsTable, { type LevelLookup } from '@/components/analyze/EvidenceFindingsTable';
import NotDeterminedSide, { type NotDeterminedSummary, type OpenItem } from '@/components/analyze/NotDeterminedSide';
import ItTouches from '@/components/analyze/ItTouches';
import { EditionRule, ScoreDeductions, ScoreScale, type ScoreProvenance } from '@/components/analyze/CleanCoreScoreSection';
import OpenQuestions, { type OpenAnswerOverlay } from '@/components/workspace/OpenQuestions';
import ItRail, { useContract } from '@/components/workspace/ItRail';
import ItRuleRegister from '@/components/workspace/ItRuleRegister';
import StandardTouchCard from '@/components/workspace/StandardTouchCard';
import FitCheckPanel from '@/components/workspace/FitCheckPanel';
import { DdicTypesCard } from '@/components/workspace/ItAnswers';
import { useIsOwner } from '@/components/workspace/BusinessRulesEditor';
import { redesignHref as redesignPageHref } from '@/lib/redesign';
import { useItFindings } from '@/hooks/useItFindings';
import { useOpenQuestions } from '@/hooks/useOpenQuestions';
import { useSourceReading } from '@/hooks/useSourceReading';
import { useFitByPlatform } from '@/hooks/useFitByPlatform';
import { useFollowHash } from '@/hooks/useFollowHash';
import { analyzeLinesFromHash } from '@/lib/analyze-entry';
import { changeRisks, mainSequence } from '@/lib/analyze-it';
import { PUBLIC_EDITION } from '@/lib/sap-naming';
import { scoreBand, type ScoreBreakdown } from '@/lib/clean-core-score';
import { scoreRuleFor } from '@/lib/score-rule';
import { editionName, otherEditionFigure, scoreHeroModel, type Edition, type HeroFinding, type HeroGap } from '@/lib/score-hero';
import { coverageNote, coverageReading, riskNote, riskReading, riskUnit, statementsRead } from '@/lib/run-readings';
import { findingRows, findingTotals, type ProcessStepBand } from '@/lib/findings-view';
import { itObjects } from '@/lib/it-objects';
import { catalogProfile } from '@/lib/it-view';
import { familyTitleOf } from '@/lib/family-title';
import { runTrust } from '@/lib/it-sections';
import { standardTouch } from '@/lib/standard-touch';
import { notDetermined } from '@/lib/workspace-model';
import { recordGaps } from '@/lib/legacy-project';
import { catalogLookupTargetOf } from '@/lib/assessment-target';
import { engineVersionOfProject } from '@/lib/run-engine-version';
import { wt } from '@/lib/workspace-messages';
import { shortRoute } from './analysis-answer';
import type { LevelFacet } from './AnalysisAnswer';
import type { EvidenceFinding, EvidenceNote } from '@/lib/abap/evidence-model';
import type { Project } from '@/lib/types';

/**
 * Analyze, IT view (release 3.9.3): the container. It reads what the project holds (the findings route, the open
 * questions, the route contract), builds the page's data with `lib/analyze-it-view.ts` and hands it to the pure
 * `ItView`, which the demo renders with the example run.
 *
 * What the workspace's IT view held keeps its addresses (AB-11): the open questions under `#not-determined`, and in
 * *Technical detail* the target profile (`#it-target-profile`), the route contract (`#it-route`), the signed run
 * (`#it-trust`), where it touches SAP standard (`#standard`), the Public Cloud fit (`#public-cloud-fit`), the rule
 * register (`#business-rules`) and the DDIC types. A link to one of them opens its fold.
 *
 * Nothing here is a model's but the folded summary, which says so; nothing is stored, and the view is never written
 * anywhere (ADR-018).
 */
export interface AnalyzeItScore {
  breakdown: ScoreBreakdown | null;
  findings: readonly HeroFinding[];
  notAssessed: readonly HeroGap[];
  edition: Edition | null;
  engineVersion: string | null;
  onExplainScore: () => void;
  provenance: ScoreProvenance;
  findingCount: number;
  /** The parts the code refers to that are not in the upload, by name. */
  missingParts: readonly string[];
  levels: LevelFacet;
  decideHref: string | null;
  questionsHref: string | null;
  rerunHref: string | null;
  onOpenLine?: (line: number) => void;
  notice?: React.ReactNode;
  keyUserLevel?: 'A' | null;
}

export default function AnalyzeIt({
  projectId,
  project,
  source,
  score,
  route,
  routeChosenByReader,
  hero,
  findings,
  sourceLines,
  levels,
  steps,
  notAssessed,
  notes,
  pointsOf,
  fileName,
  routeCard,
  openItems,
  notDeterminedSummary,
  summary,
  technicalDetail,
  inShort,
  addEvidence,
  exportMenu,
  publicCloudFit,
}: {
  projectId: string;
  project: Project;
  /** The program's source as stored — the code beside the findings. */
  source: string;
  /** The signed score, or null when the run computed none. */
  score: number | null;
  route: string | null | undefined;
  routeChosenByReader: boolean;
  hero: AnalyzeItScore;
  findings: readonly EvidenceFinding[];
  sourceLines: number;
  levels: LevelLookup;
  steps: readonly ProcessStepBand[];
  notAssessed: ReadonlyArray<{ label: string; count: number; firstLine: number }>;
  notes: readonly EvidenceNote[];
  pointsOf?: (kind: string) => number;
  fileName: string;
  /** The route card of the side column (`RouteCard`), its line anchors opening the source here. */
  routeCard: React.ReactNode;
  /** What this analysis could not settle in the source — the statements, the missing objects, the check tasks. */
  openItems: readonly OpenItem[];
  notDeterminedSummary: NotDeterminedSummary;
  /** The folded model summary: its body, its chip, and whether one is on record. */
  summary: { onRecord: boolean; body: React.ReactNode; aside?: React.ReactNode; mode: 'model' | 'not-generated' };
  /** The parts of *Technical detail* the page builds: constructs, levels A–D, imports. */
  technicalDetail: React.ReactNode;
  /** One sentence of business context (the engine's "In short"), or null. */
  inShort: React.ReactNode;
  addEvidence: React.ReactNode;
  exportMenu: React.ReactNode;
  /** The Public-Cloud-Fit card (`PublicCloudFitPanel`, ADR-033): the four buckets, in *Technical detail*. */
  publicCloudFit?: React.ReactNode;
}) {
  // A link to a place on this page (`#not-determined`, `#it-trust`) waits for it and brings it into view (ADR-085).
  useFollowHash();

  // `#L42` / `#L40-48`: the code explorer at that line, and the lines beside it, on arrival and whenever the fragment
  // changes on this page (an anchor in "Ask this case", roadmap 3.5.4 item 5).
  const [atLine, setAtLine] = useState<number | null>(null);
  useEffect(() => {
    let frame = 0;
    const read = () => {
      const lines = analyzeLinesFromHash(window.location.hash);
      if (!lines) return;
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        setAtLine(lines.lineStart);
        jumpTo('read-the-code');
        showLines([lines.lineStart, lines.lineEnd ?? lines.lineStart]);
      });
    };
    read();
    window.addEventListener('hashchange', read);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('hashchange', read);
    };
  }, []);

  const hasSource = source.trim().length > 0;
  const engine = engineVersionOfProject(project);
  const reading = useSourceReading(source, hasSource, engine);
  const itSource = useItFindings(projectId, hasSource, project.activeRunId ?? '');

  // ── The answer (ADR-140 A17): the score in one sentence, the two largest deductions as its "why". ──
  const rule = scoreRuleFor(hero.edition ?? 'private', hero.engineVersion);
  const model = useMemo(
    () => (hero.breakdown ? scoreHeroModel(hero.breakdown, hero.findings, hero.notAssessed, rule) : null),
    [hero.breakdown, hero.findings, hero.notAssessed, rule],
  );
  const addsUp = hero.breakdown !== null && score !== null && hero.breakdown.score === score;
  const other = useMemo(
    () => (addsUp && hero.breakdown ? otherEditionFigure(hero.findings, hero.breakdown.unassessedKinds, hero.edition ?? 'private', hero.engineVersion) : null),
    [addsUp, hero.breakdown, hero.findings, hero.edition, hero.engineVersion],
  );
  const rows = useMemo(() => findingRows(findings), [findings]);
  const objects = useMemo(
    () =>
      itSource === undefined
        ? undefined
        : itSource === null
          ? null
          : itObjects({
              inventory: project.codeInventory,
              coupling: project.dataCoupling,
              uses: itSource.uses,
              findings: itSource.rows,
              code: project.legacyCode,
            }),
    [itSource, project.codeInventory, project.dataCoupling, project.legacyCode],
  );
  const sequence = useMemo(() => mainSequence(reading?.skeleton ?? null), [reading]);
  const risks = useMemo(
    () => changeRisks({ model: addsUp ? model : null, missingObjects: hero.missingParts.length, notAssessedPlaces: notDeterminedSummary.places }),
    [addsUp, model, hero.missingParts.length, notDeterminedSummary.places],
  );

  // ── The open questions (ADR-081): the project's one list, in the side column. ──
  const open = useMemo(() => notDetermined(project), [project]);
  const [answers, setAnswers] = useState<OpenAnswerOverlay>({});
  const questions = useOpenQuestions(project, projectId, { open, answers });
  const onAnswered = useCallback<NonNullable<React.ComponentProps<typeof OpenQuestions>['onAnswered']>>(
    (action, value) => setAnswers((prev) => ({ ...prev, [action]: value })),
    [],
  );
  const owner = useIsOwner(project);
  const recorded = useMemo(() => recordGaps(project), [project]);
  const hasRun = Boolean(project.activeRunId?.trim()) && project._runLoadFailed !== true;

  // ── What the workspace's IT rail held: target profile, contract, run (AB-11). ──
  const contract = useContract(projectId, hasSource);
  const findingsRead = useMemo(
    () =>
      itSource === undefined
        ? ({ state: 'loading' } as const)
        : itSource === null
          ? ({ state: 'absent', reason: wt('it.noFindingsUnreadable') } as const)
          : ({ state: 'ready', value: itSource } as const),
    [itSource],
  );
  const fit = useFitByPlatform(findingsRead, project, wt('mgmt.lookupFailed'));
  const touch = useMemo(() => (itSource === undefined ? undefined : standardTouch(itSource)), [itSource]);
  const profile = useMemo(
    () => catalogProfile(catalogLookupTargetOf(project), Boolean(project.s4Deployment), itSource?.catalog ?? null),
    [project, itSource],
  );
  const trust = useMemo(() => runTrust(project), [project]);

  const openLine = sourceLines > 0 && hasSource ? showLines : undefined;

  // Risk and coverage beside the score (3.9.1). Without the engine's findings neither is a zero: it is not read.
  const risk = useMemo(() => (hero.breakdown ? riskReading(findings, hero.engineVersion) : null), [hero.breakdown, findings, hero.engineVersion]);
  const coverage = useMemo(
    () =>
      hero.breakdown
        ? coverageReading({
            gaps: notAssessed,
            points: notDeterminedSummary.points,
            statements: statementsRead(source, hero.engineVersion),
            missing: hero.missingParts,
          })
        : null,
    [hero.breakdown, hero.engineVersion, hero.missingParts, notAssessed, notDeterminedSummary.points, source],
  );
  const data = useMemo(
    () =>
      buildItView({
        source,
        engineVersion: hero.engineVersion,
        score,
        breakdown: hero.breakdown,
        findings,
        heroFindings: hero.findings,
        gaps: hero.notAssessed,
        missingParts: hero.missingParts,
        edition: hero.edition,
        objects,
      }),
    [source, hero.engineVersion, hero.breakdown, hero.findings, hero.notAssessed, hero.missingParts, hero.edition, score, findings, objects],
  );
  const glance = itGlance({ score, risk, coverage, route: shortRoute(route), chosen: routeChosenByReader });

  // ── Where the figure comes from, in one line, and the rest behind "Details" (UX review Q3). ──
  const p = hero.provenance;
  const runLine = p.run ? (
    <>
      From the signed run{' '}
      {p.run.href ? (
        <a href={p.run.href} className="font-cc-mono font-semibold text-cc-ink underline underline-offset-2">
          {p.run.id.slice(0, 8)}
        </a>
      ) : (
        <span className="font-cc-mono text-cc-ink">{p.run.id.slice(0, 8)}</span>
      )}
      {p.run.when ? ` · ${p.run.when}` : ''}
      {p.engine ? (
        <>
          {' · engine '}
          <span className="font-cc-mono">{p.engine}</span>
        </>
      ) : null}
    </>
  ) : (
    'No signed run'
  );
  const provenanceDetails = [
    p.rules ? `rules ${p.rules}` : null,
    p.fileName,
    typeof p.lines === 'number' && p.lines > 0 ? `${p.lines.toLocaleString('en-US')} lines` : null,
    p.catalog ? `catalog ${p.catalog}` : null,
    p.target ?? null,
  ].filter((x): x is string => Boolean(x));

  // The levels of what the findings name, the worst first: SAP's lists, looked up now, never part of the signature.
  const { dist, status } = hero.levels;
  const worst = (['D', 'C', 'B', 'A'] as const).find((g) => dist[g] > 0) ?? null;
  const others = (['C', 'B', 'A'] as const).filter((g) => g !== worst && dist[g] > 0).map((g) => `${dist[g]} ${g}`).join(' · ');
  const levelsNote =
    status === 'loading'
      ? null
      : status === 'error'
        ? { title: 'Clean core levels: not read', text: 'SAP’s lists could not be reached just now.' }
        : {
            title: worst ? `Clean core levels: ${dist[worst]} at level ${worst}` : 'Clean core levels: none found',
            text: `${others || `${dist.A + dist.B + dist.C + dist.D} graded`}${dist.Unknown ? ` · ${dist.Unknown} unknown` : ''} · from SAP's catalog${hero.edition ? `, for ${editionName(hero.edition)}` : ''}`,
          };

  const scoreDetail = (
    <div className="flex flex-col gap-4" data-analyze-it-provenance="" data-analysis-meta="">
      {inShort ? <div data-analyze-it-in-short="">{inShort}</div> : null}
      {score !== null ? (
        <div data-analyze-score-value={String(score)} data-analyze-score-band={scoreBand(score).key}>
          <ScoreScale score={score} />
        </div>
      ) : null}
      <ScoreDeductions
        bare
        score={score}
        breakdown={hero.breakdown}
        model={model}
        edition={hero.edition}
        signedLabel="Clean Core Score of the signed run"
        onOpenLine={openLine}
        questionsHref={hero.questionsHref}
        rerunHref={hero.rerunHref}
      />
      {risk || coverage || levelsNote ? (
        <Statements
          items={[
            ...(risk
              ? [{ key: 'risk', title: `Risk: ${risk.serious} ${riskUnit(risk)}`, text: `${risk.classes.length ? `${risk.classes.map((c) => `${c.count} ${c.label}`).join(', ')}. ` : ''}${riskNote(risk)}`, 'data-score-reading': 'risk' }]
              : []),
            ...(coverage ? [{ key: 'coverage', title: `Coverage: ${coverage.places} ${coverage.places === 1 ? 'place' : 'places'} not assessed`, text: `${coverageNote(coverage)}${coverage.statements ? ` ${coverage.statements.toLocaleString('en-US')} statements were read.` : ''}`, 'data-score-reading': 'coverage' }] : []),
            ...(levelsNote ? [{ key: 'levels', title: levelsNote.title, text: levelsNote.text, 'data-score-reading': 'levels' }] : []),
          ]}
        />
      ) : null}
      {score !== null ? (
        <EditionRule score={score} edition={hero.edition} freeWrites={addsUp && hero.breakdown ? hero.breakdown.freeOwnTableWrites : 0} other={other} engine={p.engine} />
      ) : null}
      {hero.keyUserLevel ? (
        <p className="u3-sub" data-key-user-level={hero.keyUserLevel}>
          The engine read the whole program as key user, and a key-user extension uses released extension points only. The
          engine does not settle every candidate&rsquo;s release; the score measures the code as it stands.
        </p>
      ) : null}
      <p className="u3-sub" data-score-run="">
        {runLine}. No model was involved.
      </p>
      {provenanceDetails.length ? (
        <p className="u3-sub break-words" data-score-source="" data-analyze-it-provenance-details="">
          {provenanceDetails.join(' · ')}
        </p>
      ) : null}
      <Actions>
        <UiButton onClick={hero.onExplainScore}>How it is computed</UiButton>
      </Actions>
    </div>
  );

  const technical = (
    <div className="space-y-8">
      {technicalDetail}
      {hasSource ? (
        <FoldedPart title="Target, route contract and signed run" data-analyze-it-rail="">
          <ItRail
            projectId={projectId}
            project={project}
            source={itSource ?? null}
            profile={profile}
            demo={false}
            fit={fit}
            contract={contract}
            trust={trust}
            deliveryHref={`/project/${encodeURIComponent(projectId)}/delivery?view=it`}
          />
        </FoldedPart>
      ) : null}
      {itSource ? (
        <FoldedPart title="Where it touches SAP standard" data-analyze-it-standard="">
          <div id="standard" data-it-standard="" className="scroll-mt-32">
            <StandardTouchCard touch={touch}>
              {touch ? <FitCheckPanel projectId={projectId} project={project} touch={touch} rows={itSource.rows} standard={itSource.standard ?? null} demo={false} /> : null}
            </StandardTouchCard>
          </div>
        </FoldedPart>
      ) : null}
      {hasSource && publicCloudFit ? (
        <FoldedPart title={`Fit for ${PUBLIC_EDITION}`} data-analyze-it-public-cloud-fit="">
          {publicCloudFit}
        </FoldedPart>
      ) : null}
      {itSource?.ddicTypes && itSource.ddicTypes.length > 0 ? (
        <div id="it-types" className="scroll-mt-32">
          <DdicTypesCard groups={itSource.ddicTypes} />
        </div>
      ) : null}
      {hasSource ? (
        <FoldedPart title="Business rules, as the code applies them" data-analyze-it-rules="">
          <ItRuleRegister project={project} projectId={projectId} reading={reading} />
        </FoldedPart>
      ) : null}
    </div>
  );

  return (
    <>
      <ItView
        data={data}
        programId={familyTitleOf(project)?.programId ?? null}
        glance={glance}
        source={source}
        objectsState={objects === undefined ? 'reading' : objects === null ? 'failed' : 'ready'}
        atLine={atLine}
        notice={hero.notice}
        keyUser={Boolean(hero.keyUserLevel)}
        sequence={sequence}
        risks={risks}
        scoreDetail={scoreDetail}
        findingsTotals={findingTotals(findings)}
        findingsDetail={
          <EvidenceFindingsTable
            layout="list"
            findings={findings}
            sourceLines={sourceLines}
            source={source}
            levels={levels}
            steps={steps}
            notAssessed={notAssessed}
            notes={notes}
            pointsOf={pointsOf}
            fileName={fileName}
          />
        }
        objectsDetail={<ItTouches id="analyze-touch-all" title="Every object, with its statement" objects={objects} source={source} onOpenLine={openLine} />}
        openCount={questions.open}
        openDetail={
          <NotDeterminedSide
            items={openItems}
            summary={notDeterminedSummary}
            questions={
              <OpenQuestions questions={questions} projectId={projectId} view="it" owner={owner} hasRun={hasRun} recorded={recorded} onAnswered={onAnswered} />
            }
          />
        }
        routeDetail={routeCard}
        summary={summary}
        technical={technical}
        exportMenu={exportMenu}
        addEvidence={addEvidence}
        redesignHref={owner && hasRun ? redesignPageHref(projectId) : null}
        redesignNote={hasRun ? wt('abiz.redesignReader') : null}
        rerunHref={hero.rerunHref}
      />
      <SourceDialog source={source} fileName={fileName} />
    </>
  );
}
