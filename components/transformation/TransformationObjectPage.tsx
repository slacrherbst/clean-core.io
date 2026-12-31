'use client';

import React, { useMemo, useState } from 'react';
import { AppWindow, Blocks, CircleHelp, Code2, Database, FileCode2, FlaskConical, Hand, KeyRound, ListChecks, MonitorCheck, MonitorX, PencilLine, Plug, Save, ScanSearch, Server, SpellCheck, Webhook, Workflow, Box } from 'lucide-react';
import {
  ActionNote,
  Actions,
  AskList,
  ChipButton,
  Closing,
  CodeCompare,
  Fold,
  FoldList,
  FoldTable,
  FootNotes,
  GroupedPickList,
  Honest,
  WordLink,
  LineList,
  Opening,
  PartChain,
  Pill,
  Section,
  SectionRows,
  StageStrip,
  StepPicture,
  TalkCards,
  TextButton,
  UiButton,
  WithLines,
  type Fact,
  type PillTone,
} from '@/components/ui393';
import { readProgram } from '@/components/testing/program-reading';
import { successorSourceNote } from '@/lib/successor-source';
import { tokenizeAbapLine } from '@/lib/process-map';
import type { EvidenceFinding } from '@/lib/abap/evidence-model';
import type { CoverageReport } from '@/lib/abap/coverage';
import { checksTable, readinessFailures, type CheckOutcome, type CheckRow, type ChecksTable as ChecksTableModel } from '@/lib/transformation/checks-table';
import { traceOfFiles } from '@/lib/transformation/trace-view';
import {
  codeGeneratedStep,
  formatBytes,
  functionLines,
  functionsByObject,
  notGeneratedReasons,
  objectFlow,
  openItems,
  packageGroups,
  releasedTargets,
  sourceExcerpt,
  traceRows,
  transformationFigures,
  transformationFlow,
  type GeneratedFile,
  type OpenItemAction,
  type PackageFunction,
  type ProjectTrack,
} from '@/lib/transformation-view';
import { routineNamer } from '@/lib/routine-names';
import { connectionsToLink, draftLines, screenDifferences, screenOpen, screenParts, screenRoutines, type Difference, type PartKey } from '@/lib/transformation-screen';
import TransformationFlowChart from './TransformationFlow';
import CodeDrawer, { type CodeDrawerContent } from './CodeDrawer';

/**
 * The Transformation tool (3.9.3, `scratch/mockup-tools/transformation.html`), one page for every reader: how far the
 * draft is, its parts from left to right, one routine at a time with the old lines beside the new ones, what the draft
 * does differently on purpose, what was checked and what was not, and what is still open. The findings one by one, the
 * files and how the draft was made are one click away, for developers.
 *
 * Shared by a real project (`app/(app)/project/[projectId]/transformation`) and the demo
 * (`components/demo/DemoWorkspace.tsx`). The demo passes `files={null}`: it calls no model, so the parts and the
 * routines stand as a plan, the old side real and the new side empty. Generated code is a draft on every line of this
 * page: a check here is never called an activation, and nothing here says the code is tested.
 *
 * Every figure comes from `lib/transformation-screen.ts`, `lib/transformation-view.ts` and
 * `lib/transformation/checks-table.ts`, which count what the engine, the stored package and its record hold.
 */

export interface TransformationObjectPageProps {
  /** In front of the question: the demo's mark. */
  eyebrow?: string;
  findings: readonly EvidenceFinding[];
  coverage: CoverageReport | null;
  track: ProjectTrack;
  /** "Node.js (TypeScript)" or "ABAP Cloud (RAP)": the track's words. */
  codeKind: string;
  /** The stored package, or null where no model can have run (the demo). */
  files: readonly GeneratedFile[] | null;
  /** The program's technical name, for the question "What became of …?". */
  program?: string | null;
  /** The original source: the old side of every routine. */
  legacySource?: string | null;
  /** The engine of the signed run, for the routines of the old program. */
  engineVersion?: string | null;
  /** Opens the personal checklist (the grounding audit); absent in the demo. */
  onOpenAudit?: () => void;
  /** The checks of the stored package (`checksTable`); null in the demo. */
  checks?: ChecksTableModel | null;
  /** Rules without a decision (the trace's `openRules`), for "Still open". */
  openRules?: readonly string[] | null;
  /** Where "Still open"'s actions lead; absent: no links (the item says where instead). */
  hrefOf?: ((action: OpenItemAction) => string) | null;
  /** The next step while there is no usable draft: write it. Stands in the opening card. */
  action?: React.ReactNode;
  /** No solution design is on record: the draft cannot be written yet, and the opening card says so. */
  designMissing?: boolean;
  actionNote?: React.ReactNode;
  /** Writing the draft again, where one is on record: in the developers' part. */
  again?: React.ReactNode;
  /** The code is being written now: functions written so far, of how many (null before the scaffold). */
  generation?: { written: number | null; total: number | null; remaining?: string | null } | null;
  /** Buttons above the files: all code side by side, download. */
  packageActions?: React.ReactNode;
  /** Said where the files would stand when nothing is written. */
  emptyPackage?: React.ReactNode;
  /** The generation's own screen, right under the opening card while the code is written. */
  running?: React.ReactNode;
  /** The lists behind a failed check (the hard-coded values, the code lints, file by file). */
  checkDetails?: React.ReactNode;
  /** What the stored package was built on, drawn by the page. */
  builtOn?: React.ReactNode;
  /** What the draft is a conversion of, and the contract it follows: at the foot of the page, never folded. */
  about?: readonly React.ReactNode[];
  /** The Transformation phase as the tool bar reads it (`workflowSteps`): the first station ticks only when it is done. */
  codePhase?: { state: string; badge: string; detail: string } | null;
  /** The closing card. */
  closing: { title: string; text: string; actions: React.ReactNode };
}

type PageState = 'demo' | 'running' | 'none' | 'stored';

const PART_ICONS: Readonly<Record<PartKey, React.ReactNode>> = {
  page: <AppWindow size={20} aria-hidden={true} />,
  service: <Webhook size={20} aria-hidden={true} />,
  object: <Box size={20} aria-hidden={true} />,
  rules: <Workflow size={20} aria-hidden={true} />,
  connector: <Plug size={20} aria-hidden={true} />,
  sap: <Database size={20} aria-hidden={true} />,
  tests: <FlaskConical size={20} aria-hidden={true} />,
};

const DIFFERENCE_PICTURES: Readonly<Record<Difference['key'], React.ReactNode>> = {
  direct: (
    <StepPicture
      nodes={[
        { icon: <Workflow />, label: 'rules' },
        { icon: <Plug />, label: 'connector', tone: 'strong' },
        { icon: <Database />, label: 'SAP', tone: 'muted' },
      ]}
    />
  ),
  commit: (
    <StepPicture
      nodes={[
        { icon: <Save />, label: '', tone: 'muted' },
        { icon: <Save />, label: '', tone: 'muted' },
        { icon: <Save />, label: 'once, at the end', tone: 'strong' },
      ]}
      links={['dashed', 'dashed']}
    />
  ),
  screen: (
    <StepPicture
      nodes={[
        { icon: <AppWindow />, label: 'screen', tone: 'muted' },
        { icon: <Hand />, label: 'a decision', tone: 'strong' },
      ]}
      links={['dashed']}
    />
  ),
};

const OUTCOME: Readonly<Record<CheckOutcome, { word: string; tone: PillTone }>> = {
  passed: { word: 'No error here', tone: 'proven' },
  failed: { word: 'Check failed', tone: 'error' },
  'not-run': { word: 'Not checked', tone: 'neutral' },
  running: { word: 'Running', tone: 'info' },
  waiting: { word: 'After the last routine', tone: 'neutral' },
  nothing: { word: 'Nothing to check yet', tone: 'neutral' },
  checklist: { word: 'Yours to tick', tone: 'neutral' },
};

const CHECK_ICONS: Readonly<Record<string, React.ReactNode>> = {
  abaplint: <ScanSearch size={20} aria-hidden={true} />,
  tsc: <ScanSearch size={20} aria-hidden={true} />,
  written: <PencilLine size={20} aria-hidden={true} />,
  activation: <MonitorCheck size={20} aria-hidden={true} />,
  'abap-unit': <FlaskConical size={20} aria-hidden={true} />,
  run: <Server size={20} aria-hidden={true} />,
  hand: <Hand size={20} aria-hidden={true} />,
};

/** The checks in plain words. A check on this site is never called an activation. */
const CHECK_TITLES: Readonly<Record<string, string>> = {
  abaplint: 'Syntax for ABAP Cloud',
  tsc: 'Types of the code',
  cds: 'Data model',
  guards: 'Frame kept',
  written: 'Every routine written',
  lints: 'Known weak patterns',
  literals: 'Fixed numbers in the rules',
  'engine-lint': 'Rules for each routine',
  'engine-formats': 'File format',
  'engine-original': 'Nothing left out',
  'engine-cases': 'Values of the old program',
  'engine-probes': 'Known mistakes',
  'abap-unit': 'The test cases',
  hand: 'Places a person should read',
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const plainDash = (s: string) => s.replace(/\s+[—–]\s+/g, ': ');
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const word = (n: number) => WORDS[n] ?? String(n);

/** Who wrote a function's body, in a word. */
function author(fn: PackageFunction): { text: string; tone: PillTone } {
  if (fn.owner === 'engine') return { text: 'Fixed frame', tone: 'neutral' };
  if (fn.filledBy === 'not-filled') return { text: 'Not written', tone: 'warning' };
  if (fn.filledBy === 'empty') return { text: 'Left empty', tone: 'warning' };
  return { text: fn.filledBy && fn.filledBy !== 'model' ? 'AI draft, repaired' : 'AI draft', tone: 'draft' };
}

export default function TransformationObjectPage(p: TransformationObjectPageProps) {
  const { findings, coverage, track, codeKind, files, legacySource, openRules, hrefOf, generation, codePhase } = p;
  const [drawer, setDrawer] = useState<CodeDrawerContent | null>(null);
  const [part, setPart] = useState<PartKey>('rules');
  const [routine, setRoutine] = useState<string | null>(null);

  const figures = useMemo(() => transformationFigures(findings), [findings]);
  const released = useMemo(() => releasedTargets(findings, track), [findings, track]);
  const flow = useMemo(() => transformationFlow(findings, track), [findings, track]);
  // While the code is written the stored package (if any) is about to be replaced: nothing is read from it.
  const shown = generation ? null : files;
  const trace = useMemo(() => (shown && shown.length > 0 ? traceOfFiles(shown) : null), [shown]);
  const objects = useMemo(() => (shown && trace ? objectFlow(findings, track, trace, shown) : null), [findings, track, trace, shown]);
  const rows = useMemo(() => traceRows(findings, track, trace), [findings, track, trace]);
  const reasons = useMemo(() => notGeneratedReasons(findings, coverage), [findings, coverage]);
  const items = useMemo(() => openItems(findings, coverage, track, openRules ?? trace?.openRules ?? null), [findings, coverage, track, openRules, trace]);
  const groups = useMemo(() => packageGroups(shown ?? []), [shown]);
  const fnsByObject = useMemo(() => functionsByObject(trace), [trace]);
  const program = useMemo(() => readProgram(legacySource, p.engineVersion), [legacySource, p.engineVersion]);
  const parts = useMemo(() => screenParts({ track, files: shown, trace, findings, routines: program?.bands ?? [] }), [track, shown, trace, findings, program]);
  const nameOf = useMemo(() => routineNamer(legacySource ?? '', p.engineVersion), [legacySource, p.engineVersion]);
  const routines = useMemo(() => screenRoutines({ files: shown, trace, rows, routines: program?.bands ?? [], totalLines: program?.lines ?? 0, nameOf }), [shown, trace, rows, program, nameOf]);
  const differences = useMemo(() => screenDifferences(findings, track), [findings, track]);
  const open = useMemo(() => screenOpen({ files: shown, trace, items, track, nameOf }), [shown, trace, items, track, nameOf]);

  // Engine-led: the engine built the frame, the model wrote function bodies into it.
  const engineLed = groups.some((g) => g.author !== 'whole-model');
  const generated = shown !== null && shown.length > 0;
  const state: PageState = files === null ? 'demo' : generation ? 'running' : generated ? 'stored' : 'none';
  const abap = track === 'in-app';
  const name = p.program?.trim() || 'the program';
  const checks = p.checks ?? checksTable({ state: 'none', abap, record: null, lints: 0, lintLine: '', literals: 0, handTotal: 0, handOpen: 0 });
  const { hard, soft } = readinessFailures(p.checks);
  const notReady = state === 'stored' && (hard.length > 0 || codePhase?.state === 'partial');
  const written = routines.filter((r) => r.state === 'draft').length;
  const links = connectionsToLink(shown ?? [], track);
  const place = abap ? 'ABAP Cloud, SAP’s way for upgrade-safe extensions' : 'SAP BTP, beside your SAP system';
  const failures = (list: CheckRow[]) => list.map((r) => r.failure ?? r.check.toLowerCase()).join(', ');
  const targetLine = released.findings > 0 ? `${released.released} of ${plural(released.findings, 'finding')} ${released.released === 1 ? 'has' : 'have'} a released target${released.open > 0 ? `, ${released.open} need a decision` : ''}.` : 'The analysis found nothing that has to change.';

  const say: Record<PageState | 'not-ready', { title: string; lead: string }> = {
    demo: { title: 'The plan is ready. The demo writes no code.', lead: `In a real project a language model writes ${name} anew for ${place}, routine by routine, inside a fixed frame. ${targetLine}` },
    none: p.designMissing
      ? { title: 'The new code is not written yet.', lead: `The design comes first: the draft of ${name} for ${place} is written from it. ${targetLine}` }
      : { title: 'The new code is not written yet.', lead: `The plan is ready: ${name} is written anew for ${place}, as a draft. ${targetLine}${released.open > 0 ? ' You can write the draft before deciding; these stay marked open.' : ''}` },
    running: {
      title: 'The draft is being written.',
      lead: `${generation?.total ? `${generation.written ?? 0} of ${plural(generation.total, 'routine')} done. ` : ''}The fixed frame comes first, then the text of each routine. Every text is checked against the frame before it is kept.${generation?.remaining ? ` ${cap(generation.remaining)}.` : ''}`,
    },
    stored: {
      title: 'The new code is a first draft.',
      lead: `${trace && routines.length > 0 ? `${written} of ${plural(routines.length, 'routine')} ${written === 1 ? 'is' : 'are'} written anew for ${place}.` : `${name} is written anew for ${place}, in ${plural(shown?.length ?? 0, 'file')}.`} ${soft.length > 0 ? `One thing to correct first: ${failures(soft)}. ` : ''}It has never run: ${links > 0 ? 'your developers still have to link it to your SAP system.' : abap ? 'only your SAP system can activate it.' : 'it starts only in your own environment.'}`,
    },
    'not-ready': { title: 'The draft is written, but it is not ready.', lead: `${cap(failures(hard.length > 0 ? hard : soft) || (codePhase?.badge ?? 'a check failed'))}. ${plainDash(targetLine)} Writing it again replaces the stored draft only when the new one is stored.` },
  };
  const now = say[notReady ? 'not-ready' : state];

  const first = checks.rows.find((r) => r.key === 'abaplint' || r.key === 'tsc');
  const facts: Fact[] = [
    state === 'stored'
      ? trace && routines.length > 0
        ? { icon: <FileCode2 size={20} aria-hidden={true} />, title: `${written} of ${plural(routines.length, 'routine')} have a draft`, text: written < routines.length ? `${plural(routines.length - written, 'routine')} left empty.` : 'Written by a language model.' }
        : { icon: <FileCode2 size={20} aria-hidden={true} />, title: `${plural(shown?.length ?? 0, 'file')} written`, text: 'By a language model, in one go.' }
      : { icon: <FileCode2 size={20} aria-hidden={true} />, title: state === 'running' ? 'Nothing is stored yet' : 'No draft yet', text: state === 'running' ? 'The draft is kept when the last check has run.' : `${plural(routines.length, 'routine')} of the old program to write.` },
    state === 'stored'
      ? {
          icon: <SpellCheck size={20} aria-hidden={true} />,
          title: checks.failed > 0 ? `${plural(checks.failed, 'check')} failed here` : first?.outcome === 'passed' ? (abap ? 'No syntax error found here' : 'No type error found here') : `${plural(checks.passed, 'check')} passed here`,
          text: 'Checked on this site, not in an SAP system.',
        }
      : { icon: <SpellCheck size={20} aria-hidden={true} />, title: 'Nothing to check yet', text: 'The checks read the draft.' },
    links > 0
      ? { icon: <Plug size={20} aria-hidden={true} />, title: `${plural(links, 'connection')} to SAP not linked`, text: 'Until they are, each one stops with a message.' }
      : { icon: <Plug size={20} aria-hidden={true} />, title: `${plural(released.open, 'finding')} without a target`, text: released.open > 0 ? 'Each one needs a decision.' : 'Every finding has one.' },
    { icon: <MonitorX size={20} aria-hidden={true} />, title: abap ? 'Never started in SAP' : 'Never started against your SAP system', text: abap ? 'No test has run. Only your system can do that.' : 'Checks here use stand-ins for SAP. Only your own environment can do that.' },
  ];

  const step = codeGeneratedStep({ generated, packageNote: engineLed ? 'By a language model, inside a fixed frame' : 'By a language model', emptyNote: files === null ? 'Not in the demo.' : 'Not yet.', phase: codePhase ?? null });

  const picked = parts.find((x) => x.key === part) ?? parts[0];
  const chain = parts.filter((x) => x.key !== 'tests');
  const beside = parts.find((x) => x.key === 'tests')!;
  const toChain = (x: (typeof parts)[number]) => ({ key: x.key, icon: PART_ICONS[x.key], title: x.title, sub: x.sub, none: x.none });

  const at = routines.find((r) => r.key === routine) ?? routines.find((r) => r.state === 'draft') ?? routines[0];
  const oldLines = useMemo(() => {
    if (!at || !legacySource) return [];
    const marked = new Set(rows.flatMap((r) => r.lines));
    return sourceExcerpt(legacySource, at.ranges)
      .filter((l): l is { number: number; text: string } => l !== null)
      .map((l) => ({ number: l.number, tokens: tokenizeAbapLine(l.text), ...(marked.has(l.number) ? { highlighted: true } : {}) }));
  }, [at, legacySource, rows]);
  const newLines = useMemo(() => (at ? draftLines(shown, at, !engineLed).map((l) => ({ number: l.number, tokens: tokenizeAbapLine(l.text), ...(/@cc-(open|decision|omitted)\b/.test(l.text) ? { highlighted: true } : {}) })) : []), [at, shown, engineLed]);
  const rangeWords = at ? at.ranges.map((r) => (r.lineStart === r.lineEnd ? `${r.lineStart}` : `${r.lineStart}–${r.lineEnd}`)).join(', ') : '';

  const groupLabel = (path: string) => groups.find((g) => g.files.some((f) => f.path === path))?.name ?? path;
  /** Opens one function of the package in the drawer: the old ABAP beside it, every new line marked with its author. */
  const openFunction = (fn: PackageFunction) => {
    const file = files?.find((f) => f.path === fn.file);
    if (!file) return;
    const lines = functionLines(file.content, { name: fn.name, unitId: fn.unitId }, !engineLed);
    const tfn = trace?.functions.find((f) => f.name === fn.name && f.file === fn.file);
    const carried = rows.find((r) => r.where?.fn === fn.name && r.where.file === fn.file);
    setDrawer({
      title: fn.name,
      oldHead: legacySource && tfn && tfn.abap.length > 0 ? `${name} · ABAP · ${fn.abap}` : null,
      oldLines: legacySource && tfn ? sourceExcerpt(legacySource, tfn.abap) : [],
      newHead: `${groupLabel(fn.file)} · ${codeKind}`,
      newLines: lines ?? [],
      trail: [
        ...(carried ? [`Finding · ${carried.title}`, `Target · ${carried.target.label}`] : []),
        `${groupLabel(fn.file)} · ${fn.name}`,
        ...(fn.rules.length > 0 ? [`Rule ${fn.rules.join(' · ')}`] : []),
      ],
      empty: fn.filledBy === 'not-filled' ? 'not written' : fn.filledBy === 'empty' ? 'left empty' : null,
      wholeModel: !engineLed,
    });
  };

  const yours = (r: CheckRow) => /^Your /.test(r.who);
  /** An empty routine is a gap in the draft, not a mistake in its text. */
  const leftEmpty = (r: CheckRow) => r.key === 'written' && r.outcome === 'failed';
  const checkRow = (r: CheckRow) => ({
    key: r.key,
    'data-check-row': r.key,
    'data-check-outcome': r.outcome,
    icon: CHECK_ICONS[r.key] ?? <ListChecks size={20} aria-hidden={true} />,
    title: <b>{CHECK_TITLES[r.key] ?? plainDash(r.check)}</b>,
    sub: yours(r) ? undefined : `${r.who}`,
    cells: [
      <React.Fragment key="s">
        {plainDash(r.says)}{' '}
        {r.key === 'hand' && p.onOpenAudit ? (
          <TextButton onClick={p.onOpenAudit} data-open-checklist="">
            Open the list
          </TextButton>
        ) : null}
      </React.Fragment>,
      <Pill key="o" tone={leftEmpty(r) ? 'warning' : OUTCOME[r.outcome].tone}>
        {leftEmpty(r) ? 'Some are empty' : OUTCOME[r.outcome].word}
      </Pill>,
    ],
  });
  const byHand = checks.rows.filter((r) => r.outcome === 'checklist' || (r.outcome === 'not-run' && !yours(r)));
  const here = checks.rows.filter((r) => !yours(r) && !byHand.includes(r));
  const inSap = checks.rows.filter(yours);

  const openRow = (r: (typeof rows)[number]) => ({
    key: r.id,
    'data-trace-row': r.id,
    'data-trace-open': r.open ? '' : undefined,
    cells: [
      <React.Fragment key="f">
        {plainDash(r.title)}
        {r.object ? <small>{r.object}</small> : null}
      </React.Fragment>,
      <WithLines key="l" text={plural(r.lines.length, 'place')} lines={r.lines.slice(0, 4).map((n) => ({ lineStart: n, lineEnd: n }))} />,
      <span key="t" data-finding-target={r.target.kind}>
        {r.target.label}
        <small>{r.target.kind === 'successor' ? successorSourceNote(r.target.successorConfidence) : r.target.kind === 'route' ? 'the way chosen for this project' : 'not determined'}</small>
      </span>,
      state === 'demo' ? (
        'none in a demo'
      ) : r.where ? (
        <React.Fragment key="w">
          {r.where.object}
          <small>{r.where.fn}</small>
        </React.Fragment>
      ) : generated ? (
        trace ? (
          'not in the draft'
        ) : (
          'not recorded'
        )
      ) : (
        'nothing written yet'
      ),
    ],
  });
  const settled = rows.filter((r) => !r.open);
  const unsettled = rows.filter((r) => r.open);

  return (
    <div data-transformation-object-page="" data-transformation-state={notReady ? 'not-ready' : state}>
      <Opening
        data-transformation-opening=""
        eyebrow={<span data-transformation-question="">{p.eyebrow ?? `What became of ${name}?`}</span>}
        title={now.title}
        lead={now.lead}
        actions={
          <>
            {state === 'stored' && !notReady ? (
              <UiButton variant="primary" icon={<Blocks size={20} aria-hidden={true} />} jump="tf-parts">
                See what was written
              </UiButton>
            ) : (
              p.action
            )}
            <UiButton variant="secondary" icon={<CircleHelp size={20} aria-hidden={true} />} jump="tf-open">
              What is still open?
            </UiButton>
            {p.actionNote ? <ActionNote>{p.actionNote}</ActionNote> : null}
          </>
        }
        factsTitle="Where the code stands"
        facts={facts}
        linked
      />
      <StageStrip
          data-code-status=""
          label="How far the draft is"
          items={[
            { icon: <PencilLine size={20} aria-hidden={true} />, title: state === 'running' ? 'Draft being written' : generated && !step.done ? cap(step.text) : 'Draft written', text: state === 'running' ? 'Nothing is stored yet.' : plainDash(step.note), done: step.done },
            { icon: <ScanSearch size={20} aria-hidden={true} />, title: 'Checked on this site', text: state === 'stored' ? `${checks.failed} of ${plural(checks.passed + checks.failed, 'check')} failed.` : 'After the draft is written.', done: state === 'stored' && !!p.checks && checks.failed === 0 },
            { icon: <MonitorCheck size={20} aria-hidden={true} />, title: abap ? 'Activated in SAP' : 'Started in your environment', text: 'Not done. Your developers do this.', done: false },
          ]}
        />

      {p.running}

      <Section
        id="tf-parts"
        title={state === 'stored' ? 'What was written' : 'What will be written'}
        sub={`${abap ? 'A click in the new app' : 'A request to the new service'} runs through these parts, from left to right. Pick one to see what it does and where it comes from.`}
        data-transformation-section="tf-parts"
      >
        <PartChain
          label="The parts of the new code"
          parts={chain.map(toChain)}
          beside={toChain(beside)}
          value={picked.key}
          onPick={(k) => setPart(k as PartKey)}
          cells={[
            { title: 'What it does', body: picked.does, strong: true },
            { title: 'From which old lines', body: picked.from.length > 0 ? <WithLines text="" lines={picked.from} /> : 'It has no old lines: the old program had nothing like it.' },
            {
              title: 'Still open',
              body: (
                <>
                  {picked.open}
                  {picked.name ? <code>{picked.name}</code> : null}
                </>
              ),
            },
          ]}
        />
      </Section>

      <Section
        id="tf-compare"
        data-shot="transformation-compare"
        title="Old and new, side by side"
        sub={state === 'stored' ? 'Pick a routine. Left the old lines, right the draft, above them what it does.' : 'Pick a routine. Left the old lines, above them what has to change. The draft follows on the right.'}
        data-transformation-section="tf-compare"
      >
        {at ? (
          <CodeCompare
            list={
              <GroupedPickList
                label="Routines"
                groups={[{ key: 'all', items: routines.map((r) => ({ key: r.key, title: r.title, end: r.state === 'empty' ? 'empty' : undefined })) }]}
                value={at.key}
                onPick={setRoutine}
              />
            }
            title={at.title}
            mark={at.state === 'draft' ? <Pill tone="draft">Draft</Pill> : at.state === 'empty' ? <Pill tone="warning">Empty</Pill> : <Pill>{at.state === 'unknown' ? 'Not recorded' : 'Not written'}</Pill>}
            words={[
              { title: 'Where it comes from', text: `${plural(at.ranges.reduce((n, r) => n + r.lineEnd - r.lineStart + 1, 0), 'line')} of the old program${at.fn && at.fn.rules.length > 0 ? `, with ${plural(at.fn.rules.length, 'rule')}` : ''}.` },
              { title: state === 'stored' ? 'What is different' : 'What has to change', text: at.different },
            ]}
            before={{ tab: 'Old code', head: `Old code, ${/^\d+$/.test(rangeWords) ? 'line' : 'lines'} ${rangeWords}`, lines: oldLines, empty: 'The old source is not on this project.' }}
            after={{
              tab: 'New draft',
              head: at.state === 'draft' ? 'New draft, by a language model' : 'New draft',
              lines: newLines,
              empty:
                at.state === 'empty'
                  ? 'This routine is empty. The checks kept no text for it.'
                  : at.state === 'unknown'
                    ? 'This draft does not record which new lines come from which old ones. Open all code side by side below.'
                    : state === 'demo'
                      ? 'The demo writes no code, and it never shows made-up code. In your own project the draft stands here.'
                      : state === 'running'
                        ? 'Being written. The draft stands here once it is stored.'
                        : 'Not written yet. The draft stands here once you have it written.',
            }}
          />
        ) : (
          <Honest icon={<Code2 size={24} aria-hidden={true} />} title="The old source is not here" text="Without it nothing can be compared." />
        )}
        {at?.fn || p.packageActions ? (
          <Actions>
            {at?.fn ? (
              <UiButton icon={<Code2 size={20} aria-hidden={true} />} onClick={() => openFunction(at.fn!)} data-open-function-code={at.fn.name}>
                Who wrote which line
              </UiButton>
            ) : null}
            {generated ? p.packageActions : null}
          </Actions>
        ) : null}
      </Section>

      {differences.length > 0 ? (
        <Section
          id="tf-different"
          title={`${word(differences.length)} ${differences.length === 1 ? 'thing' : 'things'} the new code ${state === 'stored' ? (differences.length === 1 ? 'does' : 'does') : 'will do'} differently`}
          sub="On purpose, because the old way is not allowed in a clean SAP core."
          data-transformation-section="tf-different"
        >
          <TalkCards items={differences.map((d) => ({ picture: DIFFERENCE_PICTURES[d.key], title: d.title, text: d.text, lines: d.lines, askLabel: 'New', ask: d.now }))} />
        </Section>
      ) : null}

      <Section id="tf-checks" title={state === 'stored' ? 'What was checked, and what was not' : 'What will be checked, and what cannot be'} sub="A check on this site finds mistakes in the text of the code. It does not prove that the code works." data-transformation-section="tf-checks">
        <div data-checks-table={checks.rows.length}>
          <SectionRows
            label="Checks of the draft"
            head={
              state === 'stored'
                ? {
                    figure: String(checks.failed),
                    of: checks.failed === 1 ? 'check failed' : 'checks failed',
                    title: `of the ${plural(checks.passed + checks.failed, 'check')} that ran on this site.`,
                    text: abap ? 'SAP has not seen the code yet. It can still refuse it.' : 'The service has never been started. It can still fail there.',
                  }
                : undefined
            }
            columns={['Check', 'What it says', 'Result']}
            widths={[1.1, 1.8, 0.6]}
            groups={[
              { key: 'here', title: 'Checked on this site', note: 'Each time the draft is written.', rows: here.map(checkRow) },
              { key: 'hand', title: 'Not read by any check here', note: 'A person has to look at them.', rows: byHand.map(checkRow) },
              { key: 'sap', title: abap ? 'Only your SAP system can do this' : 'Only your own environment can do this', note: 'In a test system, never in the live one.', rows: inSap.map(checkRow) },
            ].filter((g) => g.rows.length > 0)}
          />
        </div>
        {p.checkDetails ? (
          <FoldList>
            <Fold title="What the failed checks found, place by place" open data-check-details="">
              {p.checkDetails}
            </Fold>
          </FoldList>
        ) : null}
      </Section>

      <Section
        id="tf-open"
        title={open.length === 0 ? 'Nothing is open' : `${word(open.length)} ${open.length === 1 ? 'thing is' : 'things are'} still open`}
        sub={
          open.length === 0
            ? 'Every finding has a released target, and every rule has a decision.'
            : generated
              ? 'The draft does these the old way, or not at all, until somebody decides. Each one is marked in the code.'
              : 'The draft would do these the old way, or not at all, until somebody decides. You can have it written before that.'
        }
        data-transformation-section="tf-open"
      >
        {open.length > 0 ? (
          <div data-open-items={open.length}>
            <AskList
              items={open.map((o) => ({
                title: o.title,
                text: (
                  <span data-open-item={o.key}>
                    <WithLines text={o.text} lines={o.lines} />
                  </span>
                ),
                who: {
                  icon: o.key === 'connections' ? <Plug size={20} aria-hidden={true} /> : o.key === 'rules' ? <KeyRound size={20} aria-hidden={true} /> : <CircleHelp size={20} aria-hidden={true} />,
                  title: o.who,
                  text: o.item && hrefOf ? <WordLink href={hrefOf(o.item.action)}>{o.item.actionLabel}</WordLink> : o.where,
                },
              }))}
            />
          </div>
        ) : (
          <Honest icon={<ListChecks size={24} aria-hidden={true} />} title="Nothing waits for a decision" text="The draft still has to be read, linked and tested by people." />
        )}
      </Section>

      <Section id="tf-developers" title="For developers" sub="Every finding, every file, and how the draft was made." data-transformation-section="tf-developers">
        <FoldList>
          <Fold id="tf-flow" title={`${figures.findings === 1 ? 'Where the one finding' : `Where each of the ${figures.findings} findings`} ${state === 'stored' ? 'went' : 'goes'}`} note={figures.places !== figures.findings ? `at ${figures.places} places` : undefined} data-transformation-places={String(figures.places)}>
            <p>Left what the old code does that does not fit a clean core, in the middle its target, on the right the object of the draft that carries it. The width of a band is the number of findings. Choose a target to see its findings.</p>
            <TransformationFlowChart
              flow={flow}
              objects={objects}
              rows={rows}
              findings={figures.findings}
              places={figures.places}
              empty={
                state === 'demo'
                  ? { head: 'WHERE IT WOULD GO', title: 'The demo stops here', sub: 'no model call, so no objects' }
                  : state === 'running'
                    ? { head: 'WHERE IT WILL GO', title: 'Being written', sub: 'the objects follow once the draft is stored' }
                    : generated
                      ? { head: 'WHERE IT IS NOW', title: 'Not recorded', sub: 'this draft carries no trace of its functions' }
                      : { head: 'WHERE IT WILL GO', title: 'No draft yet', sub: 'write it to see the objects' }
              }
            />
            <div id="tf-trace" data-trace-rows={rows.length} className="scroll-mt-32">
              <FoldTable
                label="Finding by finding: old lines, target, new code"
                columns={['Finding', 'Old code', 'Target', 'Where in the draft']}
                widths={[1.5, 1, 1.1, 1.1]}
                groups={[
                  { key: 'open', title: 'Needs a decision', note: 'no released target yet', dot: 'open' as const, open: false, rows: unsettled.map(openRow) },
                  { key: 'settled', title: 'Has a target', note: 'released by SAP, or the way chosen here', dot: 'done' as const, open: false, rows: settled.map(openRow) },
                ].filter((g) => g.rows.length > 0)}
              />
            </div>
          </Fold>
          <Fold id="tf-package" title={generated ? `All ${plural(shown!.length, 'file')} of the draft` : 'The files of the draft'} note={generated ? plural(groups.length, 'object') : 'none yet'}>
            {files === null ? (
              <p data-demo-package="">
                The demo stops where the language model begins. The code comes from a model call against your source, and the demo never fakes it.
              </p>
            ) : state === 'running' ? (
              <p>The frame of every object is fixed. The model fills in the routines. The draft is stored when the last check has run.</p>
            ) : !generated ? (
              p.emptyPackage
            ) : (
              <>
                <p>
                  {engineLed ? 'Clean-Core.io built the frame of every object, and a language model wrote the text of the routines. Open an object for its functions; Code shows the old lines beside the new function.' : 'Written by a language model against the plan.'}{' '}
                  {abap ? 'Not activated and not run here. Testing writes ABAP Unit cases for it, which run only in your own system.' : 'Not started here. Testing runs it against stand-ins for SAP (mocks).'}
                </p>
                <div data-package-files="" data-package-groups={groups.length}>
                  <FoldTable
                    label="The files by object"
                    columns={['Name', 'From the old lines', 'Written by', 'Look at it']}
                    widths={[1.6, 1.1, 0.8, 0.6]}
                    groups={groups.map((g) => {
                      const fns = fnsByObject.get(g.key) ?? [];
                      const needsWork = fns.some((f) => f.filledBy === 'not-filled' || f.filledBy === 'empty');
                      return {
                        key: g.key,
                        title: g.name,
                        note: `${g.kind}, ${plural(g.lines, 'line')}${needsWork ? ', with empty routines' : ''}`,
                        dot: needsWork ? ('open' as const) : undefined,
                        rows: [
                          ...fns.map((fn, i) => ({
                            key: `${fn.file}:${fn.name}:${i}`,
                            'data-package-function': fn.name,
                            cells: [
                              <React.Fragment key="n">
                                {fn.name}
                                {fn.title ? <small>{fn.title}</small> : null}
                              </React.Fragment>,
                              `${fn.abap || 'none'}${fn.rules.length > 0 ? `, ${fn.rules.slice(0, 3).join(', ')}` : ''}`,
                              <Pill key="a" tone={author(fn).tone}>
                                {author(fn).text}
                              </Pill>,
                              <ChipButton key="c" icon={<Code2 size={16} aria-hidden={true} />} onClick={() => openFunction(fn)} data-open-function-code={fn.name}>
                                Code
                              </ChipButton>,
                            ],
                          })),
                          ...g.files.map((c) => ({
                            key: c.path,
                            'data-package-file': c.path,
                            cells: [c.path, c.role, g.author === 'engine' ? 'Clean-Core.io' : g.author === 'model' ? 'frame and draft' : 'a language model', `${plural(c.lines, 'line')}, ${formatBytes(c.bytes)}`],
                          })),
                        ],
                      };
                    })}
                  />
                </div>
              </>
            )}
          </Fold>
          <Fold id="tf-made" title="How the draft was made, and writing it again" data-generate-again="">
            {p.builtOn}
            {p.again ?? (state === 'none' || state === 'demo' ? <p>Nothing is written yet, so there is nothing to write again.</p> : null)}
          </Fold>
          <Fold id="tf-not-carried" title="What is not carried over, and why" note={reasons.length > 0 ? String(reasons.length) : 'nothing'}>
            {reasons.length === 0 ? (
              <p>The analysis names no gap the draft cannot carry over.</p>
            ) : (
              <LineList data-not-generated="" items={reasons.map((r) => ({ key: r.key, text: <WithLines text={plainDash(r.text)} lines={r.lines.map((l) => ({ lineStart: l, lineEnd: l }))} /> }))} />
            )}
          </Fold>
        </FoldList>
      </Section>

      <Closing title={p.closing.title} text={p.closing.text} actions={p.closing.actions} />
      <FootNotes items={[...(p.about ?? []), generated ? 'Draft code. Not activated, not tested, not approved.' : 'Nothing is written, activated or tested yet.', 'Every check here reads the text of the code; none of them runs it.']} />
      <CodeDrawer content={drawer} onClose={() => setDrawer(null)} />
    </div>
  );
}
