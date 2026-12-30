'use client';

import React from 'react';
import { Activity, Archive, ArrowRight, Check, CircleHelp, Compass, Flag, Hammer, PhoneCall, Power, Printer, Puzzle, Route, Undo2, Users } from 'lucide-react';
import {
  AskList,
  Choice,
  Closing,
  CompareWays,
  DefList,
  Fold,
  FoldList,
  FootNotes,
  NextStations,
  Opening,
  PickRow,
  PickedBox,
  Pill,
  ResultStrip,
  Section,
  TextArea,
  UiButton,
  WayDetail,
  WayPicker,
  WithLines,
} from '@/components/ui393';
import CcMessageStrip from '@/components/cc/MessageStrip';
import { ROUTE_WORDS } from '@/lib/decide';
import {
  NEXT_TITLE,
  WAY_LEAD,
  compareRows,
  compareSub,
  howItPoints,
  weighsOnly,
  knownFunctions,
  measuredUse,
  notRead,
  readingOf,
  reasonsOf,
  saysDecide,
  shortWay,
  stationsOf,
  type Answer,
  type AnswerKey,
  type Answers,
  type DecideFacts,
} from '@/lib/decide-view';
import { DECISION_OPTIONS, DECISION_OPTION_LABELS, type DecisionOption } from '@/lib/decision-options';
import type { TargetArchitectureCode } from '@/lib/project-commands';
import { REDESIGN_DECIDE_ID } from '@/lib/redesign';

/**
 * Decide (3.9.3, mock-up `decide.html`): what should happen to this program. One pure view for the product and the demo:
 * it shows the four ways with their reasons and says which one a person picked; recording, taking back and reading the
 * record are the page's. Looking at a way changes nothing. The three answers live on the page only: they move the
 * reasons, they are never stored and never sent.
 */
export interface DecideViewProps {
  programName: string;
  facts: DecideFacts;
  /** The way looked at. */
  at: DecisionOption;
  onLook: (way: DecisionOption) => void;
  /** Said above the button: the page moved, a write was refused. */
  refusal: { headline: string; sentence: string } | null;
  pick: {
    /** Absent for a reader who may not choose; `note` then says why. */
    onChoose?: () => void;
    disabled?: boolean;
    busy?: boolean;
    /** Beside the button; the standard sentence without it. */
    note?: string;
    /** One sentence this choice needs, and why. */
    reason?: { label: string; help: string; value: string; onChange: (value: string) => void };
  };
  /** The choice on record. */
  picked: { text: string; outdated: string | null; onUndo?: () => void; busy?: boolean } | null;
  /** The way to rebuild; `onPick` absent where nothing can be changed. */
  route: { options: readonly TargetArchitectureCode[]; onPick?: (route: TargetArchitectureCode) => void; note: string; changeHref?: string };
  /** The questions of the code to the business, for a Rebuild. */
  questions: { title: string; note?: string; children: React.ReactNode } | null;
  /** Where the check against SAP standard is prepared. */
  checkHref: string | null;
  kept: { account: string; rests: string; reason: string | null; history: ReadonlyArray<{ at: string; text: string }>; record?: React.ReactNode };
  economicsHref: string;
  designHref: string;
  /** The one next action after a choice, where it is not "Continue to Design". */
  next?: { action: React.ReactNode; text: string };
  edition: string | null;
  strips?: React.ReactNode;
}

const ICON: Readonly<Record<DecisionOption, React.ReactNode>> = {
  keep: <Archive size={20} aria-hidden={true} />,
  rebuild: <Hammer size={20} aria-hidden={true} />,
  standard: <Puzzle size={20} aria-hidden={true} />,
  retire: <Power size={20} aria-hidden={true} />,
};
const FACT_ICON = {
  points: <Compass size={20} aria-hidden={true} />,
  standard: <Puzzle size={20} aria-hidden={true} />,
  used: <Users size={20} aria-hidden={true} />,
  stand: <Flag size={20} aria-hidden={true} />,
} as const;
const QUESTIONS: ReadonlyArray<{ key: AnswerKey; icon: React.ReactNode; title: string; text: string; unknown: string }> = [
  { key: 'standard', icon: <Puzzle size={20} aria-hidden={true} />, title: 'Does your SAP standard do this work?', text: 'The people who do the work and your SAP consultant can check it. This answer changes the most.', unknown: 'Not checked' },
  { key: 'used', icon: <Activity size={20} aria-hidden={true} />, title: 'Does anyone still use the program?', text: 'IT operations can read it from the usage figures in SAP.', unknown: 'Not known' },
  { key: 'called', icon: <PhoneCall size={20} aria-hidden={true} />, title: 'Do other programs call it?', text: 'Your developers can look it up in the SAP system. Only this one program was read here.', unknown: 'Not known' },
];
const CLICK = 'One click. It records only your choice, for your account. Nothing in your SAP system changes, and you can take it back.';

/** The page before there is a signed analysis: the same question, and what has to come first. */
export function DecideBeforeRun({ programName, analyzeHref }: { programName: string; analyzeHref: string }) {
  return (
    <Opening
      eyebrow={programName}
      title="What should happen to this program?"
      lead="The reasons for each way come from the analysis. This version of the program has none yet, so nothing can be weighed or chosen."
      actions={
        <UiButton variant="primary" iconEnd={<ArrowRight />} href={analyzeHref}>
          Open Analyze
        </UiButton>
      }
      factsTitle="The four ways"
      facts={DECISION_OPTIONS.map((o) => ({ icon: ICON[o], title: DECISION_OPTION_LABELS[o], text: WAY_LEAD[o] }))}
    />
  );
}

export default function DecideView(p: DecideViewProps) {
  const { at, onLook, facts } = p;
  const [given, setGiven] = React.useState<Answers>({ standard: '?', used: '?', called: '?' });
  const reading = readingOf(facts.findings);
  const weighs = weighsOnly(facts);
  const say = saysDecide(facts, given, reading);
  const reasons = reasonsOf(at, facts, say.answers, reading);
  const measured = measuredUse(facts.cards);
  const known = knownFunctions(facts);
  const chosen = facts.chosen;
  const name = DECISION_OPTION_LABELS[at];
  const rows = compareRows(facts, reading);
  const next = stationsOf(at, reading);
  const rebuildChosen = chosen === 'rebuild';
  // After a choice is recorded or taken back, the button that did it is gone: the focus goes to what took its place.
  const foot = React.useRef<HTMLDivElement>(null);
  const before = React.useRef(chosen);
  React.useEffect(() => {
    if (before.current === chosen) return;
    before.current = chosen;
    foot.current?.querySelector<HTMLElement>('button, a')?.focus({ preventScroll: true });
  }, [chosen]);

  return (
    <div data-decide="" data-decide-choice={chosen ?? 'none'} data-decide-points={say.points ?? 'none'}>
      {p.strips}
      <Opening
        eyebrow={p.programName}
        title="What should happen to this program?"
        lead={<span data-decide-lead="">{say.lead}</span>}
        actions={
          <>
            <UiButton variant="primary" icon={<Route />} jump={REDESIGN_DECIDE_ID}>
              Look at the four ways
            </UiButton>
            <UiButton variant="secondary" icon={<CircleHelp />} jump="decide-open">
              What is still open?
            </UiButton>
          </>
        }
        factsTitle="Where the decision stands"
        facts={say.facts.map((f) => ({ icon: FACT_ICON[f.key], title: f.title, text: f.text }))}
      />

      <Section id={REDESIGN_DECIDE_ID} data-shot="decide-ways" title="Four ways, with the reasons" sub="Look at each one. Looking changes nothing. Only the green button records your choice.">
        <WayPicker
          label="The four ways"
          value={at}
          onPick={onLook}
          ways={DECISION_OPTIONS.map((o) => ({
            key: o,
            icon: ICON[o],
            title: DECISION_OPTION_LABELS[o],
            sub: facts.cost.cost[o] ?? 'Not priced yet',
            note: say.note(o),
            noteIcon: chosen === o ? <Check aria-hidden={true} /> : say.points === o ? <Compass aria-hidden={true} /> : undefined,
          }))}
        >
          <WayDetail
            title={name}
            badge={say.points === at ? <Pill tone="info">{say.said ? 'With your answers, points here' : 'The evidence points here'}</Pill> : undefined}
            lead={WAY_LEAD[at]}
            groups={[
              { kind: 'for', title: 'Speaks for it', items: reasons.for },
              { kind: 'against', title: 'Speaks against it', items: reasons.against },
              { kind: 'open', title: 'Not known yet', items: reasons.open },
            ]}
          >
            {at === 'rebuild' ? (
              <>
                <Fold title="Where it is built" note={facts.route ? ROUTE_WORDS[facts.route] ?? facts.route : 'Not chosen yet'} open={facts.route === null || undefined} data-decide-route={facts.route ?? ''}>
                  <p className="u3-prose">{p.route.note}</p>
                  {p.route.onPick && !p.picked ? (
                    <Choice
                      label="Where it is built"
                      showLabel={false}
                      value={(facts.route ?? '') as TargetArchitectureCode}
                      options={p.route.options.map((r) => ({ value: r, label: ROUTE_WORDS[r] ?? r }))}
                      onChange={p.route.onPick}
                    />
                  ) : null}
                  {p.picked && p.route.changeHref ? (
                    <UiButton href={p.route.changeHref} data-decide-change-route="">
                      Change the route in Design
                    </UiButton>
                  ) : null}
                </Fold>
                {p.questions ? (
                  <Fold title={p.questions.title} note={p.questions.note} data-decide-questions="">
                    {p.questions.children}
                  </Fold>
                ) : null}
              </>
            ) : null}
            {at === 'standard' ? (
              <Fold title="How to find out whether the standard fits" data-decide-standard="">
                {known.length > 0 ? (
                  <>
                    <p className="u3-prose">In our library, {known.length === 1 ? 'this function of SAP standard looks' : 'these functions of SAP standard look'} like what the program does:</p>
                    <ul className="u3-num" data-marks="none" data-decide-known={String(known.length)}>
                      {known.map((k) => (
                        <li key={k.name}>
                          <b>{k.name}.</b> <WithLines text={k.does} lines={k.lines} />
                          {k.check ? <span className="block">To check: {k.check}</span> : null}
                          {k.sources.length > 0 ? (
                            <span className="block" data-decide-source="">
                              Known from:{' '}
                              {k.sources.map((s, i) => (
                                <React.Fragment key={`${s.label}${s.url}`}>
                                  {i > 0 ? ', ' : ''}
                                  {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{s.label}</a> : s.label}
                                </React.Fragment>
                              ))}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="u3-prose" data-decide-known="0">
                    {!facts.findings ? 'The findings could not be read.' : facts.findings.standard?.sentence ?? 'This analysis was made before we compared programs with SAP functions. Run the analysis again to see the answer here.'}
                  </p>
                )}
                <p className="u3-prose mt-3">
                  <b>How to check it</b>
                </p>
                <ol className="u3-num">
                  <li>Sit down with the people who own the process.</li>
                  <li>Compare what the program does with the scope items SAP describes for it.</li>
                  <li>If the standard fits, come back and choose this way.</li>
                </ol>
                <p className="u3-prose mt-3">Which functions your company uses, and what your licence includes, is not in the code. Nothing here says that SAP standard covers the work.</p>
                {p.checkHref ? (
                  <div className="mt-4">
                    <UiButton href={p.checkHref} iconEnd={<ArrowRight />} data-standard-note-check="">
                      Prepare the check
                    </UiButton>
                  </div>
                ) : null}
              </Fold>
            ) : null}
            <div ref={foot} data-decide-foot="">
              {p.refusal ? (
                <div className="my-4" data-decide-refusal="">
                  <CcMessageStrip state="error" headline={p.refusal.headline} announce={true}>
                    {p.refusal.sentence}
                  </CcMessageStrip>
                </div>
              ) : null}
              {chosen === at && p.picked ? (
                <PickedBox
                  data-decide-picked={at}
                  data-decide-outdated={p.picked.outdated ? '' : undefined}
                  title={`Your choice: ${name}`}
                  text={
                    <>
                      {p.picked.outdated ? <>{p.picked.outdated} </> : null}
                      {p.picked.text}
                    </>
                  }
                  actions={
                    p.picked.onUndo ? (
                      <UiButton icon={<Undo2 />} onClick={p.picked.onUndo} busy={p.picked.busy} data-decide-withdraw="">
                        {p.picked.outdated ? 'Take it back and choose again' : 'Take it back'}
                      </UiButton>
                    ) : undefined
                  }
                />
              ) : (
                <>
                  {p.pick.reason ? (
                    <div className="pt-2 pb-4" data-decide-reason="">
                      <TextArea label={p.pick.reason.label} hint={p.pick.reason.help} value={p.pick.reason.value} onChange={p.pick.reason.onChange} required maxLength={4000} />
                    </div>
                  ) : null}
                  <PickRow
                    data-decide-pick=""
                    action={
                      p.pick.onChoose ? (
                        <UiButton variant="primary" account onClick={p.pick.onChoose} disabled={p.pick.disabled} busy={p.pick.busy} data-decide-record={at}>
                          {chosen ? 'Change to' : 'Choose'} {name}
                        </UiButton>
                      ) : null
                    }
                  >
                    {p.pick.note ?? (p.pick.reason ? CLICK.replace('only your choice', 'your choice and the reason you wrote') : CLICK)}
                  </PickRow>
                </>
              )}
            </div>
          </WayDetail>
        </WayPicker>
      </Section>

      <Section title={NEXT_TITLE[at]} sub="Each step says who does it. The old program keeps running until your own IT switches it off." data-decide-stations={at}>
        <NextStations items={next.items} note={next.note} />
      </Section>

      <Section id="decide-open" title="Three answers that can change the picture" sub="The code cannot give them. Answer what you know and the reasons above change at once. You can also choose without them.">
        <AskList
          items={QUESTIONS.map((q) => ({
            mark: q.icon,
            title: q.title,
            text: q.key === 'used' && measured ? 'The usage figures you imported answer this.' : q.text,
            side:
              q.key === 'used' && measured ? (
                <Pill>{measured === 'y' ? 'Yes, it is used' : 'No use measured'}</Pill>
              ) : (
                <div data-decide-answer={q.key}>
                  <Choice<Answer>
                    label={q.title}
                    showLabel={false}
                    value={given[q.key]}
                    options={[
                      { value: '?', label: q.unknown },
                      { value: 'y', label: 'Yes' },
                      { value: 'n', label: 'No' },
                    ]}
                    onChange={(v) => setGiven({ ...given, [q.key]: v })}
                  />
                </div>
              ),
          }))}
        >
          <ResultStrip live data-decide-answers="">
            {say.answersLine}
          </ResultStrip>
        </AskList>
      </Section>

      <Section title="The four ways side by side" sub={compareSub(rows.length)}>
        <CompareWays label="The four ways side by side" ways={DECISION_OPTIONS.map((o) => ({ key: o, title: DECISION_OPTION_LABELS[o], short: shortWay(o) }))} value={at} onPick={onLook} rows={rows} />
      </Section>

      <Section title="Good to know" sub="What is kept, how the evidence is read, and what this page cannot tell you.">
        <FoldList>
          <Fold title="What is kept with your choice" data-decide-record-fold="">
            <DefList
              items={[
                { term: 'Your choice', text: chosen ? `${DECISION_OPTION_LABELS[chosen]}${rebuildChosen && facts.route ? `, ${ROUTE_WORDS[facts.route] ?? facts.route}` : ''}` : 'Nothing chosen yet' },
                { term: 'Account and time', text: p.kept.account },
                { term: 'What it rests on', text: p.kept.rests },
                ...(p.kept.reason ? [{ term: 'Reason', text: p.kept.reason, 'data-decide-kept-reason': '' }] : []),
                { term: 'If the program changes', text: 'A new analysis marks the choice as out of date. It is never changed on its own.' },
                { term: 'The three answers above', text: 'Are not kept. They only move the reasons on this page.' },
                {
                  term: 'History',
                  text:
                    p.kept.history.length === 0 ? (
                      'No entries yet'
                    ) : (
                      <ul className="m-0 list-none p-0" data-decide-timeline="">
                        {p.kept.history.map((h, i) => (
                          <li key={`${h.at}-${i}`}>
                            {h.at} {h.text}
                          </li>
                        ))}
                      </ul>
                    ),
                },
              ]}
              note="The choice is a statement of your account. It is not an approval on behalf of your company. People you invite can read this page but cannot choose."
            />
            {p.kept.record}
          </Fold>
          <Fold title={weighs ? 'How the reasons are found' : 'How the evidence points to one way'}>
            <DefList items={howItPoints(facts, reading)} note={weighs ? 'The code alone puts no way first. Only your answers can do that on this page, and they are not kept.' : 'If no way or more than one way stands out, this page says so and points to none.'} />
          </Fold>
          <Fold title="What could not be read">
            <DefList items={notRead(facts)} />
          </Fold>
        </FoldList>
      </Section>

      <Closing
        data-decide-closing={chosen ?? 'none'}
        title={!chosen ? 'Want to look at the money first?' : rebuildChosen ? 'Next: design the new solution' : 'Next: see what it means in detail'}
        text={
          !chosen
            ? 'Economics shows the cost of the four ways year by year, with your own figures. Your choice can wait.'
            : (p.next?.text ??
              (rebuildChosen
                ? `Design starts with your choice${reading.rules > 0 ? ` and with ${reading.rules === 1 ? 'its one rule' : `the ${reading.rules} rules`}` : ''}. The cost of all four ways stays in Economics.`
                : 'Design shows what your choice means for this program. Nothing is built there. The cost stays in Economics.'))
        }
        actions={
          <>
            <UiButton icon={<Printer />} onClick={() => window.print()}>
              Print for the meeting
            </UiButton>
            {!chosen ? (
              <UiButton variant="primary" iconEnd={<ArrowRight />} href={p.economicsHref} data-decide-economics="">
                Open Economics
              </UiButton>
            ) : (
              (p.next?.action ?? (
                <UiButton variant="primary" iconEnd={<ArrowRight />} href={p.designHref} data-decide-next="design">
                  Continue to Design
                </UiButton>
              ))
            )}
          </>
        }
      />
      <FootNotes
        items={[
          `Reasons read from the program code. Costs are a simulation${facts.cost.basis === 'stored' && !facts.cost.typical ? ' on the figures in Economics' : ' on typical figures'}.`,
          p.edition ? `Target: ${p.edition}.` : 'No SAP edition stated for this project.',
        ]}
      />
    </div>
  );
}
