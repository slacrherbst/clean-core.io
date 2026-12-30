'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Circle, CircleCheck, CircleX, ClipboardList, Download, FileCode2, FlaskConical, Info, ListChecks, Monitor, MonitorCheck, PencilLine, Play, ScanLine, SpellCheck, Target, Undo2, X } from 'lucide-react';
import {
  ActionNote,
  Actions,
  CaseCard,
  Closing,
  Fold,
  FoldList,
  FoldTable,
  FootNotes,
  Honest,
  InfoNote,
  LineList,
  Meter,
  Opening,
  GroupedPickList,
  Pill,
  Section,
  SectionRows,
  Segmented,
  UiButton,
  WithLines,
  Workbench,
  jumpTo,
  type Fact,
  type FoldGroup,
} from '@/components/ui393';
import { saveAs } from '@/lib/fileSaver';
import { caseListCsv, casesClosing, casesTitle, type CaseMarks, type TestingScreen } from '@/lib/testing-screen';

/**
 * The Testing tool (3.9.3, `scratch/mockup-tools/testing.html`): the cases somebody tries in an SAP test system, what a
 * result is worth, what no case proves, and the part for developers. One page for every reader. Pure presentation: the
 * product page and the demo pass the data in, and the developers' folds as `folds`, `coverage` and `goOn`.
 *
 * The marks of a case stay in this page's memory. Nothing stores them, so the page says that they are gone with it and
 * that the downloaded list keeps them.
 */

export interface TestingViewProps {
  eyebrow?: string;
  screen: TestingScreen;
  /** Names the downloaded list. */
  program: string;
  /** Whether there is new code at all, and what it is. */
  code: 'draft' | 'none';
  /** A result file or a confirmed run on record from the reader's SAP system. */
  fromSap?: string | null;
  /** What a check on this site says today, and what it can tell. */
  here: { tells: string; not: string; today: React.ReactNode };
  draftToday: React.ReactNode;
  /** Points no result on this page proves, beside those read from the program. */
  more?: readonly FoldGroup[];
  notices?: React.ReactNode;
  /** Folds for developers, before the ones every program has. */
  folds: React.ReactNode;
  coverage?: React.ReactNode;
  goOn: { open?: boolean; children: React.ReactNode };
  closing: { actions: React.ReactNode };
}

type Filter = 'all' | 'open' | 'different';

const clock = () => new Date().toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export default function TestingView(p: TestingViewProps) {
  const { cases } = p.screen;
  const n = cases.length;
  const [marks, setMarks] = useState<CaseMarks>({});
  const [filter, setFilter] = useState<Filter>('all');
  const [picked, setPicked] = useState<string | null>(null);

  // A link into the page opens the fold it points at.
  useEffect(() => {
    const go = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id) window.requestAnimationFrame(() => jumpTo(id));
    };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);

  const at = Math.max(0, cases.findIndex((c) => c.id === picked));
  const now = cases[at];
  const mark = now ? marks[now.id] : undefined;
  const done = cases.filter((c) => marks[c.id]).length;
  const bad = cases.filter((c) => marks[c.id] && !marks[c.id].ok).length;
  const shown = cases.filter((c) => (filter === 'all' ? true : filter === 'open' ? !marks[c.id] : marks[c.id] && !marks[c.id].ok));
  const groups = [...new Set(cases.map((c) => c.group))].map((g) => ({
    key: g,
    title: g,
    items: shown
      .filter((c) => c.group === g)
      .map((c) => {
        const m = marks[c.id];
        return {
          key: c.id,
          mark: cases.indexOf(c) + 1,
          title: c.title,
          end: m ? m.ok ? <CircleCheck size={18} aria-label="It worked" /> : <CircleX size={18} aria-label="Something else happened" /> : <Circle size={18} aria-label="Not tried" />,
          endTone: m ? (m.ok ? ('ok' as const) : ('bad' as const)) : undefined,
        };
      }),
  }));

  const pick = (id: string) => {
    setPicked(id);
    if (window.innerWidth < 900) window.requestAnimationFrame(() => document.querySelector('[data-testing-cases] [data-bench-detail]')?.scrollIntoView({ block: 'nearest' }));
  };
  const record = (ok: boolean) => now && setMarks({ ...marks, [now.id]: { ok, at: clock() } });
  const undo = () => {
    if (!now) return;
    const rest = { ...marks };
    delete rest[now.id];
    setMarks(rest);
  };
  const nextOpen = cases.slice(at + 1).concat(cases.slice(0, at)).find((c) => !marks[c.id]);

  const without = p.screen.rules - p.screen.rulesWithCase;
  const facts: Fact[] = [
    { icon: <Monitor size={20} aria-hidden={true} />, title: n ? `${done} of ${n} cases tried` : 'No case to try', text: n ? 'In your SAP test system, by a person.' : 'The code shows no value to prepare.' },
    p.code === 'draft'
      ? { icon: <PencilLine size={20} aria-hidden={true} />, title: 'The new code is a draft', text: 'It has to be linked to SAP before it can run.' }
      : { icon: <PencilLine size={20} aria-hidden={true} />, title: 'There is no new code yet', text: 'You can try the cases with today’s program.' },
    p.screen.rules
      ? { icon: <ListChecks size={20} aria-hidden={true} />, title: `${p.screen.rulesWithCase} of ${p.screen.rules} rules have a case`, text: without ? `The other ${without === 1 ? 'one is' : `${without} are`} listed below.` : 'Every rule read from the code.' }
      : { icon: <ListChecks size={20} aria-hidden={true} />, title: 'No rule was found', text: 'The code decides nothing that could be read.' },
    p.screen.places
      ? { icon: <FileCode2 size={20} aria-hidden={true} />, title: `${p.screen.places} ${p.screen.places === 1 ? 'place' : 'places'} nobody could read`, text: p.screen.places === 1 ? 'No case can cover it yet.' : 'No case can cover them yet.' }
      : { icon: <FileCode2 size={20} aria-hidden={true} />, title: 'Every place could be read', text: 'Nothing in the code was left out.' },
  ];
  const open = [...p.screen.notProven.map((g) => ({ key: g.key, title: g.title, note: g.note, rows: g.rows.map((r) => ({ key: r.key, cells: [r.title, <WithLines key="w" text={r.why} lines={r.lines} />, r.who] })) })), ...(p.more ?? [])].map((g, i) => ({ ...g, open: i === 0 }));

  return (
    <div data-testing-flow="">
      <Opening
        data-testing-opening=""
        eyebrow={p.eyebrow ?? 'Does the new version do what it should?'}
        title={casesTitle(n, done, bad, !!p.fromSap)}
        lead={
          <span data-testing-lead="">
            {n
              ? 'Each case says what to take and what should happen. Try it in your SAP test system and mark the result with one click.'
              : 'A case needs a value a person can enter, and the code shows none. What nobody has proven is listed below.'}
          </span>
        }
        actions={
          <>
            {n ? (
              <UiButton variant="primary" icon={<Play size={20} aria-hidden={true} />} onClick={() => setPicked(cases[0].id)} jump="cases">
                Start with the first case
              </UiButton>
            ) : null}
            <UiButton variant={n ? 'secondary' : 'primary'} icon={<ScanLine size={20} aria-hidden={true} />} jump="testing-open">
              What is not proven
            </UiButton>
          </>
        }
        factsTitle="Where it stands"
        facts={facts}
        linked
      />
      {p.notices}

      <Section id="cases" data-shot="testing-case" title="What has to be tried?" sub="The expected result is what the program does today, read from its code. Where today’s behaviour looks odd, the case says so." data-testing-cases="">
        {now ? (
          <Workbench
            data-case-count={String(n)}
            top={
              <>
                <Meter done={done} bad={bad} total={n} what="tried" />
                <UiButton account icon={<Download size={20} aria-hidden={true} />} data-case-list="" onClick={() => void saveAs(new Blob(['﻿', caseListCsv(cases, marks)], { type: 'text/csv;charset=utf-8' }), `${p.program.replace(/[^\w.-]+/g, '_')}-test-cases.csv`)}>
                  Take the list with you
                </UiButton>
              </>
            }
            list={
              <>
                <Segmented
                  dataName="segment"
                  label="Which cases"
                  value={filter}
                  options={[
                    { value: 'all', label: `All ${n}` },
                    { value: 'open', label: `Not tried ${n - done}` },
                    { value: 'different', label: `Different ${bad}` },
                  ]}
                  onChange={setFilter}
                />
                <GroupedPickList label="Cases" groups={groups} value={now.id} onPick={pick} empty={filter === 'open' ? 'Every case has a result.' : 'No case ended differently.'} />
              </>
            }
          >
            <CaseCard
              eyebrow={`Case ${at + 1} of ${n}, ${now.group.charAt(0).toLowerCase()}${now.group.slice(1)}`}
              title={now.title}
              steps={[
                { icon: <ClipboardList size={20} aria-hidden={true} />, title: 'Take this', text: now.take },
                { icon: <Target size={20} aria-hidden={true} />, title: 'This should happen', text: now.expect, lines: now.lines, strong: true },
              ]}
              hint={now.question ? { title: 'Ask the department first.', text: now.question } : undefined}
              note={
                <InfoNote icon={<Info size={20} aria-hidden={true} />} title="Before you start.">
                  Use a test system, because a case can change data. The new version can be tried once your developers have linked it to SAP. Until then, today’s program should do exactly this.
                </InfoNote>
              }
            >
              <h4>What happened in your test system?</h4>
              {mark ? (
                <>
                  <p role="status" data-case-mark={mark.ok ? 'worked' : 'different'}>
                    <Pill tone={mark.ok ? 'proven' : 'error'} icon={mark.ok ? <CircleCheck size={16} aria-hidden={true} /> : <CircleX size={16} aria-hidden={true} />}>
                      {mark.ok ? 'It worked like this' : 'Something else happened'}
                    </Pill>{' '}
                    Marked by you at {mark.at}. {mark.ok ? 'Your word, not a proof.' : 'Tell your developers the case number and what you saw.'}
                  </p>
                  <Actions>
                    {nextOpen ? (
                      <UiButton variant="primary" iconEnd={<ArrowRight size={20} aria-hidden={true} />} onClick={() => setPicked(nextOpen.id)}>
                        Next open case
                      </UiButton>
                    ) : (
                      <UiButton variant="primary" iconEnd={<ArrowRight size={20} aria-hidden={true} />} jump="testing-open">
                        See what is not proven
                      </UiButton>
                    )}
                    <UiButton icon={<Undo2 size={20} aria-hidden={true} />} onClick={undo}>
                      Undo
                    </UiButton>
                  </Actions>
                </>
              ) : (
                <Actions>
                  <UiButton variant="primary" icon={<Check size={20} aria-hidden={true} />} data-case-worked="" onClick={() => record(true)}>
                    It worked like this
                  </UiButton>
                  <UiButton variant="secondary" icon={<X size={20} aria-hidden={true} />} data-case-different="" onClick={() => record(false)}>
                    Something else happened
                  </UiButton>
                </Actions>
              )}
              <ActionNote data-case-keep="">The marks stay on this page until you close it. Take the list with you to keep them.</ActionNote>
            </CaseCard>
          </Workbench>
        ) : (
          <Honest icon={<FlaskConical size={24} aria-hidden={true} />} title="No case could be read from this program" text="A case is a value somebody enters and what the program does with it. This code shows none, so nothing is made up here." next="The points nobody has proven are listed below." />
        )}
      </Section>

      <Section id="testing-worth" title="What a result is worth" sub="Three things look alike and are not. Only the last one is a test of the program." data-testing-worth="">
        <SectionRows
          label="What a result is worth"
          columns={['Where it comes from', 'What it tells you', 'What it does not tell you', 'Today']}
          widths={[1, 1.15, 1.25, 0.95]}
          groups={[
            {
              key: 'three',
              rows: [
                { key: 'here', icon: <SpellCheck size={20} aria-hidden={true} />, title: <b>A check here</b>, sub: 'on Clean-Core.io', cells: [p.here.tells, p.here.not, p.here.today] },
                { key: 'draft', icon: <PencilLine size={20} aria-hidden={true} />, title: <b>The draft of the new code</b>, sub: 'written by a language model', cells: ['How the new version could look, routine by routine.', 'Whether a case works. The draft can be wrong.', p.draftToday] },
                {
                  key: 'system',
                  icon: <MonitorCheck size={20} aria-hidden={true} />,
                  title: <b>A run in your SAP system</b>,
                  sub: 'by a person, or from a result file',
                  cells: [
                    'What happened in that system, with that version of the code.',
                    'We did not see it. It is your word, or your file.',
                    <React.Fragment key="t">
                      <b>{p.fromSap ?? (done ? `${done} of ${n} marked on this page.` : 'Nothing recorded yet.')}</b> {p.fromSap ? null : done ? (bad ? `${bad} ended differently.` : 'All as expected so far.') : n ? 'Start with the cases above.' : null}
                    </React.Fragment>,
                  ],
                },
              ],
            },
          ]}
        />
      </Section>

      <Section id="testing-open" title="What is not proven, even if every case works" sub="They do not stop you, but somebody should know them." data-testing-open="">
        {open.length ? (
          <FoldTable label="What is not proven" columns={['What', 'Why no case covers it', 'Who can settle it']} widths={[1.3, 1.7, 0.95]} groups={open} />
        ) : (
          <Honest icon={<CircleCheck size={24} aria-hidden={true} />} title="Every rule has a case, and every place could be read" text="What a case shows still counts only for the system and the version it was tried with." />
        )}
      </Section>

      <Section id="testing-more" title="For developers and for special cases" sub="Test code, result files, and how to go on without a test." data-testing-experts="">
        <FoldList>
          {p.folds}
          <Fold id="testing-acceptance" title="Which case tries which rule" note={p.screen.rulesWithCase ? `${p.screen.rulesWithCase} of ${p.screen.rules} rules` : undefined} data-testing-acceptance="">
            {p.screen.coverage.length ? <LineList items={p.screen.coverage.map((c) => ({ key: c.ruleId, text: <><b>{c.title}</b>: {c.cases.length > 1 ? 'cases' : 'case'} {c.cases.join(' and ')}</> }))} /> : <p>No rule of this program has a case.</p>}
            {p.coverage}
          </Fold>
          <Fold title="A result from an earlier version of the code" data-testing-earlier="">
            <p>A result belongs to the version it was made with. If the new code changes, an earlier result stays visible as “from an earlier version” and no longer counts.</p>
          </Fold>
          <Fold id="testing-closure" title="Go on without testing" open={p.goOn.open}>
            {p.goOn.children}
          </Fold>
        </FoldList>
      </Section>

      <Closing title="Everything in one package" text={casesClosing(n, done)} actions={p.closing.actions} />
      <FootNotes items={['Cases and expected results are read from the program code.', 'No connection to your SAP system is used or needed here.']} />
    </div>
  );
}
