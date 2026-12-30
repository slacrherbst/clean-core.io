'use client';

import React from 'react';
import { ArrowRight, AppWindow, CalendarDays, Check, CircleHelp, ClipboardCheck, Coins, Copy, FileQuestion, FileText, GitFork, Hammer, Hourglass, ListChecks, PhoneCall, Plug, Printer, Puzzle, RefreshCw, Route, ShieldCheck, SlidersHorizontal, Users } from 'lucide-react';
import { CheckList, Closing, FootNotes, GainLoss, Honest, IconRows, Opening, Pill, Section, StepPicture, TalkCards, UiButton, Why, WithLines, type TalkItem } from '@/components/ui393';
import { WAY_WORDS, goChecks, risksOf, wonAndLost, type ArchitectDecision, type GoCheck, type Risk, type RuleBoard } from '@/lib/design-view';
import type { DesignViewContext } from './design-screen';

const COUNT = ['Nothing', 'One point', 'Two points', 'Three points', 'Four points', 'Five points', 'Six points'];
const CHECK_ICON: Record<GoCheck['key'], React.ReactNode> = {
  standard: <Puzzle aria-hidden={true} />,
  cost: <Coins aria-hidden={true} />,
  way: <Route aria-hidden={true} />,
  rules: <ListChecks aria-hidden={true} />,
  architecture: <GitFork aria-hidden={true} />,
  missing: <FileQuestion aria-hidden={true} />,
};
const RISK_ICON: Record<Risk['key'], React.ReactNode> = {
  price: <Coins aria-hidden={true} />,
  'late-rule': <FileQuestion aria-hidden={true} />,
  effort: <Hourglass aria-hidden={true} />,
  twice: <Copy aria-hidden={true} />,
  callers: <PhoneCall aria-hidden={true} />,
};

export default function DesignManagement({ ctx, board, decisions }: { ctx: DesignViewContext; board: RuleBoard; decisions: readonly ArchitectDecision[] }) {
  const { screen, way, setWay } = ctx;
  const { reading: r, decision, money, hrefs, rules, outside } = screen;
  const build = way === 'rebuild';
  const decided = decision.case !== 'none';
  const groups = goChecks({ reading: r, board, decisions, money, decided: decided && !outside, decidedLabel: decision.label, waySeen: way });
  const open = groups.flatMap((g) => g.items).filter((i) => i.tone === 'warning').length;
  const settings = (rules.explanation?.rules ?? []).filter((x) => x.proposal.kind === 'configure' || x.proposal.kind === 'change-value');
  const href: Record<GoCheck['key'], string> = {
    standard: hrefs.decide,
    cost: hrefs.economics,
    way: hrefs.decide,
    rules: hrefs.view('business', '#design-questions'),
    architecture: hrefs.view('it', '#design-decisions'),
    missing: hrefs.view('it', '#design-not-read'),
  };
  const cap = r?.route === 'cap';
  const title = outside
    ? 'Stop. The design left what was priced.'
    : !build && decided && way === decision.case
      ? `Decided: ${decision.label}.`
      : open === 0
        ? 'Yes. Nothing is open.'
        : `Not yet. ${COUNT[open] ?? `${open} points`} ${open === 1 ? 'is' : 'are'} open.`;
  const lead = outside
    ? 'The program or the target changed after the decision. The figures in Economics no longer fit, so they come first.'
    : !build
      ? 'Without a rebuild there is nothing to design. What is left to do stands below.'
      : decided
        ? `Recorded: ${decision.case === 'rebuild' && r?.route ? `Rebuild ${cap ? 'beside' : 'on'} your SAP system` : decision.label}. What stands below has to be settled before anything is built.`
        : board.numberedOpen > 0 || decisions.length > 0
          ? 'The target is clear enough to talk about. Before money is spent, check SAP standard and choose the way. Then the department and an architect settle the rest.'
          : 'The target is clear. What is missing is the check of SAP standard and your choice.';
  const internal = r ? r.byLevel.C + r.byLevel.D : 0;
  const deep = r?.objects.filter((o) => o.level === 'C' || o.level === 'D') ?? [];
  const line = (n: number | undefined) => (n ? { lineStart: n, lineEnd: n } : null);

  const means: TalkItem[] = r
    ? [
        {
          picture: <StepPicture nodes={[{ icon: <RefreshCw />, label: 'SAP upgrade' }, { icon: <ShieldCheck />, label: 'supported' }]} />,
          title: 'Upgrades',
          text: internal > 0 ? `Today it relies on ${internal === 1 ? 'one internal SAP part' : `${internal} internal SAP parts`} that SAP may change at any time.` : 'Today it uses no internal SAP part. An upgrade is a small risk already.',
          lines: line(deep[0]?.lines[0]),
          ask: 'interfaces SAP has promised to keep, as far as SAP offers them.',
          askLabel: 'New',
        },
        {
          picture: <StepPicture links={[decisions.length > 0 ? 'dashed' : 'solid']} nodes={[{ icon: <AppWindow />, label: 'your app' }, { icon: <Plug />, label: decisions.length > 0 ? `${decisions.length} open` : 'all named', tone: decisions.length > 0 ? 'plain' : 'strong' }]} />,
          title: 'Dependence',
          text: `Today SAP is called at ${new Set(r.objects.filter((o) => !o.own).flatMap((o) => o.lines)).size} places all over the program.`,
          lines: line(r.objects.find((o) => !o.own)?.lines[0]),
          ask: 'one place to change when SAP changes something.',
          askLabel: 'New',
        },
        settings.length > 0
          ? {
              picture: <StepPicture nodes={[{ icon: <Users />, label: 'department' }, { icon: <SlidersHorizontal />, label: 'limits' }]} />,
              title: 'Speed of change',
              text: 'Today a new limit waits for a developer.',
              lines: settings.slice(0, 2).map((x) => x.protects.anchors[0]),
              ask: 'the department changes it. A test is still needed.',
              askLabel: 'New',
            }
          : {
              picture: <StepPicture nodes={[{ icon: <Users />, label: 'department' }, { icon: <Hammer />, label: 'a developer' }]} />,
              title: 'Speed of change',
              text: 'The program has no limit in its code that the department could change on its own.',
              ask: 'a change still needs a developer, with fewer places to look at.',
              askLabel: 'New',
            },
      ]
    : [];
  const wl = r ? wonAndLost(r, board, settings.length) : null;
  const risks = r ? risksOf(r, money) : [];
  const decideButton = screen.readerNote ? null : (
    <UiButton href={outside ? hrefs.economics : hrefs.decide} variant="primary" icon={<Route aria-hidden={true} />} data-design-decide="">
      {outside ? 'Open Economics' : decided ? 'Open the decision' : 'Take the decision'}
    </UiButton>
  );

  return (
    <>
      <div id="architect-sign-off" />
      <Opening
        data-design-opening="management"
        data-design-outside={outside ? '' : undefined}
        eyebrow={`${screen.name}, before anything is built`}
        title={title}
        lead={lead}
        actions={
          <>
            {decideButton}
            <UiButton variant={decideButton ? 'secondary' : 'primary'} jump="design-check" icon={<ClipboardCheck aria-hidden={true} />}>
              See what is open
            </UiButton>
            {decision.case === 'rebuild' && screen.document.writeHref ? (
              <UiButton href={screen.document.writeHref} variant="secondary" icon={<FileText aria-hidden={true} />} data-design-write-link="">
                Write the design
              </UiButton>
            ) : null}
            {screen.targetAction}
          </>
        }
        factsTitle={build ? 'The rebuild in short' : `${WAY_WORDS[way].title} in short`}
        facts={
          build
            ? [
                { icon: <Hammer aria-hidden={true} />, title: !r?.route ? 'A rebuild, place not determined' : cap ? 'A rebuild beside your SAP system' : 'A rebuild on your SAP system', text: decided ? (decision.case === 'rebuild' ? 'This way is chosen.' : `Decided is something else: ${decision.label}.`) : 'The draft on this page. Nobody has chosen this way yet.' },
                { icon: <CalendarDays aria-hidden={true} />, title: money.rebuildDays ? `About ${money.rebuildDays} of work` : 'No estimate of the work yet', text: money.rebuildDays ? 'From Economics. A typical range, not a quote.' : 'Economics works it out from the size of the program.' },
                { icon: <Coins aria-hidden={true} />, title: money.rebuild ? `${money.rebuild} over ${money.years}` : 'No cost figures yet', text: money.rebuild ? (money.keep ? `Keeping it costs ${money.keep}. Also from Economics.` : 'From Economics. Keeping it is not priced yet.') : 'They are entered in Economics.' },
                { icon: <Puzzle aria-hidden={true} />, title: 'SAP standard may do it for less', text: 'The code cannot tell. That check comes first.' },
              ]
            : [
                { icon: <Hammer aria-hidden={true} />, title: 'Nothing is built', text: WAY_WORDS[way].means[0].replace(/^Nothing is built\. /, '') },
                { icon: <Coins aria-hidden={true} />, title: money.keep ? `Keeping it: ${money.keep}` : 'No cost figures yet', text: money.keep ? `Over ${money.years}, from Economics.` : 'They are entered in Economics.' },
                { icon: <Route aria-hidden={true} />, title: decision.case === way ? 'This way is chosen' : decided ? `Decided: ${decision.label}` : 'Nobody has chosen a way yet', text: 'It is recorded on Decide.' },
              ]
        }
      />
      {screen.readerNote ? <p className="u3-sub mt-4">{screen.readerNote}</p> : null}
      {screen.olderForm ? (
        <p className="u3-sub mt-4" data-design-older-form="">
          The design document was written in an older form that names no target. <a className="u3-link" href={hrefs.view('it', '#design-document')}>Write it again in the IT view</a>.
        </p>
      ) : null}

      {!build ? (
        <div className="mt-6">
          <Why icon={<CircleHelp aria-hidden={true} />} title={`You are looking at “${WAY_WORDS[way].title}”`} reasons={WAY_WORDS[way].means.map((text) => ({ text }))} />
          <div className="u3-acts mt-4">
            <UiButton variant="secondary" onClick={() => setWay('rebuild')}>
              Look at the rebuild
            </UiButton>
          </div>
        </div>
      ) : null}

      <Section id="design-check" title="What stands between today and a go-ahead" sub="Worked out from the analysis and from the answers in the other two views.">
        <CheckList
          label="What is settled and what is open"
          whoLabel="Who can settle it"
          groups={groups.map((g) => ({
            title: g.title,
            items: g.items.map((c) => ({
              key: c.key,
              icon: c.tone === 'proven' ? <Check aria-hidden={true} /> : CHECK_ICON[c.key],
              title: c.title,
              text: c.text,
              lines: c.lines,
              state: <Pill tone={c.tone}>{c.state}</Pill>,
              who: c.who,
              way: (
                <a href={href[c.key]} className="u3-link">
                  {c.way}
                </a>
              ),
            })),
          }))}
        />
      </Section>

      {build && means.length > 0 ? (
        <Section id="design-means" title="What this target means for you" sub="Three consequences that last longer than the project.">
          <TalkCards items={means} />
        </Section>
      ) : null}
      {build && wl ? (
        <Section id="design-gain" title="What you gain, and what you give up" sub="Compared with today. It follows the answers of the department.">
          <GainLoss
            gain={{ title: 'You gain', items: wl.gain, none: 'Nothing was read that would get better.' }}
            loss={{ title: 'You give up', items: wl.loss, none: 'Nothing was read that would be lost.' }}
            note={board.total === 0 ? undefined : board.open > 0 ? `${board.open} of ${board.total} rules have no answer yet. This list can still change.` : `All ${board.total} rules are answered.`}
          />
        </Section>
      ) : null}
      {build && risks.length > 0 ? (
        <Section id="design-risk" title="What could go wrong" sub="With what lowers each one.">
          <IconRows
            label="Risks and what lowers them"
            columns={['Risk', 'Why it is one', 'What lowers it']}
            widths={[1, 1.4, 1.4]}
            rows={risks.map((x) => ({ key: x.key, icon: RISK_ICON[x.key], cells: [x.title, <WithLines key="w" text={x.why} lines={x.lines} />, x.helps] }))}
          />
        </Section>
      ) : null}
      {!r ? (
        <Section id="design-means" title="What this target means for you">
          <Honest icon={<CircleHelp aria-hidden={true} />} title={screen.readingState === 'reading' ? 'The program is being read' : 'Nothing to say yet'} text={typeof screen.readingState === 'object' ? screen.readingState.reason : 'It is read in this browser. This takes a few seconds for a long program.'} />
        </Section>
      ) : null}

      <Closing
        title={outside ? 'Next: correct the figures.' : decided ? 'Next: settle what is open.' : 'Next: choose the way.'}
        note={screen.readerNote ? screen.decideFirst?.text : undefined}
        text={outside ? 'Economics shows what changed since the decision.' : decided ? 'The decision stands on the Decide page, with its figures and its date.' : build ? 'Decide puts the four ways side by side and records your choice. The target is confirmed there, not here.' : 'You are looking at another way than the rebuild. Decide compares all four.'}
        actions={
          <>
            <UiButton icon={<Printer aria-hidden={true} />} onClick={() => window.print()}>
              Print for the meeting
            </UiButton>
            <UiButton href={outside ? hrefs.economics : hrefs.decide} variant="primary" iconEnd={<ArrowRight aria-hidden={true} />}>
              {outside ? 'Go to Economics' : (screen.decideFirst?.label ?? 'Go to Decide')}
            </UiButton>
          </>
        }
      />
      <FootNotes items={['Costs are quoted from Economics, a simulation on typical figures.', 'This page records nothing. A choice is recorded on Decide.']} />
    </>
  );
}
