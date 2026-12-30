'use client';

import React, { useMemo, useState } from 'react';
import { AppWindow, ArrowLeftRight, ArrowRight, ChevronDown, CircleDashed, CircleHelp, ClipboardCheck, Database, FileQuestion, KeyRound, ListChecks, ListOrdered, LogIn, PencilLine, Printer, Route, ScrollText, SlidersHorizontal, User, UserCheck, Users, Workflow } from 'lucide-react';
import { AnswerField, AnswerRow, Closing, CompareTable, Fold, FootNotes, Honest, LineChip, AnsweredMeter, Opening, Question, Questions, RestHead, Section, StepPicture, TalkCards, TextButton, UiButton, WayTabs, Why, jumpTo, type OptionItem, type TalkItem } from '@/components/ui393';
import CcMessageStrip from '@/components/cc/MessageStrip';
import { WordedChip } from '@/components/workspace/WordedText';
import { MAX_STATE_NOTE } from '@/lib/process-states';
import { RULE_QUESTIONS_ID, architectureOptions, questionChoices, type QuestionAnswer } from '@/lib/rule-questions';
import { PROPOSAL_WORDS, WAY_WORDS, compareLines, effectOf, listWords, unreadSentence, type CompareLine, type DesignWay, type RuleBoard, type RuleItem } from '@/lib/design-view';
import { calmText } from '@/lib/design-contract-words';
import type { ExplainedSentence } from '@/lib/abap/business-rule-set-explain';
import type { DesignRules, DesignViewContext } from './design-screen';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const ICON: Record<CompareLine['icon'], React.ReactNode> = {
  input: <LogIn aria-hidden={true} />,
  read: <Database aria-hidden={true} />,
  check: <ClipboardCheck aria-hidden={true} />,
  change: <PencilLine aria-hidden={true} />,
  list: <ScrollText aria-hidden={true} />,
  work: <Workflow aria-hidden={true} />,
};

const ANSWERS: ReadonlyArray<{ answer: Exclude<QuestionAnswer, 'unsure'>; label: string; text: string }> = [
  { answer: 'yes', label: 'Keep', text: 'Yes, as it works today' },
  { answer: 'change', label: 'Change', text: 'No, it should be different' },
  { answer: 'drop', label: 'Drop', text: 'Not needed any more' },
];

/** What stands behind a rule: what it does, an example, both sides, where it stands, and its code. */
function MoreAbout({ item, rules }: { item: RuleItem; rules: DesignRules }) {
  const explained = item.ruleIds.map((id) => rules.explanation?.rules.find((r) => r.id === id)).filter((r) => r !== undefined);
  return (
    <div data-question-more="" className="u3-wide">
      {explained.map((e) => {
        const code = rules.rules.find((r) => r.id === e.id);
        const all: ExplainedSentence[] = [e.protects, ...(e.example ? [e.example] : []), ...(e.sides ? [e.sides.holds, e.sides.otherwise] : []), e.where, e.proposal.reason];
        const engine = all.map((s) => rules.say(s.text, s.anchors[0] ?? null)).filter((s) => s.worded);
        return (
          <div key={e.id} data-question-rule={e.id} className="u3-more-rule">
            {all.map((s, i) => {
              const said = rules.say(s.text, s.anchors[0] ?? null);
              return (
                <p key={i} data-question-said={i === 0 ? 'protects' : 'detail'}>
                  {calmText(said.text)} {s.anchors[0] && i < all.length - 1 ? <LineChip lines={s.anchors[0]} /> : null}
                  <WordedChip said={said} />
                </p>
              );
            })}
            {code ? (
              <p>
                <b>{code.id}</b> <code>{code.code}</code>
              </p>
            ) : null}
            {engine.length > 0 ? (
              <Fold title="As read from the code" note={String(engine.length)}>
                {engine.map((s, i) => (
                  <p key={i} data-worded-engine-sentence="">
                    {s.engine}
                  </p>
                ))}
              </Fold>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** The answers of one rule or question, and the short text some of them need. One state machine for card and row. */
function useAnswer(item: RuleItem, rules: DesignRules) {
  const [asking, setAsking] = useState<'change' | 'unsure' | null>(null);
  const [more, setMore] = useState(false);
  const record = (answer: QuestionAnswer, text: string) => {
    setAsking(null);
    rules.onRecord(questionChoices(item, answer, text));
  };
  const picked = asking === 'change' ? 'change' : item.answer === 'unsure' ? null : item.answer;
  const options: OptionItem[] = ANSWERS.map((o) => ({
    key: o.answer,
    label: o.label,
    text: o.text,
    onPick: rules.owner ? () => (o.answer === 'change' ? setAsking('change') : record(o.answer, '')) : undefined,
    data: rules.owner ? { 'data-question-pick': o.answer } : undefined,
  }));
  const field = asking ? (
    <AnswerField
      key={asking}
      label={asking === 'change' ? 'What should apply instead?' : 'Who can answer it?'}
      placeholder={asking === 'change' ? 'For example 500 EUR' : 'For example purchasing'}
      save="Save"
      maxLength={MAX_STATE_NOTE - 32}
      initial={asking === item.answer ? (item.text ?? '') : ''}
      busy={rules.busy}
      onSave={(text) => record(asking, text)}
      onCancel={() => setAsking(null)}
      data-question-form={asking}
    />
  ) : null;
  const pass = rules.owner ? (
    <TextButton onClick={() => setAsking('unsure')} data-question-pick="unsure">
      Somebody else has to answer this
    </TextButton>
  ) : null;
  const toggle = (long: boolean) => (
    <TextButton onClick={() => setMore((m) => !m)} data-question-more-toggle="">
      {long ? `${more ? 'Less' : 'More'} about this rule` : more ? 'Less' : 'More'}
    </TextButton>
  );
  return { options, picked, field, pass, toggle, more: more ? <MoreAbout item={item} rules={rules} /> : null };
}

/** The statement without "(line 449)": the line stands beside it as a chip. */
const ruleTitle = (text: string) => calmText(text).replace(/ \(lines? [\d–-]+\)/g, '');

const marks = (item: RuleItem) => ({ 'data-question': item.key, 'data-question-rules': item.ruleIds.join(' '), 'data-question-answer': item.answer ?? 'none' });

function Numbered({ item, n, rules }: { item: RuleItem; n: number; rules: DesignRules }) {
  const a = useAnswer(item, rules);
  const effect = effectOf(item);
  const said = rules.say(item.title.text, item.title.anchors[0] ?? null);
  const why = item.reason ? rules.say(item.reason.text, item.reason.anchors[0] ?? null) : null;
  return (
    <Question
      {...marks(item)}
      id={`question-${item.key}`}
      n={n}
      label={`Answer to question ${n}`}
      title={
        <>
          {ruleTitle(said.text)}
          {item.title.anchors.slice(0, 2).map((l) => (
            <React.Fragment key={l.lineStart}>
              {' '}
              <LineChip lines={l} />
            </React.Fragment>
          ))}
          <WordedChip said={said} />
        </>
      }
      text={
        <>
          <b data-question-ask="">{item.ask}</b> {calmText(why?.text)}
          {item.customerText ? <span data-customer-text=""> {item.customerText}</span> : null}
        </>
      }
      options={a.options}
      picked={a.picked}
      disabled={rules.busy}
      open={effect.open}
      effectIcon={effect.open ? <CircleDashed aria-hidden={true} /> : <ArrowRight aria-hidden={true} />}
      effect={effect.text}
    >
      {a.field}
      <p className="u3-qq-more">
        {a.pass}
        {a.toggle(true)}
      </p>
      {a.more}
    </Question>
  );
}

function Row({ item, rules }: { item: RuleItem; rules: DesignRules }) {
  const a = useAnswer(item, rules);
  const said = rules.say(item.title.text, item.title.anchors[0] ?? null);
  const effect = effectOf(item);
  return (
    <AnswerRow
      {...marks(item)}
      title={
        <>
          {ruleTitle(said.text)}{' '}
          {item.title.anchors.slice(0, 2).map((l) => (
            <React.Fragment key={l.lineStart}>
              <LineChip lines={l} />{' '}
            </React.Fragment>
          ))}
          <WordedChip said={said} />
        </>
      }
      label={said.text}
      suggestion={
        <>
          Our suggestion: {PROPOSAL_WORDS[item.proposal]}. {a.toggle(false)}
        </>
      }
      options={rules.owner ? a.options : []}
      picked={a.picked}
      disabled={rules.busy}
      note={rules.owner ? (item.answer === 'change' || item.answer === 'unsure' ? effect.text : null) : effect.text}
    >
      {a.field ? <div className="u3-wide">{a.field}</div> : null}
      {a.more ? (
        <div className="u3-wide">
          {a.more}
          {a.pass}
        </div>
      ) : null}
    </AnswerRow>
  );
}

const LONG = 8;
function RowGroup({ group, rules, open }: { group: RuleBoard['groups'][number]; rules: DesignRules; open: boolean }) {
  const [all, setAll] = useState(false);
  const shown = all ? group.items : group.items.slice(0, LONG);
  return (
    <Fold title={group.title} note={group.open ? `${group.open} of ${group.rules} open` : `All ${group.rules} answered`} open={open} data-rule-group={group.key}>
      {shown.map((i) => (
        <Row key={i.key} item={i} rules={rules} />
      ))}
      {group.items.length > shown.length ? (
        <p className="u3-qq-more">
          <TextButton onClick={() => setAll(true)}>Show all {group.items.length}</TextButton>
        </p>
      ) : null}
    </Fold>
  );
}

export default function DesignBusiness({ ctx, board }: { ctx: DesignViewContext; board: RuleBoard }) {
  const { screen, way, setWay } = ctx;
  const { reading, rules, hrefs, decision } = screen;
  const lines = useMemo(() => (reading ? compareLines(reading, way, board, rules.explanation) : []), [reading, way, board, rules.explanation]);
  const options = useMemo(() => (rules.explanation ? architectureOptions(rules.explanation, rules.entries).length : 0), [rules.explanation, rules.entries]);
  const [allSteps, setAllSteps] = useState(false);
  const settings = (rules.explanation?.rules ?? []).filter((r) => r.proposal.kind === 'configure' || r.proposal.kind === 'change-value');
  const n = board.numbered.length;
  const steps = reading?.steps.length ?? 0;
  const cap = reading?.route === 'cap';
  const words = WAY_WORDS[way];
  const decided = decision.case !== 'none';

  const place = !reading?.route ? 'It is not decided where it would run' : cap ? 'It would run beside your SAP system' : 'It would run on your SAP system';
  const lead = [
    way === 'rebuild' ? `The same process, as an app ${cap ? 'beside' : 'inside'} SAP.` : words.means[0],
    settings.length > 0 && way === 'rebuild' ? 'Limits you keep can become settings.' : '',
    rules.state === 'reading' ? 'The rules are being read from the code.' : rules.state === 'failed' ? 'The rules could not be read here, so this page cannot say which questions are open.' : n > 0 ? `${plural(n, 'question covers', 'questions cover')} ${new Set(board.numbered.flatMap((q) => q.ruleIds)).size} of the ${board.total} rules, and only you can answer ${n === 1 ? 'it' : 'them'}.` : board.total > 0 ? `${plural(board.total, 'rule was', 'rules were')} read from the code. None of them needs a new decision first.` : 'No rule was found in the code, so nothing has to be answered.',
  ]
    .filter(Boolean)
    .join(' ');

  const facts = [
    { icon: <Route aria-hidden={true} />, title: place, text: decided ? `Decided: ${decision.label}.` : 'The code points there, nobody has decided yet.' },
    ...(board.total > 0
      ? [
          {
            icon: <ListChecks aria-hidden={true} />,
            title: board.numberedOpen > 0 ? `${plural(board.numberedOpen, 'question needs', 'questions need')} your answer` : board.open > 0 ? 'No question is waiting for you' : 'All rules are answered',
            text: `${board.answered} of ${board.total} rules answered so far.`,
          },
        ]
      : []),
    ...(steps > 0 ? [{ icon: <ListOrdered aria-hidden={true} />, title: steps === 1 ? 'The one step stays' : `The ${steps} steps stay in their order`, text: 'What changes inside each step is shown below.' }] : []),
    ...(reading && reading.unread.length > 0
      ? [{ icon: <FileQuestion aria-hidden={true} />, title: 'Not everything could be read', text: `${unreadSentence(reading.unread)} If rules are in there, this design does not know them.`, lines: reading.unread.slice(0, 3).map((u) => ({ lineStart: u.line, lineEnd: u.line })) }]
      : reading
        ? [{ icon: <FileQuestion aria-hidden={true} />, title: 'The whole program was read', text: `${reading.lineCount} lines, with every file it needs.` }]
        : []),
  ];

  const people: TalkItem[] = [];
  if (reading && reading.inputs.length > 0)
    people.push({
      picture: <StepPicture nodes={[{ icon: <User />, label: 'who asks' }, { icon: <AppWindow />, label: 'one page' }]} />,
      title: 'The person who starts it',
      text: reading.list.length > 0 ? 'Today they fill in a classic SAP screen, and the result is a list that is gone afterwards.' : 'Today they fill in a classic SAP screen.',
      lines: reading.list.length > 0 ? reading.list : reading.inputs,
      ask: reading.list.length > 0 ? 'one page with every result and its reason.' : 'the same input on one page.',
      askLabel: 'New',
    });
  if (reading)
    people.push(
      reading.authority.checks.length > 0
        ? {
            picture: <StepPicture nodes={[{ icon: <UserCheck />, label: 'who may' }, { icon: <KeyRound />, label: 'permission' }]} />,
            title: 'The person who may use it',
            text: reading.authority.objects.length > 0 ? `Today the program asks for the permission ${listWords(reading.authority.objects)}.` : 'Today the program checks a permission.',
            lines: reading.authority.at.slice(0, 2).map((l) => ({ lineStart: l, lineEnd: l })),
            ask: 'nobody may use it until your IT has assigned the permission again.',
            askLabel: 'New',
          }
        : {
            picture: <StepPicture links={['dashed']} nodes={[{ icon: <User />, label: 'who may?' }, { icon: <KeyRound />, label: 'not checked', tone: 'muted' }]} />,
            title: 'The person who may use it',
            text: 'Today the program does not check who starts it. No permission check was found in the code.',
            ask: 'somebody has to say who may use it.',
            askLabel: 'New',
          },
    );
  if (settings.length > 0)
    people.push({
      picture: <StepPicture nodes={[{ icon: <Users />, label: 'department' }, { icon: <SlidersHorizontal />, label: 'settings' }]} />,
      title: 'The people who set the limits',
      text: `Today ${settings.length === 1 ? 'one value is' : `${settings.length} values are`} written into the program. A new one needs a developer.`,
      lines: settings.slice(0, 2).map((r) => r.protects.anchors[0]),
      ask: 'they are changed on a settings page, if you keep them as settings.',
      askLabel: 'New',
    });

  const SHOWN = 14;
  const rows = allSteps ? lines : lines.slice(0, SHOWN);
  return (
    <>
      <Opening
        data-design-opening="business"
        eyebrow={screen.name}
        title={way === 'rebuild' ? 'How would the new solution look?' : way === 'standard' ? 'What would SAP standard mean for you?' : way === 'keep' ? 'What changes if you keep it?' : 'What stops if you switch it off?'}
        lead={lead}
        actions={
          <>
            {board.total > 0 ? (
              <UiButton variant="primary" jump="design-questions" icon={<ListChecks aria-hidden={true} />}>
                {board.numberedOpen > 0 ? `Answer ${board.numberedOpen === 1 ? 'the question' : `the ${board.numberedOpen} questions`}` : 'Look through the rules'}
              </UiButton>
            ) : null}
            {lines.length > 0 ? (
              <UiButton jump="design-board" variant={board.total > 0 ? 'secondary' : 'primary'} icon={<ArrowLeftRight aria-hidden={true} />}>
                Compare old and new
              </UiButton>
            ) : null}
          </>
        }
        factsTitle="What the design rests on"
        facts={facts}
      />

      <Section id="design-questions" data-shot="design-question" title={board.total > 0 ? `${plural(board.total, 'rule', 'rules')}: keep, change or drop` : 'The rules of the program'} sub={board.total > 0 ? `One click each. What you leave open is built as it works today and marked as open. ${rules.note ?? 'You can change an answer at any time.'}` : undefined}>
        <div id={RULE_QUESTIONS_ID} data-rule-questions="" data-answered={board.answered} data-total={board.total}>
          {rules.error ? (
            <div className="mb-4">
              <CcMessageStrip state="error" announce headline="Your answer was not saved.">
                {rules.error}
              </CcMessageStrip>
            </div>
          ) : null}
          {rules.state === 'reading' ? (
            <Honest icon={<ListChecks aria-hidden={true} />} title="The rules are being read" text="They come from the program code, in this browser. This takes a few seconds for a long program." />
          ) : rules.state === 'failed' ? (
            <Honest icon={<ListChecks aria-hidden={true} />} title="The rules could not be read" text="The program code of this project could not be read here. The other parts of this page are not affected." />
          ) : board.total === 0 ? (
            <Honest icon={<ListChecks aria-hidden={true} />} title="No rule was found" text="The code of this program sets no limit and tells no cases apart. There is nothing to answer." />
          ) : (
            <Questions
              meter={
                <AnsweredMeter
                  done={board.answered}
                  of={board.total}
                  label={`of ${plural(board.total, 'rule', 'rules')} answered`}
                  parts={[
                    { key: 'keep', count: board.kept, label: 'keep' },
                    { key: 'change', count: board.changed, label: 'change' },
                    { key: 'drop', count: board.dropped, label: 'drop' },
                  ]}
                  open={{ count: board.open, label: 'open' }}
                />
              }
              title={n > 0 ? (n === 1 ? 'This one needs your answer' : `These ${n} need your answer`) : undefined}
            >
              {rules.ask}
              {!rules.owner ? <p className="u3-qs-note">Only the owner of this project answers. You see what is on record.</p> : null}
              {board.numbered.map((q, i) => (
                <Numbered key={q.key} item={q} n={i + 1} rules={rules} />
              ))}
              {board.groups.length > 0 ? (
                <>
                  <RestHead
                    title={n > 0 ? `The other ${board.rest} can stay as they are` : `${board.rest === 1 ? 'It' : 'They'} can stay as ${board.rest === 1 ? 'it is' : 'they are'}`}
                    text={rules.owner ? 'Look through them, or keep them all with one click.' : 'What the program does today, with our suggestion.'}
                    action={
                      rules.owner ? (
                        <UiButton variant="secondary" disabled={board.acceptRest.length === 0} busy={rules.busy} onClick={() => rules.onRecord(board.acceptRest)} data-questions-accept="">
                          {board.acceptRest.length === 0 ? `All ${board.rest} answered` : board.acceptRest.length === board.rest ? `Keep all ${board.rest}` : `Keep the other ${board.acceptRest.length}`}
                        </UiButton>
                      ) : undefined
                    }
                  />
                  {board.groups.map((g, i) => (
                    <RowGroup key={g.key} group={g} rules={rules} open={i === 0} />
                  ))}
                </>
              ) : null}
              {rules.registerHref ? (
                <p className="u3-qs-note" data-architecture-pointer="">
                  {options > 0 ? `${plural(options, 'rule you kept', 'rules you kept')} could become a setting or SAP standard. IT takes that up in the rule register.` : 'Every rule with its code stands in the rule register.'}{' '}
                  <a href={rules.registerHref} className="u3-link" data-questions-register="">
                    Open the rule register
                  </a>
                </p>
              ) : null}
            </Questions>
          )}
        </div>
      </Section>

      <Section id="design-board" title="Old way and new way, side by side" sub={words.sub}>
        <div id="architect-sign-off">
          <WayTabs<DesignWay>
            label="The four ways"
            value={way}
            onPick={setWay}
            options={(['rebuild', 'standard', 'keep', 'retire'] as const).map((w) => ({
              value: w,
              title: WAY_WORDS[w].title,
              text: decision.case === w ? 'Decided' : w === 'rebuild' ? (decided ? 'Not chosen' : 'The code points here') : w === 'standard' ? 'Not checked yet' : w === 'keep' ? 'Nothing is built' : 'If nobody needs it',
            }))}
          />
        </div>
        {lines.length > 0 ? (
          <CompareTable
            data-design-compare={way}
            label={`Every step today and ${words.head.toLowerCase()}`}
            heads={['Step', 'Today', words.head]}
            rows={rows.map((l) => ({
              key: l.key,
              icon: ICON[l.icon],
              title: l.title,
              before: l.before,
              lines: l.lines,
              after: l.after,
              open: l.mark === 'question',
              mark:
                way !== 'rebuild' ? null : l.question ? (
                  <>
                    Your answer decides: <TextButton onClick={() => jumpTo(`question-${l.question!.key}`)}>question {l.question.n}</TextButton>
                  </>
                ) : l.mark === 'changes' ? (
                  'Changes'
                ) : (
                  'Stays'
                ),
            }))}
            more={
              lines.length > rows.length ? (
                <p className="u3-qq-more">
                  <TextButton onClick={() => setAllSteps(true)}>Show all {lines.length} steps</TextButton>
                </p>
              ) : undefined
            }
          />
        ) : screen.readingState === 'reading' ? (
          <Honest icon={<ChevronDown aria-hidden={true} />} title="The steps are being read" text="They come from the program code, in this browser." />
        ) : (
          <Honest icon={<ListOrdered aria-hidden={true} />} title="No steps to compare" text={typeof screen.readingState === 'object' ? screen.readingState.reason : 'The program code shows no steps this page could compare.'} />
        )}
        {way !== 'rebuild' ? (
          <div className="mt-5">
            <Why icon={<CircleHelp aria-hidden={true} />} title={`What “${words.title}” means`} reasons={words.means.map((text) => ({ text }))} />
          </div>
        ) : null}
      </Section>

      {way === 'rebuild' && people.length > 0 ? (
        <Section id="design-people" title="What changes for the people" sub="Read from what the program does today.">
          <TalkCards items={people} />
        </Section>
      ) : null}

      {way === 'rebuild' ? (
        <Closing
          title={board.open > 0 ? 'You can go on with open questions.' : 'The design is ready for a first draft.'}
          text={board.total === 0 ? 'The code asks nothing of the department.' : board.open > 0 ? `${board.open} of ${plural(board.total, 'rule is', 'rules are')} open. The new code treats them as today and marks them as open.` : `All ${plural(board.total, 'rule is', 'rules are')} answered. The new code follows your answers.`}
          note={screen.decideFirst?.text}
          actions={
            <>
              <UiButton icon={<Printer aria-hidden={true} />} onClick={() => window.print()}>
                Print for the meeting
              </UiButton>
              <UiButton href={hrefs.build} variant={screen.document.writeHref || screen.decideFirst ? 'secondary' : 'primary'} iconEnd={<ArrowRight aria-hidden={true} />}>
                Go to the new code
              </UiButton>
              {screen.decideFirst ? (
                <UiButton href={hrefs.decide} variant="primary" iconEnd={<ArrowRight aria-hidden={true} />} data-design-decide-first="">
                  {screen.decideFirst.label}
                </UiButton>
              ) : screen.document.writeHref ? (
                <UiButton href={screen.document.writeHref} variant="primary" icon={<PencilLine aria-hidden={true} />} data-design-write-link="">
                  Write the design
                </UiButton>
              ) : null}
            </>
          }
        />
      ) : (
        <Closing
          title="Nothing to build on this way."
          text="The way you choose is recorded on the Decide page. Your answers to the rules are kept."
          actions={
            <>
              <UiButton icon={<Printer aria-hidden={true} />} onClick={() => window.print()}>
                Print for the meeting
              </UiButton>
              <UiButton href={hrefs.decide} variant="primary" iconEnd={<ArrowRight aria-hidden={true} />}>
                Open Decide
              </UiButton>
            </>
          }
        />
      )}
      <FootNotes items={['Read from the program code. A design, not a finished solution.', 'Your answers are your own statement, not an approval.']} />
    </>
  );
}

