'use client';

import React, { useEffect, useMemo, useState } from 'react';
import StageFrame from '@/components/StageFrame';
import StageHeader from '@/components/StageHeader';
import CcButton from '@/components/cc/Button';
import CcMessageStrip from '@/components/cc/MessageStrip';
import CcSkeleton from '@/components/cc/Skeleton';
import ProjectNoAccess from '@/components/ProjectNoAccess';
import { useProgramDecision } from '@/hooks/useProgramDecision';
import { useOpenQuestions } from '@/hooks/useOpenQuestions';
import { useCustomerTexts } from '@/hooks/useCustomerTexts';
import { loadProjectAndHydrate } from '@/lib/project-loader';
import { workflowSteps } from '@/lib/workflow-steps';
import { managementInShort, programSummary } from '@/lib/program-summary-text';
import { engineVersionOfProject } from '@/lib/run-engine-version';
import { OPTION_SIGNAL_WORDS } from '@/lib/decision-option-signals';
import { redesignHref } from '@/lib/redesign';
import { DECIDE_NOTE, oneNextStep } from '@/lib/next-step-rule';
import { initialCostAssumptions } from '@/components/tco/OptionComparison';
import { restoreAssumptions } from '@/lib/economics-record';
import { proposeEffort, proposeMaintenanceBaseline } from '@/lib/cost-assumptions';
import { countSourceLines } from '@/lib/source-lines';
import { openSteeringOnePager } from '@/lib/steering-open';
import SteeringOnePager from '@/components/workspace/SteeringOnePager';
import AnalyzeGuide from '@/components/analyze/AnalyzeGuide';
import { managementRisks, managementLevelMix } from '@/lib/analyze-management';
import type { Project } from '@/lib/types';
import ManagementView from '@/components/analyze/view/ManagementView';
import { SourceDialog } from '@/components/ui393';
import { useBusinessReading } from '@/hooks/useBusinessReading';
import { consequencesOf, neededAnswers, stakesOf, standardRowsOf } from '@/lib/analyze-management-view';
import { STANDARD_ANSWER_LIMIT } from '@/lib/abap/standard-answer';
import { costBasisOf } from '@/lib/decide';
import { scoreWithBand } from '@/lib/clean-core-score';

/**
 * Analyze in the Management view (release 3.9.3; a page of its own since 3.5.0, ADR-143): the container. It reads the
 * project, its findings, the open questions and the decision, builds the page with `lib/analyze-management-view.ts` and
 * hands it to the pure `ManagementView`, which the demo renders with the example run.
 *
 * The decision itself is shown read-only: it is taken on the Decide page, in one go (ADR-145). The four ways are priced
 * as a simulation on the figures stored in Economics, else on typical ones; the sliders change nothing that is stored.
 * Nothing is written on this page, and the view is never stored (CLAUDE.md).
 */
export default function AnalyzeManagement({ projectId, fallback }: { projectId: string; fallback: React.ReactNode }) {
  const [project, setProject] = useState<Project | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'failed'>('loading');

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    (async () => {
      try {
        const loaded = await loadProjectAndHydrate(projectId);
        if (cancelled) return;
        setProject(loaded);
        setState(loaded ? 'ready' : 'missing');
      } catch (err) {
        if (cancelled) return;
        const code = (err as { code?: unknown } | null)?.code;
        setState(code === 'permission-denied' ? 'missing' : 'failed');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const program = useProgramDecision(project, projectId);
  const steps = useMemo(() => workflowSteps(project), [project]);
  const questions = useOpenQuestions(project, projectId);
  const customerTexts = useCustomerTexts(projectId || null);
  const legacyCode = typeof project?.legacyCode === 'string' ? project.legacyCode : '';
  const engineVersion = engineVersionOfProject(project);

  const { state: readState, reading } = useBusinessReading(legacyCode, engineVersion, customerTexts);

  /** What it is for, and what a decision has to settle: the same words as the workspace's Management view. */
  const inShort = useMemo(() => {
    if (!reading) return null;
    const summary = programSummary(reading.facts);
    const purpose = summary.lines.find((l) => l.key === 'purpose')?.text ?? '';
    const full = managementInShort(summary, reading.facts, { level: false });
    const decision = full.startsWith(purpose) ? full.slice(purpose.length).trim() : full;
    return { purpose, decision: decision.replace(/^For the decision:\s*/, '').replace(/ — /g, ': ').replace(/^./, (c) => c.toUpperCase()) };
  }, [reading]);

  const findingRows = program.findings.state === 'ready' ? program.findings.value.rows : null;
  const levels = useMemo(() => (findingRows ? managementLevelMix(findingRows) : null), [findingRows]);
  const risks = useMemo(() => (findingRows ? managementRisks(findingRows) : null), [findingRows]);

  if (state === 'missing') return <ProjectNoAccess />;
  if (state === 'failed') {
    return (
      <div data-analyze-management="failed" className="max-w-xl py-16">
        <CcMessageStrip
          state="error"
          headline="The project could not be read"
          actions={<CcButton onClick={() => window.location.reload()}>Try again</CcButton>}
        >
          Nothing was changed. Reload the page to read it again.
        </CcMessageStrip>
      </div>
    );
  }
  if (state === 'loading') {
    return (
      <div data-analyze-management="loading" role="status" className="py-16">
        <CcSkeleton shape="text" count={4} label="Reading the project" />
      </div>
    );
  }
  // No signed run: nothing to decide on yet; today's start path stands (as in the Business view). The steering
  // one-pager still opens on arrival at `#steering-one-pager` and says in place that there is no signed run.
  if (!project?.activeRunId) {
    return (
      <>
        {fallback}
        <SteeringOnePager project={project} projectId={projectId} />
      </>
    );
  }

  const base = `/project/${encodeURIComponent(projectId)}`;
  const options = program.options;
  const chosen = options.cards.find((c) => c.chosen) ?? null;
  const score = typeof project.cleanCoreScore === 'number' ? project.cleanCoreScore : null;
  const econ = project._economics ?? null;
  // The Decide page's simulation (ADR-145 (5)): the stored figures when they price all four, else typical assumptions,
  // computed here and never stored.
  const loc = legacyCode.trim() ? countSourceLines(legacyCode) : null;
  const cost = costBasisOf({
    stored: econ ? restoreAssumptions(econ.assumptions) : null,
    seed: initialCostAssumptions(),
    proposals: { effort: proposeEffort(loc), baseline: loc === null ? null : proposeMaintenanceBaseline(loc, score) },
  });
  const decided = chosen !== null && options.stage !== 'not-decided';
  const usageKnown = Array.isArray(project.usageReport?.records) && project.usageReport.records.length > 0;
  // Matched on the server with the findings (release 3.9.2); a run of an older engine has no answer.
  const standard = program.findings.state === 'ready' ? program.findings.value.standard ?? null : null;
  const standardRows = standardRowsOf(standard, reading);
  const needs = neededAnswers({ standard: standardRows.length, usageKnown, groups: questions.groups, reading, decided });
  const stillOpen = questions.groups.filter((g) => g.end === 'open' && g.owner === 'IT' && g.action !== 'add-usage');

  const redesign = redesignHref(projectId);
  // The one next step of the program (release 3.5.6, `lib/next-step-rule.ts`): the same action and target as every
  // tool's bar, the Decide result and My workspace. Before a decision the action keeps this page's own words.
  const canDecide = program.decision.state === 'ready' ? program.decision.value.canDecide === true : true;
  const wayOn = oneNextStep({
    steps,
    decision: program.state,
    hasSource: legacyCode.trim().length > 0,
    exportedAt: typeof project.auditMetadata?.auditPackExportedAt === 'string' ? project.auditMetadata.auditPackExportedAt : null,
    canDecide,
  });
  const continueHref = wayOn?.path ? `${base}/${wayOn.path}` : `${redesign}#decide`;
  const continueLabel = !wayOn || (wayOn.kind === 'decide' && !wayOn.reader) ? 'Decide what happens to it' : wayOn.label;
  const actionNote = !wayOn ? DECIDE_NOTE : wayOn.quiet ? wayOn.line ?? '' : wayOn.note ?? '';

  return (
    <StageFrame stage="analyze" data-analyze-management="ready">
      <StageHeader opening tools={{ steps, current: 'analyze' }} project={project} stage="analyze" />

      {/* The guide's third stop (ADR-146): between the head and the answer. */}
      <AnalyzeGuide projectId={projectId} view="management" />

      <ManagementView
        state={readState}
        purpose={inShort?.purpose || null}
        settles={inShort?.decision || null}
        stakes={stakesOf({ reading, risks, usageKnown })}
        standard={{ rows: standardRows, sentence: standard?.sentence ?? (program.findings.state === 'ready' ? 'This analysis was made before we compared programs with SAP functions. Run the analysis again to see the answer here.' : null), limit: standard ? STANDARD_ANSWER_LIMIT : null }}
        cost={cost}
        options={options.cards.map((c) => ({ option: c.option, label: c.label, meaning: c.meaning, signal: OPTION_SIGNAL_WORDS[c.signal], reason: c.reason, indicated: !decided && c.option === options.proposed, chosen: c.chosen }))}
        decision={{ decided, answer: decided ? options.answer : null, who: options.who }}
        consequences={consequencesOf({ findings: findingRows ?? [], reading })}
        risks={risks}
        risksNote={program.findings.state === 'absent' ? program.findings.reason : null}
        distance={score !== null ? `${scoreWithBand(score)}.${levels ? ` The SAP objects it uses, by SAP’s levels: ${(['D', 'C', 'B', 'A'] as const).filter((l) => levels[l] > 0).map((l) => `${levels[l]} at Level ${l}`).join(', ') || 'none graded'}.` : ''}` : null}
        needs={needs}
        stillOpen={stillOpen.map((g) => ({ key: g.action, title: g.title, count: g.count }))}
        next={{ href: continueHref, label: continueLabel, quiet: wayOn?.quiet, note: actionNote || null, kind: wayOn?.kind }}
        onOnePager={openSteeringOnePager}
      />
      <SourceDialog source={legacyCode} />

      {/* The steering one-pager (roadmap 8.6): closed it is a place, opened by the button at the foot of the page or on
          arrival at `#steering-one-pager`; on paper it is the only thing printed. */}
      <SteeringOnePager project={project} projectId={projectId} />
    </StageFrame>
  );
}
