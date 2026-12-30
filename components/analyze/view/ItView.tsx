'use client';

import React, { useState } from 'react';
import { SEVERITY } from '@/lib/severity';
import { ArrowRight, FileCode2, FileQuestion, Gauge, ListChecks, PackageX, Route, ScanLine, ShieldAlert } from 'lucide-react';
import {
  BeforeAfter,
  Card,
  Closing,
  CodeExplorer,
  Columns,
  Fold,
  FoldList,
  FootNotes,
  GroupedTable,
  Honest,
  None,
  Opening,
  Pill,
  Pills,
  ScoreMoves,
  Section,
  Statements,
  TextButton,
  To,
  UiButton,
  WithLines,
  type PillTone,
} from '@/components/ui393';
import { scoreBand } from '@/lib/clean-core-score';
import { findingsAtPlaces, severitySplit, type FindingTotals } from '@/lib/findings-view';
import { ANALYZE_IT_IDS, type ChangeRisk, type SequenceRow } from '@/lib/analyze-it';
import { humaniseRoutine } from '@/lib/abap/plain-language';
import type { ItGlance, ItObjectGroup, ItViewData } from '@/lib/analyze-it-view';

const GLANCE_ICONS = { effort: Gauge, risk: ShieldAlert, coverage: ScanLine, route: Route } as const;
/** The colour of a severity comes from the one list (`lib/severity.ts`), as in the list of all findings. */
const SEVERITY_TONE: Record<string, PillTone> = Object.fromEntries(Object.values(SEVERITY).map((s) => [s.value, s.state === 'information' ? 'info' : s.state]));
const MARK_TONE = { D: 'error', C: 'warning', B: 'neutral', A: 'info', none: 'neutral', own: 'accent' } as const;
const NUMBERS = ['Nothing', 'One thing', 'Two things', 'Three things', 'Four things'];
const ROWS = 6;

export interface ItViewProps {
  data: ItViewData;
  /** The program's technical name, where the page is titled by a business name (ADR-140). */
  programId?: string | null;
  glance: readonly ItGlance[];
  source: string;
  /** Still reading what the program uses. */
  objectsState: 'reading' | 'ready' | 'failed';
  /** A line the address names (`#L42`): the explorer opens there. */
  atLine?: number | null;
  /** The engine's sentence on what the program is, and what the run says beside the score. */
  notice?: React.ReactNode;
  stand?: React.ReactNode;
  keyUser?: boolean;
  sequence: { rows: readonly SequenceRow[]; more: number };
  risks: readonly ChangeRisk[];
  /** The details behind each part, folded: the score's table, all findings, the picture of the objects, open questions. */
  scoreDetail?: React.ReactNode;
  findingsDetail?: React.ReactNode;
  /** The findings and the places they stand at, counted once for every page (`findingTotals`). */
  findingsTotals: FindingTotals;
  objectsDetail?: React.ReactNode;
  openDetail?: React.ReactNode;
  openCount?: number;
  routeDetail?: React.ReactNode;
  summary?: { mode: 'model' | 'not-generated'; body: React.ReactNode; aside?: React.ReactNode } | null;
  technical?: React.ReactNode;
  exportMenu?: React.ReactNode;
  addEvidence?: React.ReactNode;
  redesignHref: string | null;
  redesignNote?: string | null;
  /** Shown where the deductions do not add up to the signed score. */
  rerunHref?: string | null;
}

function verdictOf(score: number, ticked: number) {
  const band = scoreBand(score);
  return {
    title: band.label,
    text: ticked ? `With what you ticked. ${band.meaning.replace(' — ', ': ')}` : 'Today. Tick what you would solve and watch the score.',
  };
}

function objectGroups(groups: readonly ItObjectGroup[], all: boolean) {
  return groups.map((g) => ({
    key: g.key,
    mark: g.key === 'none' ? '?' : g.key === 'own' ? 'Z' : g.key,
    markTone: MARK_TONE[g.key],
    title: g.title,
    note: g.note,
    count: g.rows.length,
    rows: (all ? g.rows : g.rows.slice(0, ROWS)).map((r) => ({
      key: r.key,
      cells: [
        <WithLines key="w" text={r.what} lines={r.lines.map((l) => `L${l}`)} />,
        <code key="n">{r.name}</code>,
        r.successor ? <To key="s">{r.successor}</To> : g.key === 'own' ? <None key="s">Yours to decide</None> : g.key === 'A' ? <None key="s">Nothing to replace</None> : <None key="s">None known</None>,
      ],
    })),
  }));
}

/**
 * Analyze, IT view (release 3.9.3): how the program is built and what stands in the way of a clean core.
 * Pure: a project and the demo pass the same data. What needs an account or a store comes in as a finished part.
 */
export default function ItView(p: ItViewProps) {
  const { data } = p;
  const [all, setAll] = useState(false);
  const objects = data.objects ?? [];
  const long = objects.some((g) => g.rows.length > ROWS);
  const score = data.score;

  return (
    <div data-analyze-it="">
      <div id={ANALYZE_IT_IDS.answer} data-analysis-answer="" data-analyze-score={data.signedScore ?? 'none'}>
        <Opening
          eyebrow={
            <>
              How it is built, and what is in the way
              {p.programId ? (
                <code data-stage-program="" className="font-cc-mono [overflow-wrap:anywhere]">
                  {p.programId}
                </code>
              ) : null}
              {p.stand}
            </>
          }
          title={data.verdict}
          lead={data.lead || 'The source of this program is not on this page.'}
          actions={
            <>
              <UiButton variant="primary" icon={<Gauge size={20} aria-hidden={true} />} jump={ANALYZE_IT_IDS.moves}>
                What would bring it closer?
              </UiButton>
              {data.routines.length ? (
                <UiButton variant="secondary" icon={<FileCode2 size={20} aria-hidden={true} />} jump="read-the-code">
                  Read the code
                </UiButton>
              ) : null}
            </>
          }
          factsTitle="At a glance"
          facts={p.glance.map((g) => {
            const Icon = GLANCE_ICONS[g.key];
            return { icon: <Icon size={20} aria-hidden={true} />, title: g.title, text: g.text, data: { 'data-facet': g.key } };
          })}
          factsNote={p.keyUser ? 'Level A by construction as key-user extensibility, once the limits of each step are checked in the target system.' : undefined}
        />
      </div>
      {p.notice}

      <Section id={ANALYZE_IT_IDS.moves} data-analyze-moves="" title="What would bring it closer to clean core?" sub="Every lost point has its lines. Tick what you would solve and watch the score.">
        {score && score.points.length ? (
          <ScoreMoves score={score.value} base={score.base} points={score.points.map((x) => ({ ...x, lines: x.lines.map((l) => `L${l}`) }))} verdictOf={verdictOf} />
        ) : score ? (
          <Honest icon={<Gauge size={24} aria-hidden={true} />} title={`${score.value} of 100. Nothing the checks found costs points.`} text="The checks do not cover everything a program can do, so this is not a guarantee." />
        ) : (
          <Honest
            icon={<Gauge size={24} aria-hidden={true} />}
            title={data.signedScore === null ? 'This run computed no score' : `The run recorded ${data.signedScore} of 100`}
            text={data.signedScore === null ? 'So none is shown. A missing figure is not filled in.' : 'It was made with another version of the engine or another source, so its points cannot be listed one by one here.'}
            actions={p.rerunHref ? <UiButton href={p.rerunHref}>Run the analysis again</UiButton> : undefined}
          />
        )}
        {p.scoreDetail ? (
          <FoldList>
            <Fold title="How the score is computed, and where it comes from" data-analyze-score-detail="">
              {p.scoreDetail}
            </Fold>
          </FoldList>
        ) : null}
      </Section>

      <Section id="read-the-code" title="Read the code, routine by routine" sub="Pick a routine. Marked lines carry a finding; click one to see what it means and what takes its place." data-analyze-code="">
        {data.routines.length ? (
          <CodeExplorer
            source={p.source}
            routines={data.routines}
            notes={data.notes.map((n) => ({ ...n, heavy: n.severity === 'Critical' || n.severity === 'High', pill: <Pill tone={SEVERITY_TONE[n.severity] ?? 'neutral'}>{n.severity}</Pill> }))}
            start={p.atLine}
          />
        ) : (
          <Honest icon={<FileCode2 size={24} aria-hidden={true} />} title="The source is not here" text="Without the source the code cannot be shown. The findings below still name their lines." />
        )}
        {p.sequence.rows.length || p.risks.length ? (
          <FoldList>
            {p.sequence.rows.length ? (
              <Fold id={ANALYZE_IT_IDS.sequence} title="What the program calls, in order" note={String(p.sequence.rows.length + p.sequence.more)} data-analyze-sequence={String(p.sequence.rows.length)}>
                <Statements items={p.sequence.rows.map((r) => ({ key: `${r.line}-${r.name}`, title: data.routines.find((x) => x.name === r.name.toUpperCase())?.title ?? humaniseRoutine(r.name), text: r.name, lines: r.line }))} />
                {p.sequence.more ? <p className="u3-sub">{`And ${p.sequence.more} more calls.`}</p> : null}
              </Fold>
            ) : null}
            {p.risks.length ? (
              <Fold id={ANALYZE_IT_IDS.risks} title="What a change has to watch" note={String(p.risks.length)} data-analyze-risks={String(p.risks.length)}>
                <Statements items={p.risks.map((r) => ({ key: r.key, text: r.text, lines: r.line ? { lineStart: r.line, lineEnd: r.lineEnd } : null, 'data-analyze-risk': r.key }))} />
              </Fold>
            ) : null}
          </FoldList>
        ) : null}
      </Section>

      <Section id={ANALYZE_IT_IDS.focus} title={data.solve.length ? `${NUMBERS[data.solve.length] ?? data.solve.length} to solve first` : 'What to solve first'} sub="In this order: what can damage data comes before what is only old." data-analyze-solve={String(data.solve.length)}>
        {data.solve.length ? (
          <Columns of={2} aligned>
            {data.solve.map((s) => (
              <Card key={s.key} pad data-analyze-focus-card={s.key} data-focus-kind={s.kind}>
                <Pills>
                  <Pill tone={SEVERITY_TONE[s.severity] ?? 'neutral'}>{s.severity}</Pill>
                </Pills>
                <h3>{s.title}</h3>
                <p>
                  <WithLines together text={s.text} lines={s.lines.map((l) => `L${l}`)} />
                </p>
                <BeforeAfter code={s.code} after={s.after} />
              </Card>
            ))}
          </Columns>
        ) : (
          <Honest icon={<ShieldAlert size={24} aria-hidden={true} />} title="Nothing was found that has to be solved first" text="The checks are not the whole program, so this is not a clean bill." />
        )}
        {p.findingsDetail ? (
          <Fold
            id={ANALYZE_IT_IDS.kinds}
            title={p.findingsTotals.findings ? `See all ${findingsAtPlaces(p.findingsTotals)}` : 'All findings'}
            call={{ icon: <ListChecks size={24} aria-hidden={true} />, text: p.findingsTotals.findings ? `${severitySplit(p.findingsTotals)}. Each with its lines.` : 'The checks found nothing. What they looked at stands here.', show: 'Show all findings', hide: 'Hide the findings' }}
            data-analyze-findings=""
          >
            {p.findingsDetail}
          </Fold>
        ) : null}
      </Section>

      <Section id={ANALYZE_IT_IDS.touch} title="What it uses, and what takes over" sub="SAP objects sorted by SAP’s levels, from “change this first” to “your own”." data-analyze-touch={p.objectsState === 'ready' ? String(objects.reduce((n, g) => n + g.rows.length, 0)) : p.objectsState}>
        {objects.length ? (
          <GroupedTable
            label="What the program uses"
            columns={['What it uses', 'Name in the system', 'What takes over']}
            widths={[1.3, 1, 1.3]}
            groups={objectGroups(objects, all)}
            more={long && !all ? <TextButton onClick={() => setAll(true)}>{`Show all ${objects.reduce((n, g) => n + g.rows.length, 0)}`}</TextButton> : null}
          />
        ) : (
          <Honest
            icon={<PackageX size={24} aria-hidden={true} />}
            title={p.objectsState === 'reading' ? 'Looking up what the program uses' : p.objectsState === 'failed' ? 'This could not be read just now' : 'The program uses no SAP object'}
            text={p.objectsState === 'reading' ? 'SAP’s published lists are being read.' : p.objectsState === 'failed' ? 'Reload the page to try again.' : 'No table, function or class of SAP was found in the code.'}
          />
        )}
        {p.objectsDetail && p.objectsState === 'ready' ? (
          <FoldList>
            <Fold title="As a picture, with every statement and the program’s own parts" data-analyze-objects="">
              {p.objectsDetail}
            </Fold>
          </FoldList>
        ) : null}
      </Section>

      <Section id={ANALYZE_IT_IDS.notDetermined} title="What could not be read" sub="Nothing found here does not mean nothing is there." data-analyze-unread={String(data.unread.length)}>
        {data.unread.length ? (
          <Columns of={data.unread.length === 2 || data.unread.length === 4 ? 2 : 3}>
            {data.unread.slice(0, 6).map((u) => (
              <Honest key={u.key} icon={u.key.startsWith('part:') ? <PackageX size={24} aria-hidden={true} /> : <FileQuestion size={24} aria-hidden={true} />} title={u.title} text={u.text} lines={u.lines} next={u.next} />
            ))}
          </Columns>
        ) : (
          <Honest icon={<ScanLine size={24} aria-hidden={true} />} title="Every statement was within the checks" text="No part is missing and no statement was skipped. The checks are still not the whole program." />
        )}
        {data.unread.length > 6 || p.openDetail ? (
          <FoldList>
            {data.unread.length > 6 ? (
              <Fold title={`${data.unread.length - 6} more that could not be read`} note={String(data.unread.length - 6)}>
                <Statements items={data.unread.slice(6).map((u) => ({ key: u.key, title: u.title, text: u.text, lines: u.lines.map((l) => `L${l}`) }))} />
              </Fold>
            ) : null}
            {p.openDetail ? (
              <Fold title="Open questions, and what this analysis could not settle" note={p.openCount ? String(p.openCount) : undefined} data-analyze-open="">
                {p.openDetail}
              </Fold>
            ) : null}
          </FoldList>
        ) : null}
      </Section>

      {p.routeDetail || p.summary || p.technical ? (
        <Section title="Behind these answers" sub="For the people who check the details.">
          <FoldList>
            {p.routeDetail ? (
              <Fold id={ANALYZE_IT_IDS.route} title="Why this route" data-analyze-route="">
                {p.routeDetail}
              </Fold>
            ) : null}
            {p.summary ? (
              <Fold id={ANALYZE_IT_IDS.summary} title="Summary written by the model" note={p.summary.aside} data-analysis-summary={p.summary.mode}>
                {p.summary.body}
              </Fold>
            ) : null}
            {p.technical ? (
              <Fold id={ANALYZE_IT_IDS.detail} title="Technical detail: target, signed run, standard, rules" data-analysis-technical-detail="">
                {p.technical}
              </Fold>
            ) : null}
          </FoldList>
        </Section>
      ) : null}

      <Closing
        data-analyze-endings="it"
        title="That is how it is built."
        text={p.redesignHref ? 'The findings, the rules and their lines go with the project into every next tool.' : (p.redesignNote ?? 'The findings, the rules and their lines stay with the project.')}
        actions={
          <>
            {p.addEvidence}
            {p.exportMenu}
            {p.redesignHref ? (
              <UiButton variant="primary" href={p.redesignHref} iconEnd={<ArrowRight size={20} aria-hidden={true} />} data-analyze-it-redesign="">
                Re-design this program
              </UiButton>
            ) : null}
          </>
        }
      />
      <FootNotes items={['Read from the program code by fixed rules. No model was involved in the findings or the score.', 'SAP’s levels come from SAP’s published lists and are not signed.']} />
    </div>
  );
}
