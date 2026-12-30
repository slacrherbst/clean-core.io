'use client';

import React, { useState } from 'react';
import { ArrowRight, Calculator, CircleHelp, Code2, Database, FileText, Hash, Landmark, ListChecks, MonitorCog, Puzzle, RefreshCw, ScrollText, ShieldAlert, ShieldOff, UserRound, Users, X } from 'lucide-react';
import {
  AskList,
  Closing,
  Fold,
  FoldList,
  FootNotes,
  Honest,
  IconRows,
  Opening,
  Pill,
  Section,
  SideVerdict,
  Slider,
  Statements,
  StepPicture,
  TalkCards,
  To,
  Try,
  UiButton,
  WayBars,
  WithLines,
} from '@/components/ui393';
import { CcCleanCoreLevelExplained } from '@/components/cc/LevelExplained';
import { MANAGEMENT_PAGE_IDS, type ManagementRisks } from '@/lib/analyze-management';
import { costVerdict, dayPriceRange, YEARS, type Consequence, type NeededAnswer, type Stake, type StandardRow } from '@/lib/analyze-management-view';
import type { CostAssumptions } from '@/lib/cost-assumptions';
import { waysCost } from '@/lib/decide';
import { DECISION_OPTION_LABELS, type DecisionOption } from '@/lib/decision-options';
import { formatMoney } from '@/lib/format';

export interface ManagementOption {
  option: DecisionOption;
  label: string;
  meaning: string;
  /** "Speaks for it", "Not determined", and why. */
  signal: string;
  reason: string;
  indicated: boolean;
  chosen: boolean;
}

export interface ManagementViewProps {
  /** What the program is for, in one or two sentences. */
  purpose: string | null;
  /** What a decision has to settle, from the same facts. */
  settles?: string | null;
  state: 'reading' | 'ready' | 'failed';
  stakes: readonly Stake[];
  standard: { rows: readonly StandardRow[]; sentence: string | null; limit?: string | null };
  cost: { basis: 'stored' | 'typical' | 'none'; assumptions: CostAssumptions | null };
  options: readonly ManagementOption[];
  /** From engine 6b on: reasons per way, and no way the evidence points to. */
  weighs?: boolean;
  decision: { decided: boolean; answer: string | null; who: string | null };
  consequences: readonly Consequence[];
  risks: ManagementRisks | null;
  risksNote?: string | null;
  /** Score and levels in one line, for the committee's question "how far is it?". */
  distance?: string | null;
  /** The SAP objects it uses, by SAP's levels: each letter explains itself. */
  levels?: Readonly<Record<'A' | 'B' | 'C' | 'D', number>> | null;
  needs: readonly NeededAnswer[];
  stillOpen: ReadonlyArray<{ key: string; title: string; count: number }>;
  next: { href: string; label: string; quiet?: boolean; note?: string | null; kind?: string };
  onOnePager?: () => void;
  stand?: React.ReactNode;
}

const STAKE_ICONS = { changes: Database, rules: ListChecks, risk: ShieldAlert, usage: CircleHelp } as const;
const WAY_TEXT: Record<DecisionOption, string> = {
  keep: 'Nothing is built. The weak spots stay.',
  rebuild: 'A clean extension on released SAP interfaces.',
  standard: 'Only if the check above says yes. Setting it up in SAP is not all in here.',
  retire: 'Only if nobody needs it any more. Ask first.',
};
const WHO = {
  consultant: { icon: <Users size={20} aria-hidden={true} />, title: 'The department, with your SAP consultant', text: 'a workshop with the list above' },
  it: { icon: <MonitorCog size={20} aria-hidden={true} />, title: 'IT operations', text: 'the usage figures of the SAP system' },
  management: { icon: <Landmark size={20} aria-hidden={true} />, title: 'You', text: 'one decision' },
  business: { icon: <Users size={20} aria-hidden={true} />, title: 'The department', text: 'the people who work with it' },
};
const LEVELS = [
  { level: 'A', tone: 'info' },
  { level: 'B', tone: 'neutral' },
  { level: 'C', tone: 'warning' },
  { level: 'D', tone: 'error' },
] as const;
const NUMBERS = ['', 'One answer', 'Two answers', 'Three answers', 'Four answers'];

function picture(c: Consequence) {
  const [a = 'limit', b = 'value'] = c.values ?? [];
  switch (c.key) {
    case 'past-checks':
      return <StepPicture nodes={[{ icon: <ScrollText />, label: 'program' }, { icon: <Database />, label: 'SAP’s own data', tone: 'warn' }, { icon: <X />, label: 'no check', tone: 'muted' }]} links={['solid', 'dashed']} />;
    case 'upgrade':
      return <StepPicture nodes={[{ icon: <RefreshCw />, label: 'SAP upgrade' }, { icon: <MonitorCog />, label: 'it breaks', tone: 'warn' }]} links={['dashed']} />;
    case 'limits':
      return <StepPicture nodes={[{ icon: <Hash />, label: a }, ...(c.values && c.values.length > 1 ? [{ icon: <Hash />, label: b }] : []), { icon: <Code2 />, label: 'in the code', tone: 'muted' as const }]} links={['none', 'none']} />;
    case 'lock':
      return <StepPicture nodes={[{ icon: <UserRound />, label: 'one' }, { icon: <ScrollText />, label: 'same record', tone: 'warn' }, { icon: <UserRound />, label: 'another' }]} />;
    case 'knowledge':
      return <StepPicture nodes={[{ icon: <UserRound />, label: 'developer' }, { icon: <CircleHelp />, label: 'who else?', tone: 'muted' }]} links={['dashed']} />;
    default:
      return <StepPicture nodes={[{ icon: <ScrollText />, label: 'program' }, { icon: <ShieldOff />, label: 'no check', tone: 'muted' }, { icon: <Database />, label: 'data', tone: 'warn' }]} links={['dashed', 'solid']} />;
  }
}

function Cost({ assumptions, basis, options }: { assumptions: CostAssumptions; basis: 'stored' | 'typical'; options: readonly ManagementOption[] }) {
  const range = dayPriceRange(assumptions);
  const [years, setYears] = useState(() => Math.min(YEARS.max, Math.max(YEARS.min, Math.round(assumptions.horizonYears ?? 5))));
  const [day, setDay] = useState(range.start);
  const own = { years, devDayRate: day };
  const ways = waysCost(assumptions, own);
  const tests = formatMoney(assumptions.testDayRate, assumptions.currency);
  const upgrades = assumptions.releaseCadence?.perYear;
  return (
    <Try
      controls={
        <>
          <Slider label="Years to look ahead" value={years} shown={years === 1 ? '1 year' : `${years} years`} min={YEARS.min} max={YEARS.max} onChange={setYears} />
          <Slider label="Price of a developer day" value={day} shown={formatMoney(day, assumptions.currency) ?? String(day)} min={range.min} max={range.max} step={range.step} onChange={setDay} />
          <SideVerdict title={costVerdict(assumptions, own)}>
            {`Also assumed: ${[tests ? `${tests} for a key-user day` : '', typeof upgrades === 'number' ? (upgrades === 1 ? 'one SAP upgrade a year' : `${upgrades} SAP upgrades a year`) : ''].filter(Boolean).join(', ')}. The hatched part is the range. ${basis === 'stored' ? 'Based on your figures in Economics.' : 'Typical figures, not yours.'}`}
          </SideVerdict>
        </>
      }
    >
      <WayBars
        rows={ways.map((w) => {
          const o = options.find((x) => x.option === w.option);
          return {
            key: w.option,
            title: o?.label ?? DECISION_OPTION_LABELS[w.option],
            amount: w.amount,
            low: w.low,
            high: w.high,
            text: WAY_TEXT[w.option],
            badge: o?.chosen ? <Pill tone="proven">decided</Pill> : o?.indicated ? <Pill tone="info">evidence points here</Pill> : undefined,
            strong: o?.chosen || o?.indicated,
          };
        })}
      />
    </Try>
  );
}

/**
 * Analyze, Management view (release 3.9.3): what there is to decide, what it costs and which answers are missing. No
 * code. Pure: a project and the demo pass the same data; the decision itself is taken on the Decide page.
 */
export default function ManagementView(p: ManagementViewProps) {
  const indicated = p.options.find((o) => o.indicated) ?? null;
  const rows = p.standard.rows;
  const needs = p.needs.slice(0, 4);
  const reading = p.state === 'reading';

  return (
    <div data-analyze-management-view={p.state}>
      <div id="management-answer">
        <Opening
          eyebrow={
            <>
              What should we decide?
              {p.stand}
            </>
          }
          title={p.decision.decided && p.decision.answer ? <span data-decision-answer="">{p.decision.answer.replace(/\.$/, '')}</span> : 'Keep it, rebuild it, or let SAP standard do it?'}
          lead={
            reading
              ? 'Reading what the program is for.'
              : `${p.purpose ?? 'What the program is for could not be read from its code.'}${rows.length ? ` ${rows.length === 1 ? 'One of its tasks looks' : 'Some of its tasks look'} like something SAP standard has a function for. That should be checked before anyone rebuilds it.` : ''}`
          }
          actions={
            <>
              <UiButton variant="primary" icon={<Puzzle size={20} aria-hidden={true} />} jump="mgmt-standard">
                Could the standard do it?
              </UiButton>
              {p.cost.assumptions ? (
                <UiButton variant="secondary" icon={<Calculator size={20} aria-hidden={true} />} jump={MANAGEMENT_PAGE_IDS.options}>
                  What would it cost?
                </UiButton>
              ) : null}
            </>
          }
          factsTitle="What is at stake"
          facts={p.stakes.map((s) => {
            const Icon = STAKE_ICONS[s.key];
            return { icon: <Icon size={20} aria-hidden={true} />, title: s.title, text: s.text };
          })}
          factsNote={
            p.decision.decided ? (
              <span data-decision-who="">{p.decision.who ?? 'Recorded by the signed-in account: a self-declaration, not a mandate.'}</span>
            ) : (
              <span data-analyze-indication="">{indicated ? `The evidence points to ${indicated.label}. An indication, not a decision.` : p.weighs ? 'There are reasons for and against each way. Nobody has decided yet.' : 'The evidence does not point to one way yet.'}</span>
            )
          }
        />
      </div>

      <Section
        id="mgmt-standard"
        title="First question: could SAP standard do this?"
        sub="We compare what the program does with SAP functions we know. A match means “worth checking in your system”, never “covered”."
        data-management-standard={String(rows.length)}
      >
        {rows.length ? (
          <IconRows
            label="Functions of SAP standard to look at"
            head={{ figure: String(rows.length), title: rows.length === 1 ? 'function of SAP standard looks like what this program does.' : 'functions of SAP standard look like what this program does.', text: p.standard.limit ?? 'None of them has been checked in your system yet.' }}
            columns={['What the program does', 'Standard function to look at', 'What to check in your system']}
            rows={rows.map((r) => ({
              key: r.key,
              icon: <Puzzle size={20} aria-hidden={true} />,
              cells: [
                <WithLines key="a" text={r.what} lines={r.lines.map((l) => `L${l}`)} />,
                <span key="b">
                  <To>{r.look}</To>
                  {r.where ? <small className="block">{r.where}</small> : null}
                </span>,
                r.check,
              ],
            }))}
          />
        ) : (
          <Honest
            icon={<Puzzle size={24} aria-hidden={true} />}
            title={reading ? 'Reading the program' : 'None known'}
            text={reading ? 'This takes a moment for a long program.' : (p.standard.sentence ?? 'We found no SAP function that matches this program. That does not mean that SAP has none.')}
            next={reading ? undefined : 'Ask somebody who knows your SAP system before you rebuild it.'}
          />
        )}
      </Section>

      <Section id={MANAGEMENT_PAGE_IDS.options} title="What do the four ways cost?" sub="A simulation, not a quote. Move the sliders to your own situation. Nothing is stored here." data-management-cost={p.cost.basis}>
        {p.cost.assumptions && p.cost.basis !== 'none' ? (
          <Cost assumptions={p.cost.assumptions} basis={p.cost.basis} options={p.options} />
        ) : (
          <Honest icon={<Calculator size={24} aria-hidden={true} />} title="The four ways cannot be priced here" text="The size of the program is not known on this page, so no effort can be estimated." />
        )}
        {p.options.length ? (
          <FoldList>
            <Fold title="What each way means, and what the evidence says" note={String(p.options.length)} data-management-options="">
              <Statements
                items={p.options.map((o) => ({
                  key: o.option,
                  title: `${o.label}${o.chosen ? ' · chosen' : o.indicated ? ' · indicated' : ''}`,
                  text: `${o.meaning} ${o.signal}: ${o.reason}`,
                  'data-management-option': o.option,
                }))}
              />
            </Fold>
          </FoldList>
        ) : null}
      </Section>

      <Section id={MANAGEMENT_PAGE_IDS.risk} title="What if nothing changes?" sub="The program keeps running. These are the consequences you accept." data-management-consequences={String(p.consequences.length)}>
        {p.consequences.length ? (
          <TalkCards items={p.consequences.map((c) => ({ picture: picture(c), title: c.title, text: c.text, lines: c.lines.map((l) => `L${l}`), ask: c.price, askLabel: 'The price' }))} />
        ) : (
          <Honest icon={<ShieldAlert size={24} aria-hidden={true} />} title={p.risks ? 'No serious consequence was found' : 'The findings are not here yet'} text={p.risks ? 'Only what the checks cover. Read what could not be judged in the IT view.' : (p.risksNote ?? 'They are being read.')} />
        )}
        {p.risks?.groups.length || p.distance ? (
          <FoldList>
            {p.risks?.groups.length ? (
              <Fold title="All serious weak spots, with their lines" note={String(p.risks.total)} data-management-risks="">
                <Statements items={p.risks.groups.map((g) => ({ key: g.kind, title: g.label, text: `${g.count} ${g.count === 1 ? 'finding' : 'findings'}, ${g.severity.toLowerCase()}`, lines: g.lines.map((l) => ({ lineStart: l.start, lineEnd: l.end })) }))} />
              </Fold>
            ) : null}
            {p.distance ? (
              <Fold title="How far it is from clean core" data-management-distance="">
                <p className="m-0">{p.distance}</p>
                {p.levels ? (
                  <div className="u3-sub mt-2 flex flex-wrap items-center gap-2" data-management-levels="">
                    The SAP objects it uses, by SAP’s levels:
                    {LEVELS.map(({ level, tone }) => (
                      <CcCleanCoreLevelExplained key={level} value={level} trigger={<Pill tone={tone}>{`${level} ${p.levels?.[level] ?? 0}`}</Pill>} />
                    ))}
                  </div>
                ) : null}
              </Fold>
            ) : null}
          </FoldList>
        ) : null}
      </Section>

      <Section id={MANAGEMENT_PAGE_IDS.needs} title={needs.length ? `${NUMBERS[needs.length]} we need from you` : 'Nothing is waiting for you'} sub={needs.length ? 'None of them needs a tool. With these answers the decision takes one meeting.' : 'Every question for you is answered.'} data-management-needs={String(needs.length)}>
        {needs.length ? <AskList items={needs.map((n) => ({ title: n.title, text: <WithLines text={n.text} lines={n.lines} />, who: WHO[n.who] }))} /> : null}
        {p.stillOpen.length || p.settles ? (
          <FoldList>
            {p.stillOpen.length ? (
              <Fold id={MANAGEMENT_PAGE_IDS.open} title="What IT settles. None of it stops the decision." note={String(p.stillOpen.length)}>
                <Statements items={p.stillOpen.map((g) => ({ key: g.key, title: g.title, text: g.count === 1 ? '1 question' : `${g.count} questions` }))} />
              </Fold>
            ) : null}
            {p.settles ? (
              <Fold title="What the decision has to settle, in one paragraph">
                <p className="m-0" data-management-settles="">
                  {p.settles}
                </p>
              </Fold>
            ) : null}
          </FoldList>
        ) : null}
      </Section>

      <Closing
        data-analyze-endings="management"
        title={p.decision.decided ? 'The decision is taken.' : 'Ready to decide?'}
        text={p.next.note || (p.decision.decided ? 'It stands on the Decide page, with its reasons.' : 'Keep, rebuild, move to SAP standard or retire: on one page, with the reasons. Nothing has been decided here.')}
        actions={
          <>
            {p.onOnePager ? (
              <UiButton account variant="secondary" icon={<FileText size={20} aria-hidden={true} />} onClick={p.onOnePager} data-management-one-pager="">
                One page for the committee
              </UiButton>
            ) : null}
            <UiButton variant={p.next.quiet ? 'secondary' : 'primary'} href={p.next.href} iconEnd={<ArrowRight size={20} aria-hidden={true} />} data-analyze-management-redesign="" data-analyze-management-next={p.next.kind ?? 'decide'}>
              {p.next.label}
            </UiButton>
          </>
        }
      />
      <FootNotes items={['A decision is recorded by the signed-in account: a self-declaration, not a mandate.', 'The view you read this in is never stored.']} />
    </div>
  );
}
