'use client';

import React, { useMemo, useState } from 'react';
import { AppWindow, ArrowRight, BadgeCheck, Blocks, Box, CircleHelp, Cloud, Cog, FileCode2, GitFork, Layers, LayoutList, ListChecks, Network, Package, Plug, Puzzle, Route, SlidersHorizontal, Table2, Unplug, Users, Webhook, Workflow } from 'lucide-react';
import { ChipButton, Closing, DefList, Fold, FoldList, FootNotes, GroupedTable, Honest, IconRows, LaneDiagram, LineChip, None, NoteRows, Opening, Pill, Question, Questions, Section, SolutionCards, Columns, TextButton, To, UiButton, Why, jumpTo, WithLines, type LanePart } from '@/components/ui393';
import type { DesignReading, DesignObjectRow } from '@/lib/design-reading';
import { WAY_WORDS, listWords, solutionLines, unreadWords, type ArchitectDecision, type RuleBoard } from '@/lib/design-view';
import { calmText, reasonParts } from '@/lib/design-contract-words';
import { CURATED_SUCCESSOR_STAMP, successorSource, successorSourceNote } from '@/lib/successor-source';
import type { DesignViewContext } from './design-screen';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const upper = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const COMMIT = /^BAPI_TRANSACTION_/;
const at = (n: number) => ({ lineStart: n, lineEnd: n });
const LANES = 6;

/** The parts of the new solution, top to bottom, with the names the generated draft proposes. */
function lanesOf(r: DesignReading, board: RuleBoard, decisions: readonly ArchitectDecision[]) {
  const cap = r.route === 'cap';
  const rap = r.rap;
  const NEW_LEVEL = 'A. No SAP object is called here.';
  const lines = (list: readonly number[]) => ({ lines: list.slice(0, LANES).map(at), moreLines: Math.max(0, list.length - LANES) });
  const part = (id: string, icon: React.ReactNode, name: string, sub: string, uses: string[], detail: Partial<LanePart['detail']> & Pick<LanePart['detail'], 'text' | 'artefact'>): LanePart => ({
    id,
    icon,
    name,
    code: /^[a-z_]*[/_.][a-z_./-]*$|^[YZ][A-Z0-9_]+$/.test(name),
    sub,
    uses,
    detail: { lines: [], objects: [], level: NEW_LEVEL, open: 'Nothing known.', ...detail },
  });
  const sap = r.objects.filter((o) => !o.own && o.level !== 'none');
  const named = sap.filter((o) => o.successor);
  const without = sap.filter((o) => !o.successor && !/^BAPI_TRANSACTION_/.test(o.name));
  const own = r.objects.filter((o) => o.own);
  const ends = [...(named.length ? ['api'] : []), ...(without.length ? ['gap'] : []), ...(own.length ? ['own'] : [])];
  const ground: LanePart[] = [];
  if (named.length > 0)
    ground.push(
      part('api', <BadgeCheck aria-hidden={true} />, 'Released successors', `${new Set(named.map((o) => o.successor)).size}, ${named.every((o) => successorSource(o.confidence) === 'sap') ? 'named by the SAP catalog' : 'not all from SAP, marked below'}`, [], {
        text: 'They replace the direct access to SAP tables and calls.',
        artefact: 'OData APIs and CDS views released by SAP',
        ...lines(named.flatMap((o) => o.lines).sort((a, b) => a - b)),
        objects: [...new Set(named.map((o) => o.successor!))].slice(0, 12),
        level: 'B to D today, A after the change.',
        open: 'Confirm each name in your release.',
      }),
    );
  if (without.length > 0)
    ground.push(
      part('gap', <CircleHelp aria-hidden={true} />, 'No named successor', plural(without.length, 'SAP object', 'SAP objects'), [], {
        text: 'The catalog names no released replacement for them.',
        artefact: 'To be decided, one by one',
        ...lines(without.flatMap((o) => o.lines).sort((a, b) => a - b)),
        objects: without.map((o) => o.name).slice(0, 12),
        level: listWords((['D', 'C', 'B'] as const).map((l) => [l, without.filter((o) => o.level === l).length] as const).filter(([, n]) => n > 0).map(([l, n]) => `${n} × ${l}`)) + '.',
        open: `${plural(decisions.length, 'decision', 'decisions')} for an architect, listed below.`,
        openNow: true,
      }),
    );
  if (own.length > 0)
    ground.push(
      part('own', <SlidersHorizontal aria-hidden={true} />, 'Your own objects', `${own.length}, in your namespace`, [], {
        text: 'They are yours. The new solution reads or replaces them.',
        artefact: 'Tables and programs of your own',
        ...lines(own.flatMap((o) => o.lines).sort((a, b) => a - b)),
        objects: own.map((o) => o.name).slice(0, 12),
        level: 'No level for what is yours.',
        open: 'Which of their rows are taken over.',
        openNow: true,
      }),
    );

  const ui = part('ui', <AppWindow aria-hidden={true} />, r.screen ? (cap ? 'UI5 or Fiori elements app' : 'SAP Fiori elements app') : 'No screen today', 'UI, not generated', r.rap?.binding || cap ? ['srv'] : ['bo'], {
    text: r.screen ? `It takes the place of the selection screen${r.list.length > 0 ? ' and of the list on the screen' : ''}.` : 'The program asks for no input. A page is only needed to look at the results.',
    artefact: cap ? 'An app on the OData V4 service' : 'Fiori elements on the OData V4 UI service',
    lines: [...r.inputs, ...r.list],
    level: 'Not graded. A page has no level here.',
    open: 'Not part of the draft. It is generated in your development tool, from the service.',
  });
  const mid = r.routines > 0 ? `Logic, ${plural(r.routines, 'routine', 'routines')}` : 'Logic';
  const rulesOpen = board.total > 0 ? `${board.open} of ${plural(board.total, 'rule has', 'rules have')} no answer and ${board.open === 1 ? 'runs' : 'run'} as today.` : 'No rule was found in the code.';
  if (cap) {
    return [
      { title: 'User interface', parts: [ui] },
      { title: 'Service', parts: [part('srv', <Webhook aria-hidden={true} />, 'srv/service.cds', 'Service definition', ['log'], { text: 'It exposes the records and the action that starts a run.', artefact: 'CDS service, OData V4, with a required role', open: 'The role has to be given to people in SAP BTP.' })] },
      { title: 'Data', parts: [part('bo', <Table2 aria-hidden={true} />, 'db/schema.cds', 'Data model', [], { text: 'One record per run: input, result, status and message.', artefact: 'CDS entities on SAP HANA Cloud', open: 'Which old rows are taken over is not decided.' })] },
      { title: 'Logic', parts: [part('log', <Workflow aria-hidden={true} />, 'srv/service.ts', mid, ['bo', 'acc'], { text: `It holds the routines${board.total > 0 ? ` and the ${plural(board.total, 'rule', 'rules')}` : ''}, without a direct call to SAP.`, artefact: 'Service handler in TypeScript, with tests', open: rulesOpen, openNow: board.open > 0 })] },
      { title: 'Access', parts: [part('acc', <Plug aria-hidden={true} />, 'srv/access.ts', 'Access layer', ends, { text: 'The only place that calls your SAP system. One function per read, change or call.', artefact: 'Remote service calls through a destination', open: 'Each function is empty until its API is linked.', openNow: true })] },
      ...(ground.length ? [{ title: 'SAP and your tables', parts: ground, ground: true }] : []),
    ];
  }
  const U = (s: string) => s.toUpperCase();
  const access = rap?.accessClass
    ? [
        part('acc', <Plug aria-hidden={true} />, U(rap.accessClass), `Access class, ${plural(rap.accessMethods, 'method', 'methods')}`, ends, {
          text: 'One method per read, change or call. The only artefact that knows an SAP object.',
          artefact: 'ABAP interface with a default class and an exception class',
          ...lines([...new Set(r.objects.flatMap((o) => o.lines))].sort((a, b) => a - b)),
          level: 'A where a released API is linked. B or C remains inside a wrapper.',
          open: 'Every method is a stub. It raises an exception until it is linked.',
          openNow: true,
        }),
      ]
    : [];
  const logicUses = access.length ? ['acc'] : ends;
  const ruleLines = r.steps.flatMap((s) => s.lines);
  const logic = part('log', <Workflow aria-hidden={true} />, rap ? U(rap.logic) : 'Logic class', mid, logicUses, {
    text: `It holds the routines${board.total > 0 ? ` and the ${plural(board.total, 'rule', 'rules')}` : ''}, without a direct SAP call.`,
    artefact: 'Global class with ABAP Unit tests',
    lines: ruleLines.slice(0, LANES),
    moreLines: Math.max(0, ruleLines.length - LANES),
    open: rulesOpen,
    openNow: board.open > 0,
  });
  const srv = rap?.binding
    ? [part('srv', <Webhook aria-hidden={true} />, U(rap.binding), 'Service binding and definition', [rap.variant === 'managed-bo' ? 'pr' : 'bo'], { text: 'It offers the business object to the page.', artefact: 'Service binding (OData V4, UI) and service definition', open: 'Activate and publish the binding in your development tool.' })]
    : [];
  const job = rap?.job ? [part('job', <Cog aria-hidden={true} />, U(rap.job), 'Background job', ['log'], { text: 'It starts the same logic without a page.', artefact: 'Application job class with its catalog entry', open: 'When it runs, and who is told when it fails.' })] : [];
  if (rap?.variant === 'managed-bo')
    return [
      { title: 'User interface', parts: [ui] },
      {
        title: 'Business service',
        parts: [
          ...srv,
          part('pr', <LayoutList aria-hidden={true} />, U(rap.projection), 'Projection view and behavior', ['bo'], { text: 'What the page may see and do: read the records and start a run.', artefact: 'CDS projection view, projection behavior, access control', open: 'Read access follows the access control of the root view.' }),
          ...job,
        ],
      },
      {
        title: 'Business object',
        parts: [
          part('bo', <Box aria-hidden={true} />, U(rap.root), 'Root view and behavior', ['bp', 'rec'], {
            text: 'It starts a run through one action and keeps one record of it.',
            artefact: 'CDS root view entity and behavior definition: managed with unmanaged save, strict ( 2 )',
            lines: r.inputs,
            open: 'The access control returns no record until its authorization condition is added.',
            openNow: true,
          }),
          part('bp', <Cog aria-hidden={true} />, U(rap.behaviorPool), 'Behavior implementation', ['log', 'rec'], { text: 'It runs the logic, collects the changes and hands them over when the record is saved.', artefact: 'Behavior pool with handler and saver', ...lines(r.save.commits.map((c) => c.line)), open: 'It refuses every run until the authorization check is linked.', openNow: true }),
          part('rec', <Table2 aria-hidden={true} />, U(rap.table), 'Record table', [], { text: 'One record per run: input, result, status and message.', artefact: 'Transparent table with managed numbering', lines: r.list, level: 'Your own table.', open: 'Which old rows are taken over is not decided.' }),
        ],
      },
      { title: 'Logic', parts: [logic] },
      ...(access.length ? [{ title: 'Access', parts: access }] : []),
      ...(ground.length ? [{ title: 'SAP and your tables', parts: ground, ground: true }] : []),
    ];
  return [
    { title: 'User interface', parts: [ui] },
    ...(srv.length || job.length ? [{ title: 'Business service', parts: [...srv, ...job] }] : []),
    {
      title: 'Query',
      parts: [
        part('bo', <Box aria-hidden={true} />, rap ? U(rap.entity) : 'Custom entity', 'Custom entity', rap ? ['bp'] : ['log'], { text: 'The program changes no table, so the new solution only reads.', artefact: 'CDS custom entity', lines: r.inputs, open: 'A custom entity has no access control. The query provider checks the authorization.' }),
        ...(rap ? [part('bp', <Cog aria-hidden={true} />, U(rap.query), 'Query provider', ['log'], { text: 'It runs the logic and returns the rows.', artefact: 'Class that implements the query provider interface', lines: r.list, open: 'It returns no row until the authorization check is linked.', openNow: true })] : []),
      ],
    },
    { title: 'Logic', parts: [logic] },
    ...(access.length ? [{ title: 'Access', parts: access }] : []),
    ...(ground.length ? [{ title: 'SAP and your tables', parts: ground, ground: true }] : []),
  ];
}

const LEVELS = [
  { key: 'D', tone: 'error', title: 'Not allowed', note: 'SAP objects a clean core may not use this way. A wrapper does not heal a direct write.' },
  { key: 'C', tone: 'warning', title: 'Internal', note: 'SAP gives no stability promise.' },
  { key: 'B', tone: 'neutral', title: 'Classic APIs, own tables', note: 'Stable, but not released for ABAP Cloud.' },
  { key: 'A', tone: 'info', title: 'Released', note: 'Ready for ABAP Cloud.' },
  { key: 'none', tone: 'neutral', title: 'Without a level', note: 'Your own objects, and what the catalog does not grade.' },
] as const;

/** A successor SAP does not name itself says so beside its name. */
const sourceMark = (o: DesignObjectRow) => {
  const source = successorSource(o.confidence);
  return source === 'sap' ? null : ` ${source === 'curated' ? 'curated' : successorSourceNote(o.confidence)}`;
};

const ROWS = 12;
function ObjectTable({ reading, decisions }: { reading: DesignReading; decisions: readonly ArchitectDecision[] }) {
  const [only, setOnly] = useState<'all' | 'gap'>('all');
  const [all, setAll] = useState(false);
  const gap = (o: DesignObjectRow) => !o.own && o.level !== 'none' && !o.successor && !COMMIT.test(o.name);
  const rows = reading.objects.filter((o) => only === 'all' || gap(o));
  const shown = new Set((all ? rows : rows.length > ROWS * 2 ? rows.slice(0, ROWS * 2) : rows).map((o) => o.name));
  const curated = rows.some((o) => shown.has(o.name) && o.successor && successorSource(o.confidence) === 'curated');
  const decisionOf = (o: DesignObjectRow) => decisions.findIndex((d) => d.object === o.name);
  return (
    <>
      <div role="group" aria-label="Filter the objects" className="mb-4 flex flex-wrap gap-2">
        <ChipButton pressed={only === 'all'} onClick={() => setOnly('all')} data-object-filter="all">
          All {reading.objects.length}
        </ChipButton>
        <ChipButton pressed={only === 'gap'} onClick={() => setOnly('gap')} data-object-filter="gap">
          Without a named successor, {reading.objects.filter(gap).length}
        </ChipButton>
      </div>
      <GroupedTable
        label="Objects with their level, use, successor and access method"
        columns={['Today', 'Used for', 'Released successor', 'Access method (proposed)']}
        widths={[1.15, 1.25, 1.25, 1.35]}
        groups={LEVELS.map((l) => {
          const mine = rows.filter((o) => o.level === l.key);
          return {
            key: l.key,
            mark: l.key === 'none' ? '?' : l.key,
            markTone: l.tone,
            title: l.title,
            note: l.note,
            count: mine.length,
            rows: mine
              .filter((o) => shown.has(o.name))
              .map((o) => {
                const n = decisionOf(o);
                return {
                  key: o.name,
                  cells: [
                    <code key="o">{o.name}</code>,
                    <WithLines key="u" text={upper(calmText(o.uses)) || 'Used'} lines={o.lines.slice(0, 3).map(at)} />,
                    <React.Fragment key="s">
                      {o.successor ? <><To>{o.successor}</To>{sourceMark(o)}</> : o.own ? 'Yours' : COMMIT.test(o.name) ? 'None needed, the save does it' : <None>None named.</None>}{' '}
                      {n >= 0 ? <TextButton onClick={() => jumpTo(`decision-${decisions[n].key}`)}>Decision {n + 1}</TextButton> : null}
                    </React.Fragment>,
                    o.method ? <code key="m">{o.method}</code> : n >= 0 ? 'Stays empty in the logic' : 'None needed',
                  ],
                };
              }),
          };
        }).filter((g) => g.rows.length > 0)}
        more={
          rows.length > shown.size || curated ? (
            <>
              {curated ? (
                <p className="u3-sub" data-curated-stamp="">
                  {CURATED_SUCCESSOR_STAMP}.
                </p>
              ) : null}
              {rows.length > shown.size ? <TextButton onClick={() => setAll(true)}>Show all {rows.length} objects</TextButton> : null}
            </>
          ) : undefined
        }
      />
    </>
  );
}

export default function DesignIt({ ctx, board, decisions }: { ctx: DesignViewContext; board: RuleBoard; decisions: readonly ArchitectDecision[] }) {
  const { screen, way, setWay } = ctx;
  const { reading: r, contract, hrefs, decision, requirements } = screen;
  const lanes = useMemo(() => (r && r.route ? lanesOf(r, board, decisions) : []), [r, board, decisions]);
  const build = way === 'rebuild';
  const cap = r?.route === 'cap';
  const program = r?.program ?? screen.name;
  const route = !contract ? 'Not determined' : cap ? 'side-by-side, CAP' : 'on-stack, RAP';
  const byLevel = r?.byLevel;
  const levels = byLevel ? (['D', 'C', 'B', 'A'] as const).filter((l) => byLevel[l] > 0).map((l) => `${byLevel[l]} × ${l}`) : [];
  const ownWrites = r?.objects.filter((o) => o.own && /write/i.test(o.uses)) ?? [];
  const chosenWhy = cap ? (
    reasonParts(contract?.alternatives.find((a) => a.verdict === 'chosen')?.reason ?? contract?.summary ?? '').short
  ) : (
    <WithLines
      text={ownWrites.length > 0 ? 'It works on data of the same SAP system. Tables of your own are no reason to leave it.' : 'It works on data of the same SAP system, and nothing in the code needs a place of its own.'}
      lines={ownWrites.flatMap((o) => o.lines).slice(0, 3).map(at)}
    />
  );
  const documentFold = (
    <Fold key="document" id="design-document" title="Design document" note={screen.document.note} open={screen.document.open} data-design-document-fold="">
      {screen.document.actions ? <div className="u3-acts mb-4">{screen.document.actions}</div> : null}
      {screen.document.content}
    </Fold>
  );
  const title = !build
    ? way === 'keep' ? 'What does keeping it leave in place?' : way === 'retire' ? 'What hangs on this program?' : 'What would SAP standard have to cover?'
    : !r ? 'The technical design' : cap ? 'One service beside SAP, one access layer in front of it.' : r.rap?.variant === 'custom-entity' ? 'One read-only service, one logic class behind it.' : r.rap?.accessClass ? 'One RAP business object, one access class in front of SAP.' : 'One RAP business object, one logic class.';
  const lead = !r
    ? typeof screen.readingState === 'object' ? screen.readingState.reason : 'The program is being read in this browser.'
    : !build
      ? `Nothing is built on this way. ${levels.length > 0 ? `The program uses ${plural(r.objects.length, 'object', 'objects')}, by level: ${listWords(levels)}.` : ''}`
      : `${cap ? 'Side by side on SAP BTP.' : 'On-stack ABAP Cloud.'} ${r.routines > 0 ? `The ${plural(r.routines, 'routine moves', 'routines move')} into one ${cap ? 'service' : 'logic class'}.` : 'The program moves into one class.'}${r.rap?.accessClass || cap ? ' Every read, change and call to SAP goes through one place, so each released API is linked once.' : ''}`;

  return (
    <>
      <Opening
        data-design-opening="it"
        eyebrow={`Technical design of ${program}`}
        title={title}
        lead={lead}
        actions={
          build ? (
            <>
              {lanes.length > 0 ? (
                <UiButton variant="primary" jump="design-canvas" icon={<Network aria-hidden={true} />}>
                  Open the architecture
                </UiButton>
              ) : null}
              {decisions.length > 0 ? (
                <UiButton variant="secondary" jump="design-decisions" icon={<GitFork aria-hidden={true} />}>
                  See the open decisions
                </UiButton>
              ) : null}
            </>
          ) : (
            <UiButton variant="secondary" onClick={() => setWay('rebuild')}>
              Look at the rebuild
            </UiButton>
          )
        }
        factsTitle="At a glance"
        facts={[
          { icon: <Route aria-hidden={true} />, title: `Route: ${route}. ${decision.confirmed && decision.case === 'rebuild' ? 'Confirmed' : 'Draft'}`, text: contract ? `${contract.route.deviation ? 'Chosen against the engine’s proposal. ' : 'The engine derives it from the code. '}${decision.confirmed ? 'Recorded on Decide.' : 'Still to be confirmed on Decide.'}` : 'No architecture contract could be read.' },
          ...(r ? [{ icon: <Layers aria-hidden={true} />, title: levels.length > 0 ? `Levels today: ${levels.join(', ')}` : 'No SAP object with a level', text: r.byLevel.none > 0 ? `Plus ${plural(r.byLevel.none, 'object', 'objects')} without a level.` : 'From the SAP catalog.' }] : []),
          ...(r ? [{ icon: <GitFork aria-hidden={true} />, title: decisions.length > 0 ? `${plural(decisions.length, 'architecture decision', 'architecture decisions')} open` : 'No architecture decision open', text: decisions.length > 0 ? 'SAP parts without a ready replacement.' : 'Every SAP part has a named successor.' }] : []),
          { icon: <Package aria-hidden={true} />, title: `Target: ${screen.target}`, text: board.total > 0 ? `${board.answered} of ${board.total} rules answered. The rest is built as today.` : undefined },
        ].slice(0, 4)}
      />

      {!build ? (
        <div className="mt-6">
          <Why
            icon={<CircleHelp aria-hidden={true} />}
            title="No target architecture on this way"
            reasons={(way === 'keep'
              ? ['The program stays. The objects at Level D and C below keep it away from a clean core.', 'Removing any of them is a change, and so a new decision.']
              : way === 'retire'
                ? ['Before the switch-off, somebody has to look up who calls the program, which jobs run it and which transaction starts it. The code does not show that.', 'The tables it writes have to be kept or archived.']
                : [WAY_WORDS.standard.means[0], 'The object list below shows what the standard has to cover. What it does not do stays open for your workshop.']
            ).map((text) => ({ text }))}
          />
        </div>
      ) : null}

      {build && lanes.length > 0 ? (
        <Section id="design-canvas" title="Target architecture" sub="Pick a part: what it is, which old lines it takes over, the SAP objects behind it, and what is open. The names are the ones the generated draft proposes.">
          <LaneDiagram label="Parts of the target architecture" lanes={lanes} start="bo" />
        </Section>
      ) : null}
      {build && r && lanes.length === 0 ? (
        <Section id="design-canvas" title="Target architecture">
          <Honest icon={<Network aria-hidden={true} />} title="No architecture could be derived" text="Without an architecture contract the engine does not say where the new solution runs." />
        </Section>
      ) : null}

      {r ? (
        <Section id="design-objects" title="Objects, old to new" sub="Every SAP object and every object of your own the program uses, by clean core level, with its released successor and the method that takes it over.">
          {r.objects.length > 0 ? <ObjectTable reading={r} decisions={build ? decisions : []} /> : <Honest icon={<Box aria-hidden={true} />} title="No object was found" text="The program uses no table and no function of SAP or your own that the engine could name." />}
        </Section>
      ) : null}

      {build && contract ? (
        <Section
          id="design-where"
          title="What is built where, and why"
          sub="The router reads this from the code. It cannot judge what your SAP standard covers."
          side={
            <div id="architect-sign-off">
              <UiButton href={hrefs.decide} variant="secondary" icon={<Route aria-hidden={true} />}>
                {screen.readerNote ? 'Read the decision' : decision.confirmed ? 'Open the decision' : 'Take the decision'}
              </UiButton>
            </div>
          }
        >
          <IconRows
            label="Where each part is built"
            columns={['Part', 'Where', 'Why']}
            widths={[1, 1, 1.7]}
            rows={[
              { key: 'chosen', icon: cap ? <Cloud aria-hidden={true} /> : <Box aria-hidden={true} />, cells: [cap ? 'Service, logic and data' : 'Business object, logic and access', cap ? 'Side by side, SAP BTP (CAP)' : 'On-stack, ABAP Cloud (RAP)', chosenWhy] },
              ...(decisions.length > 0 && !cap ? [{ key: 'wrapper', icon: <Package aria-hidden={true} />, cells: ['Wrappers, where one is chosen', 'On-stack, classic ABAP, own package', 'The only place that may call an SAP object that is not released. None is chosen yet.'] }] : []),
              ...contract.alternatives
                .filter((a) => a.verdict !== 'chosen')
                .map((a) => ({
                  key: a.id,
                  none: true,
                  icon: a.id === 'standard' ? <Puzzle aria-hidden={true} /> : a.id === 'key-user' ? <Users aria-hidden={true} /> : a.id === 'side-by-side-cap' ? <Cloud aria-hidden={true} /> : <Blocks aria-hidden={true} />,
                  cells: [calmText(a.label), a.verdict === 'rejected' ? 'Rejected' : 'Not assessed', a.id === 'standard' && a.verdict === 'not-determined' ? 'The code cannot show it. It needs a check in your system, before anything is built.' : reasonParts(a.reason).short],
                })),
            ]}
          />
          {screen.routeNote ? (
            <p className="u3-sub mt-3" data-design-stored-route={screen.routeNote.source}>
              {screen.routeNote.text}
            </p>
          ) : null}
        </Section>
      ) : null}

      {build && r ? (
        <Section id="design-solution" title="Save, lock, authorize, report errors" sub="Today’s statement on the left, the new one on the right, and what the draft does not solve.">
          <SolutionCards items={solutionLines(r)} />
        </Section>
      ) : null}

      {build && r ? (
        <Section
          id="design-decisions"
          title={decisions.length > 0 ? `${plural(decisions.length, 'decision', 'decisions')} for an architect` : 'Decisions for an architect'}
          sub={decisions.length > 0 ? 'The options and what each one means. This page does not record a choice: take it to your architect, and settle it before the access is linked.' : undefined}
        >
          {decisions.length > 0 ? (
            <Questions data-design-decisions={String(decisions.length)}>
              {decisions.map((d, i) => (
                <Question
                  key={d.key}
                  id={`decision-${d.key}`}
                  data-design-decision={d.object}
                  n={i + 1}
                  label={`Options for ${d.object}`}
                  title={d.title}
                  text={
                    <>
                      <code>{d.object}</code> <Pill>Level {d.level}</Pill> {d.why}{' '}
                      {d.lines.slice(0, 3).map((l) => (
                        <React.Fragment key={l.lineStart}>
                          <LineChip lines={l} />{' '}
                        </React.Fragment>
                      ))}
                    </>
                  }
                  options={d.options}
                  open
                  effectIcon={<CircleHelp aria-hidden={true} />}
                  effect={d.open}
                />
              ))}
            </Questions>
          ) : (
            <Honest icon={<GitFork aria-hidden={true} />} title="Nothing to decide" text="Every SAP object the program uses has a released successor in the catalog, and it writes into no SAP table." />
          )}
        </Section>
      ) : null}

      {build && r && r.nfr.some((c) => c.items.length > 0) ? (
        <Section
          id="design-nfr"
          title="Non-functional requirements"
          sub={(() => {
            const items = r.nfr.flatMap((c) => c.items);
            const open = items.filter((i) => i.open);
            const ops = open.filter((i) => i.owner === 'IT operations').length;
            return `${plural(items.length - open.length, 'requirement comes', 'requirements come')} from lines of code. ${plural(open.length, 'question does', 'questions do')} not: ${open.length - ops} go to the business, ${ops} to IT operations.`;
          })()}
        >
          <FoldList>
            {r.nfr
              .filter((c) => c.items.length > 0)
              .map((c) => (
                <Fold key={c.key} title={c.label} note={`${c.items.filter((i) => !i.open).length} from code, ${c.items.filter((i) => i.open).length} open`}>
                  <NoteRows rows={c.items.map((i) => ({ icon: i.open ? <CircleHelp aria-hidden={true} /> : <FileCode2 aria-hidden={true} />, text: calmText(i.text), lines: i.lines.slice(0, 3), side: i.owner, open: i.open }))} />
                </Fold>
              ))}
          </FoldList>
        </Section>
      ) : null}

      {r ? (
        <Section id="design-not-read" title="What could not be read" sub="Every statement on this page covers only the part that was uploaded.">
          {r.unread.length > 0 || way === 'retire' ? (
            <Columns of={3}>
              {r.unread.slice(0, 9).map((u) => {
                const w = unreadWords(u);
                return <Honest key={`${u.line}-${u.what}`} icon={u.missing ? <FileCode2 aria-hidden={true} /> : <Unplug aria-hidden={true} />} title={w.title} text={w.text} lines={at(u.line)} next={w.next} />;
              })}
              {way === 'retire'
                ? [
                    ['Callers', 'Who calls or starts this program. Only this program was uploaded.'],
                    ['Background jobs', 'Whether it runs as a job, and how often.'],
                    ['Transaction', 'Whether a transaction code starts it, and who holds it.'],
                  ].map(([t, x]) => <Honest key={t} icon={<CircleHelp aria-hidden={true} />} title={t} text={x} next="Look it up in your SAP system." />)
                : null}
            </Columns>
          ) : (
            <Honest icon={<FileCode2 aria-hidden={true} />} title="The whole program was read" text={`All ${r.lineCount} lines, with every file the program needs. No call is chosen while it runs.`} />
          )}
          {r.unread.length > 9 ? <p className="u3-sub mt-3">And {r.unread.length - 9} more places. Analyze lists all of them.</p> : null}
        </Section>
      ) : null}

      <Section id="design-contract" title="Contract, requirements and design document" sub="The same facts as documents, for your repository or wiki.">
        <FoldList>
          {screen.document.open ? documentFold : null}
          {contract ? (
            <Fold title={`Architecture contract ${contract.contractId}`} note={`${contract.status}, ${contract.fields.length} fields`} data-design-contract={contract.contractId}>
              <DefList
                items={contract.fields.map((f) => {
                  const lines = [...new Set(f.citations.map((c) => c.line).filter((l): l is number => typeof l === 'number'))].slice(0, 4);
                  return {
                    term: f.label,
                    text: (
                      <>
                        <WithLines text={calmText(f.statement ?? f.notDeterminedReason ?? 'Not determined.')} lines={lines.map(at)} />
                        {f.limits.map((l, i) => (
                          <span key={i} className="mt-1 block text-cc-ink-muted" data-contract-limit={l.code}>
                            {calmText(l.sentence)}
                          </span>
                        ))}
                      </>
                    ),
                  };
                })}
              />
              <DefList items={contract.alternatives.map((a) => ({ term: `${a.verdict === 'chosen' ? 'Chosen' : a.verdict === 'rejected' ? 'Rejected' : 'Not assessed'}: ${calmText(a.label)}`, text: calmText(a.reason) }))} />
            </Fold>
          ) : (
            <Fold title="Architecture contract" note="not available">
              <p>The contract could not be derived from the code of this project.</p>
            </Fold>
          )}
          <Fold id="requirements" title="Requirements" note={requirements.state} data-spec-card={requirements.kind}>
            <DefList
              items={[
                ...(r?.functional ? [{ term: `${r.functional.total} from the code`, text: `${r.functional.must} of them must be met. One per rule, decision, exit, effect and input, each with its lines. ${plural(r.functional.open, 'point is', 'points are')} open.` }] : []),
                { term: 'Your rule answers', text: board.answered > 0 ? `${board.kept} kept, ${board.changed} changed, ${board.dropped} dropped, ${board.open} open.` : board.total > 0 ? `None yet. All ${board.total} rules stand as the code has them.` : 'The code sets no rule.' },
                { term: 'What it is', text: 'One document an external team can build from: every requirement with its reason, its acceptance criteria and its lines. Word, Markdown and Confluence. Not part of the signed audit pack.' },
                { term: 'What it costs', text: <span data-spec-card-cost="">Reading the code calls no model and costs nothing. A model can reword it on your click, and that is not counted against analysis runs.</span> },
              ]}
            />
            <div className="u3-acts mt-4">
              <UiButton variant="secondary" href={requirements.wait ? undefined : hrefs.requirements} disabled={requirements.wait !== null} icon={<ListChecks aria-hidden={true} />} data-spec-open="">
                Open the requirements
              </UiButton>
            </div>
            {requirements.wait ? (
              <p className="u3-sub mt-2" data-spec-open-wait="">
                {requirements.wait}
              </p>
            ) : null}
          </Fold>
          {screen.folds.map((f) => (
            <Fold key={f.key} title={f.title} note={f.note} data-design-fold={f.key}>
              {f.content}
            </Fold>
          ))}
          {screen.document.open ? null : documentFold}
        </FoldList>
      </Section>

      <Closing
        title={!build ? 'Nothing to build on this way.' : decisions.length > 0 ? `The draft can start with ${plural(decisions.length, 'open decision', 'open decisions')}.` : 'The draft can start.'}
        note={build ? screen.decideFirst?.text : undefined}
        text={!build ? 'The way is recorded on the Decide page.' : decisions.length > 0 ? 'Each stays an empty method in the access layer, with its old line in the comment.' : 'The access still has to be linked in your system.'}
        actions={
          <>
            <UiButton href={build ? hrefs.build : hrefs.decide} variant={build && screen.decideFirst ? 'secondary' : 'primary'} iconEnd={<ArrowRight aria-hidden={true} />}>
              {build ? 'Go to the new code' : 'Open Decide'}
            </UiButton>
            {build && screen.decideFirst ? (
              <UiButton href={hrefs.decide} variant="primary" iconEnd={<ArrowRight aria-hidden={true} />} data-design-decide-first="">
                {screen.decideFirst.label}
              </UiButton>
            ) : null}
          </>
        }
      />
      <FootNotes items={['Levels from the SAP catalog. Every successor has to be confirmed for your release.', 'Nothing here was activated in an SAP system.']} />
    </>
  );
}
