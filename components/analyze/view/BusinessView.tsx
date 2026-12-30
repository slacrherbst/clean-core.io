'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  CircleHelp,
  ClipboardList,
  Database,
  FileText,
  Handshake,
  ListChecks,
  MonitorCog,
  Play,
  Send,
  ShieldCheck,
  SquarePen,
  UserCheck,
  UserRound,
  Users,
} from 'lucide-react';
import {
  Actions,
  Closing,
  Figures,
  Fold,
  FoldList,
  FootNotes,
  Honest,
  LineChip,
  MapCard,
  Opening,
  PlayStrip,
  Records,
  Section,
  Statements,
  TalkCards,
  TextButton,
  UiButton,
  WithLines,
  type Fact,
  type RecordItem,
} from '@/components/ui393';
import CcProvenanceChip from '@/components/cc/ProvenanceChip';
import { AsReadFromCode, WordedChip } from '@/components/workspace/WordedText';
import { runAt, WHO_CAUTION, WHY_CAUTION, type AroundRun } from '@/lib/around-the-map';
import { AUTHOR_CLAIM_LABEL } from '@/lib/program-summary-check';
import { plainRangeOf, type PlainRange, type WordedSentence } from '@/lib/plain-wording';
import { basketLineText, bizStoryWithin, wt } from '@/lib/workspace-messages';
import { businessLeavesOf, businessStopsOf, elementsOfNodes, playOf, type BusinessReading, type LeaveRow } from '@/lib/analyze-business-view';
import type { MapSpotlight } from '@/lib/process-map-spotlight';
import type { ProcessMapModel } from '@/lib/process-map';
import FollowRules from './FollowRules';
import { talkPicture } from './talk-pictures';

type Say = (text: string, anchor: PlainRange | null) => WordedSentence;
const AS_IS: Say = (text) => ({ text, engine: text, worded: false });

export interface BusinessViewProps {
  /** The program as the reader knows it. */
  title: string;
  /** The program's technical name, where the title is a business name. */
  programId?: string | null;
  state: 'reading' | 'ready' | 'failed';
  /** Without the parse behind it: the page needs its result only, and the demo sends no more than that. */
  reading: Omit<BusinessReading, 'reading'> | null;
  /** The signed source and its engine: what the program changes is read from them, on the elements of the map. */
  source: string;
  engineVersion: string | null;
  /** The map's model once it is drawn; null while it is read, or where there is no map. */
  model: ProcessMapModel | null;
  /** The map with its own tool bar. */
  map: React.ReactNode;
  /** Beside the eyebrow: the revision the map is drawn from. */
  stand?: React.ReactNode;
  /** The first button of the page and, once the process was walked through, the line above it. */
  walk?: { label: string; onWalk: () => void; done?: string | null; again?: boolean } | null;
  /** While the walk-through runs the opening card steps aside; `here` marks the step in the text. */
  touring?: boolean;
  here?: { nodeId?: string | null; line?: number | null } | null;
  say?: Say;
  /** A button that asks for plain wording, where the account does that on a click only. */
  askNow?: React.ReactNode;
  /** The step lit on the map, and the way to light one. */
  lit?: string | null;
  onLight?: (light: MapSpotlight | null) => void;
  /** False while the run is still being signed: nothing to share or to go on with yet, so no closing card. */
  closing?: boolean;
  /** Where the page leads. */
  redesign: { href: string | null; note?: string | null };
  shareHref: string | null;
  designQuestionsHref?: string | null;
  otherHref?: string | null;
  /** What only one of the two pages has: usage records, the target line, the guide's entries on a phone. */
  more?: React.ReactNode;
}

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const LEAVE_ICONS = { table: Database, posting: Send, screen: MonitorCog, other: SquarePen } as const;

const whoIcon = (role: string, text: string) => {
  const t = `${role} ${text}`.toLowerCase();
  const Icon = /approv|manager|head|decid/.test(t) ? UserCheck : /system|schedule|job|interface/.test(t) ? MonitorCog : /authoriz/.test(t) ? ShieldCheck : /several|team|group/.test(t) ? Users : UserRound;
  return <Icon size={20} aria-hidden={true} />;
};

const PLAY = [
  { icon: <Calculator size={20} aria-hidden={true} />, title: 'Rules can be tried', text: 'The code names the values its rules look at.' },
  { icon: <ListChecks size={20} aria-hidden={true} />, title: 'Rules can only be read', text: 'They compare data of the case, not values in the code.' },
  { icon: <FileText size={20} aria-hidden={true} />, title: 'No rules in the code', text: 'The program does the same for every record.' },
];

function Runs({ runs, say, here }: { runs: readonly AroundRun[]; say: Say; here: BusinessViewProps['here'] }) {
  const at = runAt(runs, here ?? null);
  const said = runs.map((r) => r.steps.map((s) => say(s.step.text, plainRangeOf(s.step.anchor))));
  return (
    <>
      <ol className="u3-statements" data-around-runs={runs.length}>
        {runs.map((run, i) => (
          <li key={`${run.title}-${i}`} data-around-run={i + 1} data-around-run-here={at === i ? '' : undefined} aria-current={at === i ? 'step' : undefined}>
            <b className="u3-b">
              {`${i + 1}. ${run.title}`}
              {at === i ? ` · ${wt('around.youAreHere')}` : ''}
            </b>
            {run.steps.map((s, k) => (
              <p key={`${s.step.anchor}-${k}`} data-around-sentence="" data-anchor={s.step.anchor} className="m-0">
                {s.within ? `${bizStoryWithin(s.within)} ` : null}
                {said[i][k].text} {s.more.map((m) => m.text).join(' ')} <LineChip lines={s.step.anchor} />
              </p>
            ))}
          </li>
        ))}
      </ol>
      <AsReadFromCode said={said.flat()} />
    </>
  );
}

/**
 * Analyze, Business view (release 3.9.3): what the program does for the department, without an SAP word it does not need.
 * Pure: a project and the demo pass the same data. Nothing here reads a store, asks a model or needs an account.
 */
export default function BusinessView(p: BusinessViewProps) {
  const { reading, say = AS_IS, model, onLight, lit = null } = p;
  const [names, setNames] = useState(false);
  const text = reading?.text ?? null;
  const does = text?.does ?? null;
  const said = does && does.by === 'engine' ? does.sentences.map((s) => say(s.text, plainRangeOf(s.anchor))) : [];
  const worded = said.find((s) => s.worded) ?? null;

  const leaves = useMemo(() => {
    if (!model || !p.source || !reading) return null;
    try {
      return businessLeavesOf(p.source, model, p.engineVersion, reading.words);
    } catch {
      return 'failed' as const;
    }
  }, [model, p.source, p.engineVersion, reading]);
  const stops = useMemo(() => {
    try {
      return model ? businessStopsOf(model) : null;
    } catch {
      return null;
    }
  }, [model]);

  const light = (key: string, label: string, ids: readonly string[]) => onLight?.(lit === key ? null : { key, label, ids: [...ids] });
  const record = (row: LeaveRow): RecordItem => {
    const Icon = LEAVE_ICONS[row.kind];
    return {
      key: row.key,
      icon: <Icon size={20} aria-hidden={true} />,
      title: row.label,
      name: row.name,
      lines: row.lines.slice(0, 2).map((l) => `L${l}`),
      text: row.kind === 'posting' ? 'through an SAP function' : row.kind === 'screen' ? 'as if a person typed it' : row.key.startsWith('change:') ? 'written directly' : undefined,
      lit: lit === row.key,
      onLight: onLight && row.elementIds.length ? () => light(row.key, row.label, row.elementIds) : undefined,
    };
  };

  const who: Fact[] = (text?.who ?? []).slice(0, 4).map((w) => ({ icon: whoIcon(w.role, w.text), title: w.role, text: w.text.charAt(0).toUpperCase() + w.text.slice(1), lines: w.anchor }));
  const play = reading ? playOf(reading.follow, reading.rules.length) : null;
  const waiting = p.state === 'reading';
  const talk = reading?.talk ?? [];
  const questions = text?.questions ?? [];

  return (
    <div data-analyze-business-view={p.state} data-around-the-map={p.state}>
      {p.touring ? (
        <h1 className="sr-only" data-stage-title="">
          {p.title}
        </h1>
      ) : (
        <Opening
          data-analyze-summary=""
          data-around-does={does ? does.by : p.state}
          eyebrow={
            <>
              What this program does
              {p.programId ? (
                <code data-stage-program="" className="font-cc-mono [overflow-wrap:anywhere]">
                  {p.programId}
                </code>
              ) : null}
              {does?.sentences.length ? does.by === 'model' ? <CcProvenanceChip value="proposed" note={wt('around.modelNote')} /> : worded ? <WordedChip said={worded} /> : null : null}
              {p.stand}
            </>
          }
          title={p.title}
          lead={
            waiting ? (
              <span data-around-waiting="">{wt('around.summaryWriting')}</span>
            ) : does?.sentences.length ? (
              <span data-analyze-summary-text="">
                {does.sentences.map((s, i) => (
                  <span key={`${s.anchor}-${i}`} data-around-sentence="" data-anchor={s.anchor}>
                    <WithLines text={said[i]?.text ?? s.text} lines={s.anchor} />{' '}
                  </span>
                ))}
              </span>
            ) : (
              wt('abiz.summaryNone')
            )
          }
          actions={
            <>
              {p.walk ? (
                <UiButton variant="primary" icon={<Play size={20} aria-hidden={true} />} onClick={p.walk.onWalk} data-analyze-walk={p.walk.again ? 'again' : ''}>
                  {p.walk.label}
                </UiButton>
              ) : null}
              {reading?.follow.length ? (
                <UiButton variant="secondary" icon={<Calculator size={20} aria-hidden={true} />} jump="try-a-rule" data-analyze-try="">
                  Try it with a rule
                </UiButton>
              ) : null}
            </>
          }
          factsTitle="Who is involved"
          facts={who.length ? who : [{ icon: <CircleHelp size={20} aria-hidden={true} />, title: waiting ? 'Reading who takes part' : 'Not written in the code', text: waiting ? undefined : 'The program names no person or role. Ask who uses it today.' }]}
          factsNote={
            <>
              {who.length ? WHO_CAUTION : null}
              {p.walk?.done ? (
                <span data-analyze-walked="" className="block">
                  {p.walk.done}
                </span>
              ) : null}
            </>
          }
          linked={who.length > 1}
        />
      )}
      {worded ? <AsReadFromCode said={said} /> : null}

      <MapCard title={howItRuns(p.title)} note="Reconstructed from the code, every step with its line. Not evidence of how the process runs in production.">
        {p.map}
      </MapCard>

      {p.state === 'failed' ? (
        <Section title="The text around the map">
          <Honest title="The code could not be read here" text={wt('around.failed')} />
        </Section>
      ) : null}

      {reading && play !== null ? (
        <Section id="try-a-rule" title="Try a rule" sub="Pick a rule, change what it looks at, and see what the program does then." data-analyze-try-rule="">
          <PlayStrip label="How far this program can be tried" items={PLAY} active={play} />
          {reading.follow.length ? (
            <FollowRules rules={reading.follow} onLight={onLight && model ? (r) => light(`rule:${r.id}`, r.title, elementsOfNodes(model, r.nodeIds)) : undefined} />
          ) : (
            <Honest
              icon={<ListChecks size={24} aria-hidden={true} />}
              title={reading.rules.length ? 'The rules of this program can only be read' : 'No business rule was found in this code'}
              text={reading.rules.length ? 'What follows from each rule is not written close enough to it to show both ways for certain.' : 'The program treats every record the same way, or decides by data the code does not name.'}
            />
          )}
        </Section>
      ) : null}

      {reading ? (
        <Section
          id="worth-talking-about"
          title={talk.length ? `${WORDS[talk.length] ?? talk.length} ${talk.length === 1 ? 'thing' : 'things'} worth talking about` : 'Worth talking about'}
          sub="What the program does today that your department may not know or may want differently."
          data-analyze-talk={String(talk.length)}
        >
          {talk.length ? (
            <TalkCards items={talk.slice(0, 5).map((t) => ({ picture: talkPicture(t.kind), title: t.title.replace(/\.$/, ''), text: t.detail, lines: t.lineStart, ask: t.question }))} />
          ) : (
            <Honest
              icon={<Handshake size={24} aria-hidden={true} />}
              title={reading.talkRead ? 'Nothing stands out' : 'This analysis was made before we looked for this'}
              text={reading.talkRead ? 'No step was found that surprises: nothing skipped, lost or done without telling anybody.' : 'Newer analyses also show what a program does without telling anybody. Run the analysis again to see it here.'}
              next={questions.length ? 'The questions about its rules are below.' : undefined}
            />
          )}
          {talk.length > 5 || questions.length ? (
            <FoldList>
              {talk.length > 5 ? (
                <Fold title={`${talk.length - 5} more to talk about`} note={String(talk.length - 5)}>
                  <Statements items={talk.slice(5).map((t) => ({ key: `${t.kind}-${t.lineStart}`, title: t.title, text: `${t.detail} ${t.question}`, lines: t.lineStart }))} />
                </Fold>
              ) : null}
              {questions.length ? (
                <Fold title={wt('around.questionsTitle')} note={String(questions.length + (text?.questionsMore ?? 0))} open={!talk.length} data-around-questions={String(questions.length)}>
                  <Statements items={questions.map((q) => ({ key: q.id, text: q.text, lines: q.anchor, 'data-around-question': q.from }))} />
                  {text?.basket ? (
                    <p className="u3-sub" data-rule-basket-line="" data-questions={text.basket.questions} data-rules-total={text.basket.total}>
                      {basketLineText(text.basket.questions, text.basket.rulesAsked, text.basket.technical)}
                    </p>
                  ) : null}
                  {p.designQuestionsHref ? (
                    <Actions>
                      <UiButton href={p.designQuestionsHref} iconEnd={<ArrowRight size={20} aria-hidden={true} />} data-rule-basket-design="">
                        {wt('questions.openDesign')}
                      </UiButton>
                    </Actions>
                  ) : null}
                </Fold>
              ) : null}
            </FoldList>
          ) : null}
        </Section>
      ) : null}

      {reading ? (
        <Section id="limits" title="The limits built into the program" sub="They stand in the code. Changing one of them today needs a developer." data-analyze-limits={String(reading.limits.length)}>
          {reading.limits.length > 1 ? (
            <Figures items={reading.limits.map((l) => ({ value: l.value, title: l.title, text: l.text, lines: l.lines }))} />
          ) : (
            <Honest title={reading.limits.length ? `Only one: ${reading.limits[0].title}` : 'The rules we read hold no limit'} text={reading.limits.length ? reading.limits[0].text : 'No rule compares with a fixed amount or value we could name. Fixed values that no rule uses are counted on the map as hard-coded.'} lines={reading.limits[0]?.lines} />
          )}
          <FoldList>
            {reading.rules.length ? (
              <Fold title={`All ${reading.rules.length} rules, with their lines`} note={String(reading.rules.length)} data-analyze-rules={String(reading.rules.length)}>
                <Statements items={reading.rules.map((r) => ({ key: r.id, title: r.title, text: r.text, lines: r.lines, group: r.topic, 'data-analyze-rule': r.id }))} />
              </Fold>
            ) : null}
            {stops ? (
              <Fold title="All ways a case can end" note={String(stops.rows.length)} data-fact-chart="ends">
                <p className="u3-sub">{stops.sentence}</p>
                <Statements items={stops.rows.map((r) => ({ key: r.key, title: r.label, text: r.detail ?? '', lines: r.lines.slice(0, 4).map((l) => `L${l}`), lit: lit === r.key, onLight: onLight && r.elementIds.length ? () => light(r.key, r.label, r.elementIds) : undefined, 'data-fact-row': r.key }))} />
              </Fold>
            ) : null}
          </FoldList>
        </Section>
      ) : null}

      {reading && model ? (
        <Section
          id="leaves-behind"
          title="What it leaves behind"
          sub={leaves && leaves !== 'failed' ? 'Everything the program creates or changes, and what it only looks up. Click one to find it on the map.' : undefined}
          data-fact-charts=""
          data-analyze-leaves=""
        >
          {leaves === 'failed' ? (
            <Honest icon={<Database size={24} aria-hidden={true} />} title="What it leaves behind could not be read" text="This says nothing about the program. The IT view names the tables line by line." />
          ) : leaves ? (
            <>
              <div className="u3-leave">
                <Records title="Creates or changes" items={leaves.changes.map(record)} names={names} none="Nothing in SAP: no record is written, posted or typed in." />
                <Records title="Only looks up" items={leaves.reads.map(record)} names={names} quiet none="Nothing else is read." />
              </div>
              <p className="m-0">
                <TextButton onClick={() => setNames(!names)} data-analyze-names={names ? 'on' : 'off'}>
                  {names ? 'Hide SAP table names' : 'Show SAP table names'}
                </TextButton>
              </p>
            </>
          ) : (
            <Honest icon={<Database size={24} aria-hidden={true} />} title="No records were found" text="The code reads and writes no table and calls no SAP function that posts, as far as it could be read." />
          )}
        </Section>
      ) : null}

      {text ? (
        <Section title="The process in words" sub="The same steps as on the map, to read or to copy.">
          {p.askNow}
          <FoldList>
            <Fold title={wt('around.runsTitle')} note={String(text.runs.length)} open={p.touring || undefined}>
              {text.runs.length ? <Runs runs={text.runs} say={say} here={p.here} /> : <p className="m-0">{wt('around.runsNone')}</p>}
              {text.testData ? (
                <p className="u3-sub" data-around-test-data="">
                  <WithLines text={text.testData.text} lines={text.testData.anchor} />
                </p>
              ) : null}
            </Fold>
            <Fold title={wt('around.whyTitle')} data-around-why="">
              {text.why.sentences.length || text.why.authorClaim ? (
                <>
                  <Statements
                    items={[
                      ...text.why.sentences.map((s) => ({ key: s.anchor + s.text, text: s.text, lines: s.anchor })),
                      ...(text.why.authorClaim ? [{ key: 'author', title: AUTHOR_CLAIM_LABEL, text: `“${text.why.authorClaim.text}”`, lines: text.why.authorClaim.anchor, 'data-around-author-claim': '' }] : []),
                    ]}
                  />
                  <p className="u3-sub" data-around-caution="">
                    {WHY_CAUTION}
                  </p>
                </>
              ) : (
                <p className="m-0">{wt('around.whyNone')}</p>
              )}
            </Fold>
          </FoldList>
        </Section>
      ) : null}

      {p.more}

      {p.touring || p.closing === false ? null : (
        <Closing
          data-analyze-endings="full"
          title="That is the whole program."
          text={p.redesign.href ? 'You can stop here and share it with your team, or continue and decide what the new solution should do differently.' : (p.redesign.note ?? 'You can stop here and share it with your team.')}
          actions={
            <>
              {p.otherHref ? (
                <UiButton href={p.otherHref} data-analyze-ending-open="another">
                  Another program
                </UiButton>
              ) : null}
              {p.shareHref ? (
                <UiButton account variant={p.redesign.href ? 'secondary' : 'primary'} href={p.shareHref} icon={<ClipboardList size={20} aria-hidden={true} />} data-analyze-ending-open="handover">
                  Share this summary
                </UiButton>
              ) : null}
              {p.redesign.href ? (
                <UiButton variant="primary" href={p.redesign.href} iconEnd={<ArrowRight size={20} aria-hidden={true} />} data-analyze-ending-open="redesign">
                  Re-design this process
                </UiButton>
              ) : null}
            </>
          }
        />
      )}
      <FootNotes items={['Read from the program code. No case data was used.', 'What could not be read with certainty is listed in the IT view.']} />
    </div>
  );
}

/** The heading of the map. A purpose that starts with a verb ("Simulates …") or a long one does not fit into "How … runs". */
function howItRuns(title: string): string {
  return title.length > 48 || /^[A-Z][a-z]+[^s\W]s\s/.test(title) ? 'How it runs, step by step' : `How ${title} runs`;
}
