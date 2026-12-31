'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, LoaderCircle, Map as MapIcon, PenTool, PencilLine, Plus, RotateCw, ScanSearch, ShieldCheck } from 'lucide-react';
import type { UserProfile } from '@/hooks/useUserProfile';
import type { AnalysisRunStage } from '@/lib/analysis-run';
import type { AroundSentence } from '@/lib/around-the-map';
import { DECISION_OPTION_LABELS } from '@/lib/decision-options';
import { DEMO_ANALYZE_ROUTE } from '@/lib/demo-marks';
import { exampleCount } from '@/lib/example-catalog';
import { formatNumber, formatTextDate } from '@/lib/format';
import type { HomeRow } from '@/lib/home-rows';
import { REDESIGN_DECIDE_ID, REDESIGN_SEGMENT } from '@/lib/redesign';
import { runsLeftLabel } from '@/lib/run-quota-rule';
import { PHASES, type PhaseKey } from '@/lib/workflow-steps';
import {
  COUNTS_FROM,
  attentionOf,
  nextStepOf,
  programNextHref,
  programNextLabel,
  programNextStep,
  REDESIGN_KEYS,
  redesignPress,
  tileCounts,
  type NextStep,
  type ProgramTile,
  type ScoreBand,
  type TileFilter,
  type TileSort,
} from '@/lib/workspace-tiles';
import type { WorkspaceMode } from '@/lib/workspace-prefs';
import {
  showingRowsLabel,
  wsAddText,
  wsAllSub,
  wsAnalysedOn,
  wsDecision,
  wsDeliveredOn,
  wsInvitationsSent,
  wsMapCaption,
  wsNextBody,
  wsNextBodyAnalyse,
  wsNextBodyRerun,
  wsNextBodyStart,
  wsNotNeeded,
  wsRedesignStep,
  wsRunLead,
  wsRunStopped,
  wsScore,
  wsSharedWithMe,
  wsSize,
  wsWaitingWhy,
  wsWelcomeBack,
  wt,
} from '@/lib/workspace-messages';
import { showAllLabel, showFirstLabel, t } from '@/lib/cc-messages';
import CcDialog from '@/components/cc/Dialog';
import {
  AddCard,
  Closing,
  CountFilter,
  FilterRow,
  Fold,
  FoldList,
  FootNotes,
  LineMark,
  MapFrame,
  NoneFits,
  OpeningWith,
  Page,
  PageTop,
  Pill,
  PlainRows,
  ProgramCards,
  ProgramCardView,
  ProgramTable,
  Progress,
  SearchField,
  Section,
  Segmented,
  SelectField,
  Stand,
  Strip,
  UiButton,
  Waiting,
  WordLink,
} from '@/components/ui393';
import MapThumb from './MapThumb';
import WorkspaceRowActions, { type RowActionHandlers } from './WorkspaceRowActions';

/**
 * "My workspace" for a returning account (3.9.3, mock-up of 30.12.2026, ADR-123 (4)): pure presentation, the data and
 * every event come from the page (`WorkspaceListReport`).
 *
 *   1. **Continue where you left off** (AB-14c): the one program the account should go on with (`nextStepOf`), what it
 *      does in the engine's own sentences, its map, and what else waits. While an analysis of this page runs, the same
 *      card says where it is; one that stopped is a notice above it.
 *   2. **All programs**: five counts that are the filter (from three programs on, W10), one row of controls, and the
 *      programs as cards or as rows. Both say the same: size, clean core score, decision, where Analyze and Re-design
 *      stand, and the one next step (`programNextStep`).
 *   3. **Sharing**: what others shared with this account, and the invitations it sent.
 *
 * Every figure is read from the project list and the server-written summary on each project (`lib/workspace-tiles.ts`):
 * no request per card, no bpmn-js.
 */

const TOOL_LABEL = Object.fromEntries(PHASES.map((p) => [p.key, p.label])) as Record<PhaseKey, string>;

/** Where one more program is added: a file, pasted code or an example. */
export const ADD_PROGRAM_HREF = '/admin/new-project';

const redesignHref = (tile: ProgramTile, decide = false) => `${tile.href}/${REDESIGN_SEGMENT}${decide ? `#${REDESIGN_DECIDE_ID}` : ''}`;
const analysisHref = (tile: ProgramTile) => `${tile.href}/analyze`;
const linesOf = (tile: ProgramTile) => (tile.lines === null ? null : (formatNumber(tile.lines) ?? String(tile.lines)));

/** What the reader chose above the programs. */
export interface ProgramQuery {
  count: TileFilter;
  search: string;
  score: ScoreBand;
  sort: TileSort;
}

/** An analysis this page started: on its way, or stopped with its reason. */
export type ProgramRun =
  | { phase: 'running'; scope: string | null; stages: readonly AnalysisRunStage[]; onCancel: () => void }
  | { phase: 'failed'; message: string; onRetry: () => void; onWithoutModel: () => void };

export interface WorkspaceTilesProps {
  profile: UserProfile | null;
  /** Every own program. */
  tiles: ProgramTile[];
  /** The ones the choice above leaves, in the chosen order. */
  shown: ProgramTile[];
  query: ProgramQuery;
  onQuery: (change: Partial<ProgramQuery>) => void;
  /** Clears every choice, the list's own ones as well. */
  onShowAll: () => void;
  mode: WorkspaceMode;
  onMode: (mode: WorkspaceMode) => void;
  /** Controls only the rows have: status, level, the figures. */
  listControls?: React.ReactNode;
  /** The figures under a row, when they are switched on. */
  rowNote?: (tile: ProgramTile) => React.ReactNode;
  /** How many rows stand before "Show all"; `null` shows every one. */
  firstRows: number;
  rowsOpen: boolean;
  onRowsOpen: (open: boolean) => void;
  runOf: (id: string) => ProgramRun | undefined;
  /** Opens the dialog that names cost and model before a run; undefined where this account cannot start it here. */
  onRun: (tile: ProgramTile) => (() => void) | undefined;
  actionsFor: (tile: ProgramTile) => RowActionHandlers | undefined;
  /** The stored "In short" of a program's active run, read for the opening card only. */
  inShortFor: (id: string) => AroundSentence[] | null;
  shared: readonly HomeRow[];
  /** The invitations this account sent; tells the page how many are open. */
  invitations: React.ReactNode;
  openInvitations: number | null;
  /** The own list could not be read. */
  unreadable: boolean;
  onReload: () => void;
  /** More projects than one read brings: said, never silent. */
  truncated?: React.ReactNode;
  /** What the page must say above everything (the runs are spent, an action failed). */
  notices?: React.ReactNode;
}

/* ------------------------------------------------------------------ one program, said once for card and row */

function AnalyzeStand({ tile }: { tile: ProgramTile }) {
  const a = tile.analyse;
  if (a.kind === 'signed') return <Stand tone="ok">{wsAnalysedOn(a.on)}</Stand>;
  if (a.kind === 'stale') return <Stand tone="warn">{wt('ws.an.stale')}</Stand>;
  return <Stand tone="off">{a.kind === 'no-code' ? wt('ws.an.noCode') : wt('ws.an.notAnalysed')}</Stand>;
}

function RedesignStand({ tile }: { tile: ProgramTile }) {
  const r = tile.redesign;
  switch (r.kind) {
    case 'not-needed':
      return <Stand tone="off">{wsNotNeeded(DECISION_OPTION_LABELS[r.option], r.confirmed)}</Stand>;
    case 'waits':
      return <Stand tone="off">{wt('ws.rd.waits')}</Stand>;
    case 'not-started':
      return <Stand tone="next">{wt('ws.rd.startsInDesign')}</Stand>;
    case 'step':
      return <Stand tone="next">{wsRedesignStep(TOOL_LABEL[r.key], r.index + 1)}</Stand>;
    case 'delivered':
      return <Stand tone="ok">{wsDeliveredOn(r.on)}</Stand>;
  }
}

const decisionText = (tile: ProgramTile) => (tile.decision ? wsDecision(DECISION_OPTION_LABELS[tile.decision.option], tile.decision.confirmed) : wt('ws.fact.noDecision'));

/** The one next step of a program: a run through its dialog, everything else a link. */
function NextButton({ tile, onRun }: { tile: ProgramTile; onRun?: () => void }) {
  const step = programNextStep(tile);
  const label = programNextLabel(programNextStep(tile));
  const icon = <ArrowRight size={18} aria-hidden={true} />;
  return step.run && onRun ? (
    <UiButton onClick={onRun} iconEnd={icon} data-tile-action="run" data-home-next-run={tile.id}>
      {label}
    </UiButton>
  ) : (
    <UiButton href={programNextHref(tile.href, step)} iconEnd={icon} data-tile-action={step.run ? 'run' : step.kind}>
      {label}
    </UiButton>
  );
}

function RunNote({ run }: { run: ProgramRun | undefined }) {
  if (!run) return null;
  return run.phase === 'running' ? <Stand tone="busy">{wt('ws.run.here')}</Stand> : <Stand tone="warn">{wt('ws.run.stopped')}</Stand>;
}

const TitleLink = ({ tile }: { tile: ProgramTile }) => (
  <WordLink href={tile.href} data-workspace-open={tile.id} data-tile-title={tile.titleIsProcess ? 'process' : 'project'}>
    {tile.title}
  </WordLink>
);

/* ------------------------------------------------------------------ the opening card */

/**
 * "Continue where you left off" (AB-14c). **One source for the next step** (owner decision 22.11.2026): the program is
 * the page's next step (`nextStepOf`) and its button says what that program's card and row say. The sentences are the
 * engine's, stored for the active run with their lines (`HomeRow.inShort`), never a model's; without them the card
 * says only what comes next.
 */
function ContinueCard({
  next,
  alsoWaiting,
  inShort,
  onRun,
}: {
  next: NextStep;
  alsoWaiting: readonly ProgramTile[];
  inShort: AroundSentence[] | null;
  onRun?: () => void;
}) {
  const tile = next.tile;
  const step = programNextStep(next.tile);
  const goHref = programNextHref(tile.href, step);
  // The map is Analyze: a second way there only when the next step goes somewhere else.
  const mapLink = tile.analyse.kind === 'signed' && goHref !== analysisHref(tile);
  const comes =
    next.kind === 'continue'
      ? wsNextBody(
          REDESIGN_KEYS.filter((k, i) => tile.track[i] === 'done').map((k) => TOOL_LABEL[k]),
          wt(`home.path.${next.key as Exclude<typeof next.key, 'analyze'>}`),
        )
      : next.kind === 'rerun'
        ? wsNextBodyRerun()
        : next.kind === 'start-redesign'
          ? wsNextBodyStart()
          : wsNextBodyAnalyse();
  const go = {
    variant: 'primary',
    iconEnd: <ArrowRight size={20} aria-hidden={true} />,
    'data-ws-next-go': '',
  } as const;
  return (
    <OpeningWith
      level={2}
      data-ws-next={next.kind}
      data-ws-continue={tile.id}
      eyebrow={wt('ws.continue')}
      title={tile.title}
      lead={
        <>
          {inShort ? (
            <p data-ws-in-short="">
              {inShort.map((sentence, i) => (
                <React.Fragment key={i}>
                  {i > 0 ? ' ' : ''}
                  {sentence.text} <LineMark>{sentence.anchor}</LineMark>
                </React.Fragment>
              ))}
            </p>
          ) : null}
          <p>{comes}</p>
        </>
      }
      actions={
        <>
          {step.run && onRun ? (
            <UiButton {...go} onClick={onRun}>
              {programNextLabel(programNextStep(next.tile))}
            </UiButton>
          ) : (
            <UiButton {...go} href={goHref}>
              {programNextLabel(programNextStep(next.tile))}
            </UiButton>
          )}
          {mapLink ? (
            <UiButton variant="secondary" href={analysisHref(tile)} icon={<MapIcon size={20} aria-hidden={true} />} data-ws-open-map="">
              {wt('ws.openMap')}
            </UiButton>
          ) : null}
        </>
      }
    >
      <MapFrame href={tile.thumb ? analysisHref(tile) : undefined} label={wt('ws.openMap')} caption={tile.thumb ? wsMapCaption(tile.steps) : wsSize(linesOf(tile), null)}>
        <MapThumb thumb={tile.thumb} objectName={tile.objectName ?? tile.title} steps={tile.steps} />
      </MapFrame>
      <Waiting
        title={wt('ws.alsoWaiting')}
        items={alsoWaiting.map((w) => {
          const reason = attentionOf(w);
          const s = programNextStep(w);
          return {
            key: w.id,
            link: (
              <WordLink href={programNextHref(w.href, s)} data-ws-also-go={w.id}>
                {w.title}
              </WordLink>
            ),
            why: wsWaitingWhy(reason ?? { tool: TOOL_LABEL[s.key] }),
          };
        })}
      />
    </OpeningWith>
  );
}

const STAGE_ICONS: Record<AnalysisRunStage['id'], React.ReactNode> = {
  evidence: <ScanSearch size={20} aria-hidden={true} />,
  narrative: <PencilLine size={20} aria-hidden={true} />,
  sign: <ShieldCheck size={20} aria-hidden={true} />,
};

/** The opening card while an analysis of this page runs: its stages as the run reports them, and the way to stop it. */
function RunningCard({ tile, run }: { tile: ProgramTile; run: Extract<ProgramRun, { phase: 'running' }> }) {
  const live = [...run.stages].reverse().find((s) => s.status === 'done');
  return (
    <OpeningWith
      level={2}
      data-ws-running={tile.id}
      eyebrow={wt('ws.run.eyebrow')}
      title={wt('ws.run.title')}
      lead={
        <p>
          {wsRunLead(tile.title, linesOf(tile))} {wt('ws.run.stay')}
        </p>
      }
      actions={
        <UiButton onClick={run.onCancel} data-cc-run-cancel="">
          {wt('ws.run.cancel')}
        </UiButton>
      }
    >
      <Progress
        title={wt('ws.run.where')}
        steps={
          run.stages.length === 0
            ? [{ key: 'start', icon: <LoaderCircle size={20} aria-hidden={true} />, title: run.scope ?? t('state.loading'), state: 'now' }]
            : run.stages.map((s) => ({
                key: s.id,
                icon: s.status === 'done' ? <Check size={20} aria-hidden={true} /> : s.status === 'running' ? <LoaderCircle size={20} aria-hidden={true} /> : STAGE_ICONS[s.id],
                title: s.label,
                text: s.result,
                state: s.status === 'done' ? 'done' : s.status === 'running' ? 'now' : 'todo',
              }))
        }
        // §2.8: a cancel that does not say what it cannot reach is a claim.
        note={t('run.cancelReach')}
      />
      <span aria-live="polite" data-cc-run-live="" className="sr-only">
        {live ? [live.label, live.result].filter(Boolean).join(': ') : (run.scope ?? '')}
      </span>
    </OpeningWith>
  );
}

/* ------------------------------------------------------------------ the page */

export default function WorkspaceTiles(props: WorkspaceTilesProps) {
  const { profile, tiles, shown, query, onQuery, mode, runOf, onRun, actionsFor, inShortFor, shared, unreadable } = props;
  const router = useRouter();
  const [redesignOpen, setRedesignOpen] = useState(false);
  const counts = useMemo(() => tileCounts(tiles), [tiles]);
  const { next, alsoWaiting } = useMemo(() => nextStepOf(tiles), [tiles]);
  const running = tiles.map((tile) => ({ tile, run: runOf(tile.id) })).find((x) => x.run?.phase === 'running');
  const stopped = tiles.flatMap((tile) => {
    const run = runOf(tile.id);
    return run?.phase === 'failed' ? [{ tile, run }] : [];
  });
  const runs = runsLeftLabel(profile);

  // "Re-design a program": the one program a re-design waits on opens directly; with several, or none, a dialog names
  // them (or says to analyze first). Filtering the list silently looked like nothing happened (owner 27.11.2026).
  const redesignChoice = useMemo(() => redesignPress(tiles), [tiles]);
  const redesignCandidates = redesignChoice.kind === 'choose' ? redesignChoice.tiles : [redesignChoice.tile];
  const redesignProgram = () => {
    if (redesignChoice.kind === 'open') {
      router.push(redesignHref(redesignChoice.tile));
      return;
    }
    setRedesignOpen(true);
  };

  const menuOf = (tile: ProgramTile) => {
    const actions = actionsFor(tile);
    return actions && runOf(tile.id)?.phase !== 'running' ? <WorkspaceRowActions id={tile.id} name={tile.projectName} handlers={actions} /> : undefined;
  };
  const exampleMark = (tile: ProgramTile) => (tile.example ? <Pill>{wt('ws.tile.example')}</Pill> : null);
  const actionOf = (tile: ProgramTile) => {
    const run = runOf(tile.id);
    if (run?.phase !== 'running') return <NextButton tile={tile} onRun={onRun(tile)} />;
    // The first running analysis is stopped in the opening card; another one at the same time in its own row.
    return tile.id === running?.tile.id ? null : (
      <UiButton onClick={run.onCancel} aria-label={`${wt('ws.run.cancel')}: ${tile.projectName}`} data-tile-run-cancel={tile.id}>
        {wt('ws.run.cancel')}
      </UiButton>
    );
  };
  const rows = props.rowsOpen ? shown : shown.slice(0, props.firstRows);
  const controls = tiles.length >= COUNTS_FROM;

  return (
    <Page data-workspace-tiles="">
      <PageTop
        title={t('workspace.title')}
        sub={wsWelcomeBack(profile?.firstName)}
        actions={
          <>
            {/* Without the list nobody can say which program: the dialog would name none that exists. */}
            {unreadable && tiles.length === 0 ? null : (
              <UiButton
                variant="secondary"
                icon={<PenTool size={20} aria-hidden={true} />}
                onClick={redesignProgram}
                data-ws-redesign-program=""
              >
                {wt('ws.redesignProgram')}
              </UiButton>
            )}
            <UiButton variant="primary" href={ADD_PROGRAM_HREF} icon={<Plus size={20} aria-hidden={true} />} data-ws-analyse-another="">
              {wt('ws.analyseAnother')}
            </UiButton>
          </>
        }
      />

      {props.notices}
      {unreadable ? (
        <Strip
          tone="error"
          announce
          title={wt('ws.unreadable.title')}
          actions={
            <UiButton onClick={props.onReload} icon={<RotateCw size={18} aria-hidden={true} />} data-ws-reload="">
              {wt('ws.unreadable.reload')}
            </UiButton>
          }
        >
          {wt('ws.unreadable.body')}
        </Strip>
      ) : null}
      {stopped.map(({ tile, run }) => (
        <Strip
          key={tile.id}
          tone="warning"
          announce
          data-ws-stopped={tile.id}
          title={wsRunStopped(tile.title)}
          actions={
            <>
              <UiButton onClick={run.onWithoutModel} data-workspace-without-model={tile.id}>
                {wt('ws.run.noModel')}
              </UiButton>
              <UiButton variant="primary" onClick={run.onRetry} data-workspace-retry={tile.id}>
                {wt('ws.run.retry')}
              </UiButton>
            </>
          }
        >
          {run.message}
        </Strip>
      ))}

      {running && running.run?.phase === 'running' ? (
        <RunningCard tile={running.tile} run={running.run} />
      ) : next ? (
        <ContinueCard next={next} alsoWaiting={alsoWaiting} inShort={inShortFor(next.tile.id)} onRun={onRun(next.tile)} />
      ) : null}

      {unreadable && tiles.length === 0 ? null : (
        <Section id="programs" title={wt('ws.yourPrograms')} sub={wsAllSub(counts.changedThisWeek)} data-workspace-projects="">
          {controls ? (
            <CountFilter<TileFilter>
              label={wt('ws.showOnly')}
              dataName="kpi"
              value={query.count}
              onChange={(count) => onQuery({ count: count === query.count ? 'all' : count })}
              options={[
                { value: 'all', count: counts.all, label: wt('ws.kpi.all') },
                { value: 'analysed', count: counts.analysed, label: wt('ws.kpi.analysed') },
                { value: 'redesign', count: counts.redesign, label: wt('ws.kpi.redesign') },
                { value: 'delivered', count: counts.delivered, label: wt('ws.kpi.delivered') },
                { value: 'attention', count: counts.attention, label: wt('ws.kpi.attention') },
              ]}
            />
          ) : null}
          {/* The switch stands at every width: on a phone the list is the default (Q12, `lib/workspace-prefs.ts`), and
              the cards chosen there need their way back as much as a list chosen in a wider window does. */}
          <FilterRow data-ws-mode-switch="">
            <Segmented<WorkspaceMode>
              label={wt('ws.showAs')}
              value={mode}
              onChange={props.onMode}
              dataName="mode"
              options={[
                { value: 'tiles', label: wt('ws.tiles') },
                { value: 'list', label: wt('ws.list') },
              ]}
            />
            {mode === 'list' ? props.listControls : null}
            {controls ? (
              <>
                <SearchField label={wt('ws.find')} value={query.search} onChange={(search) => onQuery({ search })} data-ws-search="" />
                <SelectField<ScoreBand>
                  label={wt('ws.scoreFilter')}
                  value={query.score}
                  onChange={(score) => onQuery({ score })}
                  options={[
                    { value: 'any', label: wt('ws.scoreAny') },
                    { value: 'low', label: wt('ws.scoreLow') },
                    { value: 'high', label: wt('ws.scoreHigh') },
                  ]}
                  data-ws-score=""
                />
                <SelectField<TileSort>
                  label={wt('ws.sortBy')}
                  value={query.sort}
                  onChange={(sort) => onQuery({ sort })}
                  options={[
                    { value: 'last-change', label: wt('ws.sortChanged') },
                    { value: 'name', label: wt('ws.sortName') },
                  ]}
                  data-ws-sort=""
                />
              </>
            ) : null}
          </FilterRow>

          {shown.length === 0 && tiles.length > 0 ? (
            <NoneFits
              title={wt('ws.noneFits')}
              action={
                <UiButton onClick={props.onShowAll} data-ws-show-all="">
                  {wt('ws.showAll')}
                </UiButton>
              }
            />
          ) : mode === 'list' ? (
            <ProgramTable
              label={wt('ws.yourPrograms')}
              columns={{
                program: wt('ws.colProgram'),
                score: wt('ws.colScore'),
                decision: wt('ws.colDecision'),
                stands: wt('ws.colStands'),
                changed: wt('ws.colChanged'),
                actions: wt('homeList.colActions'),
              }}
              rows={rows.map((tile) => ({
                id: tile.id,
                name: <TitleLink tile={tile} />,
                code: [tile.titleIsProcess ? tile.projectName : null, tile.objectName].filter(Boolean).join(' · ') || null,
                tags: exampleMark(tile),
                score: tile.score,
                scoreText: tile.score === null ? wt('ws.scorePending') : wsScore(tile.score),
                decision: decisionText(tile),
                stands: runOf(tile.id) ? (
                  <RunNote run={runOf(tile.id)} />
                ) : (
                  <>
                    <AnalyzeStand tile={tile} />
                    <RedesignStand tile={tile} />
                  </>
                ),
                action: actionOf(tile),
                changed: formatTextDate(tile.lastChange) ?? wt('homeList.noDate'),
                menu: menuOf(tile),
                note: props.rowNote?.(tile),
              }))}
              more={
                shown.length > props.firstRows ? (
                  <>
                    <span data-workspace-showing="">{showingRowsLabel(rows.length, shown.length)}</span>
                    <UiButton onClick={() => props.onRowsOpen(!props.rowsOpen)} data-workspace-show-all="">
                      {props.rowsOpen ? showFirstLabel(props.firstRows) : showAllLabel(shown.length)}
                    </UiButton>
                  </>
                ) : null
              }
            />
          ) : (
            <ProgramCards data-ws-tiles="">
              {shown.map((tile) => (
                <ProgramCardView
                  key={tile.id}
                  card={{
                    id: tile.id,
                    picture: <MapThumb thumb={tile.thumb} objectName={tile.objectName ?? tile.title} steps={tile.steps} />,
                    title: <TitleLink tile={tile} />,
                    under: tile.titleIsProcess ? tile.projectName : null,
                    code: tile.objectName,
                    meta: (
                      <>
                        <span>{wsSize(linesOf(tile), tile.steps)}</span>
                        {exampleMark(tile)}
                      </>
                    ),
                    menu: menuOf(tile),
                    facts: [
                      { key: 'score', label: wt('ws.fact.score'), value: tile.score === null ? wt('ws.fact.pending') : wsScore(tile.score) },
                      { key: 'decision', label: wt('ws.colDecision'), value: decisionText(tile) },
                    ],
                    stands: [
                      { key: 'analyse', label: wt('ws.tile.analyse'), stand: runOf(tile.id) ? <RunNote run={runOf(tile.id)} /> : <AnalyzeStand tile={tile} /> },
                      { key: 'redesign', label: wt('ws.tile.redesign'), stand: <RedesignStand tile={tile} /> },
                    ],
                    action: actionOf(tile),
                  }}
                />
              ))}
              {shown.length === tiles.length ? (
                <AddCard
                  data-start-tile=""
                  icon={<Plus size={24} aria-hidden={true} />}
                  title={wt('ws.add.title')}
                  text={wsAddText(exampleCount(), runs)}
                  action={
                    <UiButton href={ADD_PROGRAM_HREF} iconEnd={<ArrowRight size={18} aria-hidden={true} />}>
                      {wt('ws.add.do')}
                    </UiButton>
                  }
                />
              ) : null}
            </ProgramCards>
          )}
          {props.truncated}
        </Section>
      )}

      <Section id="shared" title={wt('ws.sharing')} sub={wt('ws.share.lead')} data-ws-sharing-section="">
        <FoldList>
          <Fold title={wsSharedWithMe(shared.length)} data-workspace-shared-with-you="">
            {shared.length === 0 ? (
              <p>{wt('myWorkspace.sharedWithYouEmpty')}</p>
            ) : (
              <>
                <p>{wt('homeList.sharedNote')}</p>
                <PlainRows
                  label={wt('homeList.tabShared')}
                  items={shared.map((row) => ({
                    key: row.id,
                    data: { 'data-workspace-shared-row': row.id },
                    name: (
                      <WordLink href={`/project/${encodeURIComponent(row.id)}`} data-workspace-open={row.id} data-workspace-access="shared">
                        {row.tile.title}
                      </WordLink>
                    ),
                    text: `${row.program ? `${row.program}, ` : ''}${wt('homeList.readOnly').toLowerCase()}`,
                    side: row.lastChangeText ?? wt('homeList.noDate'),
                  }))}
                />
              </>
            )}
          </Fold>
          <Fold title={wsInvitationsSent(props.openInvitations)} data-ws-invitations="">
            <p>{wt('homeList.invitesNote')}</p>
            {props.invitations}
          </Fold>
        </FoldList>
      </Section>

      <Closing
        title={wt('ws.closing.title')}
        text={
          <>
            {runs}. {wt('ws.closing.key')} {wt('ws.portfolio')}{' '}
            <WordLink href="/portfolio" data-workspace-portfolio="">
              {wt('portfolio.entry')}
            </WordLink>
          </>
        }
        actions={
          <>
            <UiButton variant="secondary" href={DEMO_ANALYZE_ROUTE} data-home-door="demo">
              {wt('ws.closing.demo')}
            </UiButton>
            <UiButton variant="primary" href={ADD_PROGRAM_HREF} iconEnd={<ArrowRight size={20} aria-hidden={true} />}>
              {wt('ws.analyseAnother')}
            </UiButton>
          </>
        }
      />
      <WorkspaceFoot />

      <CcDialog open={redesignOpen} onClose={() => setRedesignOpen(false)} title={wt('ws.redesignPanel')} data-ws-redesign-panel="">
        {redesignCandidates.length === 0 ? (
          <>
            <p data-ws-redesign-none="">{wt('ws.redesignPanel.none')}</p>
            <UiButton variant="primary" href={ADD_PROGRAM_HREF} data-ws-redesign-analyse="">
              {wt('ws.analyseAnother')}
            </UiButton>
          </>
        ) : (
          <>
            <p>{wt('ws.redesignPanel.lead')}</p>
            <PlainRows
              items={redesignCandidates.map((tile) => ({
                key: tile.id,
                data: { 'data-ws-redesign-candidate': tile.id },
                name: tile.title,
                text: tile.redesign.kind === 'step' ? TOOL_LABEL[tile.redesign.key] : wt('ws.redesignPanel.notStarted'),
                action: (
                  <UiButton href={redesignHref(tile)} label={`${wt('ws.redesignPanel.open')}: ${tile.title}`} data-ws-redesign-open={tile.id}>
                    {wt('ws.redesignPanel.open')}
                  </UiButton>
                ),
              }))}
            />
          </>
        )}
      </CcDialog>
    </Page>
  );
}

/** Who sees the programs, and the legal pages, at the end of both views of My workspace. */
export function WorkspaceFoot() {
  return (
    <FootNotes
      items={[
        wt('ws.foot.private'),
        <WordLink key="p" href="/datenschutz">{wt('ws.foot.privacy')}</WordLink>,
        <WordLink key="t" href="/terms">{wt('ws.foot.terms')}</WordLink>,
        <WordLink key="l" href="/impressum">{wt('ws.foot.legal')}</WordLink>,
      ]}
    />
  );
}
