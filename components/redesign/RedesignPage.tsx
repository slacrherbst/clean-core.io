'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import StageFrame from '@/components/StageFrame';
import StageHeader from '@/components/StageHeader';
import CcButton from '@/components/cc/Button';
import CcMessageStrip from '@/components/cc/MessageStrip';
import CcSkeleton from '@/components/cc/Skeleton';
import ProjectNoAccess from '@/components/ProjectNoAccess';
import DecideView, { DecideBeforeRun } from '@/components/decide/DecideView';
import RuleQuestions from '@/components/design/RuleQuestions';
import { initialCostAssumptions } from '@/lib/cost-options';
import { DefList, SourceDialog, UiButton } from '@/components/ui393';
import WorkspaceRevisionStand from '@/components/workspace/RevisionStand';
import { useFollowHash } from '@/hooks/useFollowHash';
import { useModelAvailability } from '@/hooks/useModelAvailability';
import { useNeedProcessLine } from '@/hooks/useNeedProcessLine';
import { useProcessStates } from '@/hooks/useProcessStates';
import { readProgramDecision, useProgramDecision, type ProgramDecision } from '@/hooks/useProgramDecision';
import { useWorkspaceRevision } from '@/hooks/useWorkspaceRevision';
import { missingFilesOf, openCallsOf } from '@/lib/abap/missing-files';
import { proposeEffort, proposeMaintenanceBaseline } from '@/lib/cost-assumptions';
import { ROUTE_WORDS, codeOfChoice, decideCostLine, decisionBasisOf, followedIndicationReason, reasonRequired, rebuildRoutes } from '@/lib/decide';
import { openingWay, type DecideFacts } from '@/lib/decide-view';
import { decisionCardView } from '@/lib/decision-card';
import { optionCodeOf, withoutSourcePaths } from '@/lib/decision-manager';
import { DECISION_OPTION_LABELS, optionOfArchitecture, type DecisionOption } from '@/lib/decision-options';
import { ANSWERS_READING, businessAnswersDigest, type BusinessAnswersReading } from '@/lib/design-business-answers';
import { restoreAssumptions } from '@/lib/economics-record';
import { familyTitleOf } from '@/lib/family-title';
import { formatTextDate } from '@/lib/format';
import { generateDraftLabel, providerCompanyOf } from '@/lib/messages/model-consent';
import { modelAbsenceReason } from '@/lib/model-stages';
import { oneNextStep } from '@/lib/next-step-rule';
import { CommandAnswerLostError, runProjectCommand } from '@/lib/project-command-client';
import { isTargetArchitecture, type TargetArchitectureCode } from '@/lib/project-commands';
import { loadProjectAndHydrate } from '@/lib/project-loader';
import { engineVersionOfProject } from '@/lib/run-engine-version';
import { TARGET_EDITION_NAMES } from '@/lib/sap-naming';
import { countSourceLines } from '@/lib/source-lines';
import { standardTouch } from '@/lib/standard-touch';
import { requestStartOnArrival } from '@/lib/start-request';
import type { Project } from '@/lib/types';
import { workflowSteps } from '@/lib/workflow-steps';

/** Said beside the button: the notice with its two exits is at the top of a long page, and a click must never end in silence. */
const STAND_MOVED = (headline: string) => ({
  headline,
  sentence: 'The process got a newer revision while this page was open. Refresh the page, then try again.',
});

/**
 * Decide, `/project/[id]/redesign` (3.9.3, mock-up `decide.html`; ADR-145 for the command). This page reads and writes;
 * `components/decide/DecideView.tsx` draws it, the same view as the demo's.
 *
 * One click records the way a person looks at, by the `decide` command: option, route, sign-off, draft and confirmation
 * in one transaction, for the signed-in account (a statement of that account, not a mandate), bound to the run and to
 * what this page read. One click takes it back. A recorded choice is never overwritten: "Change to" withdraws the old
 * one, reads the decision again and records the new one on what stands then. Nothing here calls a model.
 *
 * The owner writes, invited people read.
 */
export default function RedesignPage({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'failed'>('loading');
  const [loadTick, setLoadTick] = useState(0);
  // `#decide` (every older way into the decision) arrives before the place exists: the follow waits for it.
  useFollowHash();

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
  }, [projectId, loadTick]);

  const [revision, setRevision] = useState(0);
  const stand = useWorkspaceRevision(projectId);
  const read0 = useProgramDecision(project, projectId, revision);
  // While the decision is read again after a click, the page keeps showing what it had: nothing jumps, no answer is lost.
  const [held, setHeld] = useState<ProgramDecision | null>(null);
  const reading = read0.decision.state === 'loading' || read0.findings.state === 'loading' || (read0.fit.state === 'not-determined' && read0.fit.why === 'reading');
  useEffect(() => {
    if (!reading) setHeld(read0);
  }, [read0, reading]);
  const program = reading && held ? held : read0;
  const steps = useMemo(() => workflowSteps(project), [project]);
  const availability = useModelAvailability();
  const router = useRouter();
  // "Your process" in one line, counted as the map counts it (ADR-087), beside the business questions of a Rebuild.
  const ruleStates = useProcessStates(projectId, Boolean(project?.activeRunId) && projectId !== '');
  const processLine = useNeedProcessLine(project, ruleStates.outcome);

  const [look, setLook] = useState<DecisionOption | null>(null);
  const [route, setRoute] = useState<TargetArchitectureCode | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<{ headline: string; sentence: string } | null>(null);

  // The answers given here are need revisions: once they move, the decision is read again, so the basis a choice is
  // bound to is the one the page shows (ADR-145 (2)).
  const [answers, setAnswers] = useState<BusinessAnswersReading>(ANSWERS_READING);
  const answersKey = answers.state === 'ready' ? businessAnswersDigest(answers) : null;
  const seenAnswers = useRef<string | null>(null);
  useEffect(() => {
    if (answersKey === null) return;
    if (seenAnswers.current !== null && seenAnswers.current !== answersKey) setRevision((r) => r + 1);
    seenAnswers.current = answersKey;
  }, [answersKey]);

  const source = typeof project?.legacyCode === 'string' && project.legacyCode.trim() ? project.legacyCode : null;
  // The cost of each way: the stored figures when they price all four, else typical ones, never stored.
  const cost = useMemo(() => {
    const loc = source ? countSourceLines(source) : null;
    const score = typeof project?.cleanCoreScore === 'number' ? project.cleanCoreScore : null;
    return decideCostLine({
      stored: project?._economics ? restoreAssumptions(project._economics.assumptions) : null,
      seed: initialCostAssumptions(),
      proposals: { effort: proposeEffort(loc), baseline: loc === null ? null : proposeMaintenanceBaseline(loc, score) },
    });
  }, [project, source]);
  const engine = engineVersionOfProject(project);
  const gaps = useMemo(() => ({ missing: missingFilesOf(source, engine), dynamic: openCallsOf(source, engine) }), [source, engine]);
  const findings = program.findings.state === 'ready' ? program.findings.value : null;
  const touch = useMemo(() => (findings ? standardTouch(findings) : null), [findings]);

  if (state === 'missing') return <ProjectNoAccess />;
  if (state === 'failed') {
    return (
      <div data-redesign="failed" className="max-w-xl py-16">
        <CcMessageStrip state="error" headline="The project could not be read" actions={<CcButton onClick={() => window.location.reload()}>Try again</CcButton>}>
          Nothing was changed. Reload the page to read it again.
        </CcMessageStrip>
      </div>
    );
  }
  if (state === 'loading') {
    return (
      <div data-redesign="loading" role="status" className="py-16">
        <CcSkeleton shape="text" count={4} label="Reading the project" />
      </div>
    );
  }

  const base = `/project/${encodeURIComponent(projectId)}`;
  const programName = familyTitleOf(project)?.title ?? 'This program';
  const header = <StageHeader opening tools={{ steps }} project={project} place="redesign" />;
  if (!project?.activeRunId) {
    return (
      <StageFrame stage="redesign" data-redesign="ready" data-decide-state="no-run">
        {header}
        <DecideBeforeRun programName={programName} analyzeHref={`${base}/analyze`} />
      </StageFrame>
    );
  }
  if (reading && !held) {
    return (
      <StageFrame stage="redesign" data-redesign="reading">
        {header}
        <div role="status" className="py-10">
          <CcSkeleton shape="text" count={6} label="Reading the decision" />
        </div>
      </StageFrame>
    );
  }

  const runDate = formatTextDate(project.auditMetadata?.modelCard?.analysisTimestamp);
  const read = program.decision.state === 'ready' ? program.decision.value : null;
  const canDecide = read?.canDecide === true;
  const indicated = program.state.indicated;
  const cards = program.options.cards;
  const contractRouteRead: unknown = read?.contractRoute;
  const storedRouteRead: unknown = read?.engineRoute;
  const contractRoute = isTargetArchitecture(contractRouteRead) ? contractRouteRead : null;
  const storedRoute = isTargetArchitecture(storedRouteRead) ? storedRouteRead : null;
  const engineRoute = contractRoute ?? storedRoute;
  const edition = project.s4Deployment === 'private' || project.s4Deployment === 'public' ? TARGET_EDITION_NAMES[project.s4Deployment] : null;
  const designOff = availability.enabled('design') ? null : modelAbsenceReason('stage-off', 'design');
  // The provider of the key actually used, for every button that sends something (legal review 06.11.2026; 24c).
  const company = availability.known ? providerCompanyOf(availability.provider) : null;

  /* ---- the choice on record ---- */
  const record = read?.stored && read.stored.status === 'confirmed' ? read.stored : null;
  // The option and the route are the ones the record binds, not the project's current target: after a route change in
  // Design the decision is out of date, and the page still says what was decided.
  const recordedCode: unknown = record ? (optionCodeOf(record.bindings.find((b) => b.key === 'option')?.revision ?? null) ?? project.targetArchitecture) : null;
  const chosen: DecisionOption | null = record ? (optionOfArchitecture(typeof recordedCode === 'string' ? recordedCode : null) ?? program.state.option ?? 'keep') : null;
  const recordedRoute = chosen === 'rebuild' && isTargetArchitecture(recordedCode) ? recordedCode : null;
  const outdated = record !== null && program.state.stage === 'outdated';

  const at: DecisionOption = look ?? chosen ?? indicated ?? openingWay(cards);
  // No route the reader chose and none the analysis names: a Rebuild waits for one, never a silent default.
  const rebuildRoute = route ?? engineRoute;
  // A route picked on this page to change the record is shown at once: it is the one the button records.
  const shownRoute = route ?? recordedRoute ?? engineRoute;

  /* ---- what the way looked at needs before it can be recorded ---- */
  const needsReason = reasonRequired({ option: at, route: rebuildRoute, indicated, engineRoute });
  const card = cards.find((c) => c.option === at) ?? null;
  const follows = at !== 'rebuild' && !needsReason && card ? followedIndicationReason(at, card.reason) : null;
  const justification = follows ?? reason.trim();
  const blocked = at === 'rebuild' && read?.rebuildContract?.blocked === true && read.rebuildContract.route === rebuildRoute;
  const answered = answers.state === 'ready' ? { total: answers.total, open: answers.open } : null;
  const limits = read ? read.draft.conditions.filter((c) => c.source === 'contract-limit').length : 0;
  const waits = !read
    ? 'The decision on record could not be read, so nothing can be recorded now. Reload the page to try again.'
    : reading
      ? 'Reading the decision on record.'
      : at === 'rebuild' && rebuildRoute === null
        ? 'First choose above where it is built. The analysis names no way.'
        : at === 'rebuild' && answers.state !== 'ready'
          ? 'Reading the questions about its rules.'
          : blocked
            ? 'A limit of the architecture contract blocks a rebuild there, so it cannot be recorded. The limits are in Analyze, IT.'
            : needsReason && reason.trim().length === 0
              ? 'Write one sentence first. It is kept with your choice.'
              : null;
  const earlier = !record && program.state.stage === 'chosen' && program.state.option === at ? 'You picked this way earlier but never recorded it.' : null;

  const lookAt = (o: DecisionOption) => {
    setRefusal(null);
    if (o !== at) {
      // A reason belongs to the way it was written for.
      setReason('');
      setRoute(null);
    }
    setLook(o);
  };
  const reloadAll = () => {
    setLoadTick((t) => t + 1);
    setRevision((r) => r + 1);
  };

  /** One click: takes back the choice on record when there is one, then records `next` (or nothing). */
  const write = async (next: DecisionOption | null) => {
    setRefusal(null);
    const nothing = next ? 'Nothing was recorded.' : 'Nothing was taken back.';
    const code = next ? codeOfChoice(next, rebuildRoute) : null;
    if (next && (!read || !code)) return;
    if (!(await stand.checkBeforeWrite())) {
      setRefusal(STAND_MOVED(nothing));
      return;
    }
    setBusy(true);
    let takenBack = false;
    try {
      let now = read;
      if (record) {
        await runProjectCommand(projectId, { command: 'withdraw-decision' });
        takenBack = true;
        if (next) {
          const again = await readProgramDecision(projectId);
          if (again.state !== 'ready') throw new Error(again.state === 'absent' ? again.reason : 'The decision could not be read again.');
          now = again.value;
        }
      }
      if (next && code && now) {
        await runProjectCommand(projectId, {
          command: 'decide',
          targetArchitecture: code,
          justification,
          expectedRunId: now.runId ?? '',
          expectedEvidenceDigest: now.evidenceDigest ?? '',
          expectedDecisionBasis: decisionBasisOf({
            runId: now.runId ?? null,
            evidenceDigest: now.evidenceDigest ?? null,
            draft: now.draft,
            stored: now.stored,
            // The revision the cost on this page was priced on.
            costRevision: project._economics?.revision ?? null,
          }),
        });
        setReason('');
        setRoute(null);
      }
      setLook(next ?? at);
      reloadAll();
    } catch (err: unknown) {
      if (err instanceof CommandAnswerLostError) {
        setRefusal({ headline: 'No answer came back. The decision was read again.', sentence: err.message });
        reloadAll();
        return;
      }
      setRefusal({
        headline: takenBack ? 'Your earlier choice was taken back. The new one was not recorded.' : nothing,
        sentence: err instanceof Error ? err.message : 'The server refused it.',
      });
      if (takenBack) reloadAll();
    } finally {
      setBusy(false);
    }
  };

  /* ---- what follows a recorded choice: the one rule table's step (release 3.5.6) ---- */
  const way = record
    ? oneNextStep({ steps, decision: program.state, hasSource: source !== null, exportedAt: typeof project.auditMetadata?.auditPackExportedAt === 'string' ? project.auditMetadata.auditPackExportedAt : null, canDecide })
    : null;
  let next: { action: React.ReactNode; text: string } | undefined;
  if (chosen === 'rebuild' && !outdated && way && way.kind === 'generate' && canDecide && availability.enabled('transformation')) {
    // Lawyer's statement 24c: the approved label, and its click starts the generation. Transformation runs it in the
    // browser with its own progress; the click hands it the start in memory only (`lib/start-request.ts`).
    next = {
      text: 'The design is written. Transformation writes the draft of the code and shows its progress.',
      action: (
        <UiButton
          variant="primary"
          onClick={() => {
            requestStartOnArrival(projectId, 'transformation');
            router.push(`${base}/transformation`);
          }}
          data-decide-next="generate"
        >
          {generateDraftLabel(company)}
        </UiButton>
      ),
    };
  } else if (chosen === 'rebuild' && !outdated && way?.path && way.key !== 'design' && way.key !== 'decide') {
    next = {
      text: way.line ?? way.note ?? 'The design is written. This is the next open step.',
      action: (
        <UiButton variant="primary" iconEnd={<ArrowRight />} href={`${base}/${way.path}`} data-decide-next={way.kind}>
          {way.label}
        </UiButton>
      ),
    };
  }
  const designHref = chosen === 'rebuild' && way?.key === 'design' && way.path ? `${base}/${way.path}` : `${base}/design?view=business`;

  const view = record ? decisionCardView(record) : null;
  const by = record?.confirmation?.account ?? 'the signed-in account';
  const on = formatTextDate(record?.confirmation?.at) ?? 'an unreadable date';
  const facts: DecideFacts = { cards, indicated, findings, touch, cost, route: shownRoute, missing: gaps.missing, dynamic: gaps.dynamic, chosen };
  const standBadge = <WorkspaceRevisionStand held={stand.held} seen={stand.seen} moved={stand.moved} onKeep={stand.keep} onRefresh={stand.refresh} />;

  return (
    <StageFrame stage="redesign" data-redesign="ready" data-decide-state={record ? 'decided' : 'choosing'} data-decide-result-option={chosen ?? undefined} data-decide-stale={outdated ? '' : undefined}>
      {header}
      <DecideView
        programName={programName}
        facts={facts}
        at={at}
        onLook={lookAt}
        refusal={refusal}
        strips={
          <>
            {stand.moved ? <div className="mb-4">{standBadge}</div> : null}
            {program.decision.state === 'absent' ? (
              <div className="mb-4">
                <CcMessageStrip state="error" headline="The decision on record could not be read">
                  {program.decision.reason} Nothing can be recorded right now. Reload the page to try again.
                </CcMessageStrip>
              </div>
            ) : null}
          </>
        }
        pick={{
          onChoose: canDecide ? () => void write(at) : undefined,
          disabled: waits !== null,
          busy,
          note: !canDecide && read ? 'Only the owner of this project chooses. You can read everything on this page.' : (waits ?? (earlier ? `${earlier} One click records it.` : undefined)),
          reason:
            needsReason && canDecide
              ? {
                  label: at === 'rebuild' ? 'Why there?' : 'Why this way?',
                  help:
                    at === 'rebuild'
                      ? 'The analysis names another place to build it, so the record needs one sentence from you.'
                      : indicated
                        ? `The evidence points to ${DECISION_OPTION_LABELS[indicated]}, so the record needs one sentence from you.`
                        : 'The evidence does not point to this way by itself, so the record needs one sentence from you.',
                  value: reason,
                  onChange: setReason,
                }
              : undefined,
        }}
        picked={
          record
            ? {
                text: `Recorded by ${by} on ${on}.${canDecide ? ' You can take it back at any time.' : ''}`,
                outdated: outdated ? 'Out of date: the evidence or the costs changed since then.' : null,
                onUndo: canDecide ? () => void write(null) : undefined,
                busy,
              }
            : null
        }
        route={{
          options: rebuildRoutes(engineRoute),
          onPick: canDecide
            ? (r) => {
                setRoute(r);
                setReason('');
              }
            : undefined,
          note: `${
            shownRoute === null
              ? 'The analysis names no place to build it. Choose one.'
              : shownRoute === engineRoute
                ? contractRoute
                  ? 'The analysis names this place, from what the program uses.'
                  : 'The analysis recorded this place.'
                : `Your own choice. The analysis names ${engineRoute ? ROUTE_WORDS[engineRoute] ?? engineRoute : 'none'}.`
          }${limits > 0 ? ` ${limits} ${limits === 1 ? 'limit' : 'limits'} of the plan stay visible with the choice.` : ''}`,
          changeHref: canDecide ? `${base}/design?view=management` : undefined,
        }}
        questions={{
          title: 'Open questions about its rules',
          note: answered ? (answered.total === 0 ? 'None' : `${answered.total - answered.open} of ${answered.total} answered`) : undefined,
          children: (
            <>
              {processLine ? (
                <p data-decide-need-process="" className="u3-prose mb-3">
                  Your process: {processLine}.{' '}
                  <a href={`${base}/analyze#process-map`} className="u3-link">
                    Open the map
                  </a>
                </p>
              ) : null}
              <RuleQuestions project={project} projectId={projectId} onAnswers={setAnswers} />
              <p className="u3-fine" data-decide-no-questions={answered?.total === 0 ? '' : undefined}>
                {answered?.total === 0 ? 'No rule in the code needs an answer before the design.' : 'Open questions stop nothing. They stay open in the design and are said there.'}
                {designOff ? ` ${designOff}` : ''}
              </p>
            </>
          ),
        }}
        checkHref={`${base}/analyze?view=it#standard`}
        kept={{
          account: record ? `${by}, ${on}` : 'The signed-in account and the moment of the click',
          rests: `The signed analysis${runDate ? ` of ${runDate}` : ''}${
            cost.basis === 'stored' ? ', and the figures stored in Economics' : cost.basis === 'typical' ? '. The costs shown here are typical figures and are not part of the record' : ''
          }.${answered && answered.total > 0 && at === 'rebuild' ? ` Of ${answered.total} questions about its rules, ${answered.open} ${answered.open === 1 ? 'is' : 'are'} open; they stay open in the design.` : ''}`,
          reason: record ? (typeof project.architectJustifiedOverride === 'string' && project.architectJustifiedOverride.trim() ? project.architectJustifiedOverride.trim() : null) : justification || null,
          history: (read?.stored?.timeline ?? []).map((e) => ({ at: e.at.slice(0, 10), text: `${e.sentence}${e.account ? ` ${e.account}` : ''}` })),
          record: (
            <div className="mt-4" data-decide-bindings="">
              {view ? (
                <DefList
                  items={view.bindings.map((b) => ({
                    term: `${b.label[0].toUpperCase()}${b.label.slice(1)}`,
                    text: b.value === null ? `Not determined${b.reason ? `. ${withoutSourcePaths(b.reason)}` : ''}` : (b.shown ?? b.value),
                    'data-decide-binding': b.key,
                  }))}
                />
              ) : null}
              {stand.moved ? null : standBadge}
            </div>
          ),
        }}
        economicsHref={`${base}/tco`}
        designHref={designHref}
        next={next}
        edition={edition}
      />
      <SourceDialog source={source} />
    </StageFrame>
  );
}
