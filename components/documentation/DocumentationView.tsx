'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { showAmountsIn } from '@/lib/format';
import Link from 'next/link';
import { ArrowRight, BookOpen, Check, CircleDashed, Download, FileDown, FileText, Hash, ListChecks, ScanLine, UserRound, Workflow } from 'lucide-react';
import FamilyChip from '@/components/family/FamilyChip';
import {
  ActionNote,
  Appendix,
  Chapter,
  Closing,
  ContainsFree,
  Figure,
  Fold,
  FoldingTable,
  FootNotes,
  FormatPicker,
  Honest,
  KeyValues,
  LineChip,
  Opening,
  Reader,
  SapName,
  Section,
  StepFolds,
  UiButton,
  WithLines,
  jumpTo,
  type FormatItem,
} from '@/components/ui393';
import { DOC_CHAPTERS, DOC_EXPORT_ID, DOC_READ_ID, chapterNumber, type DocChapterKey, type DocStep, type DocumentationPage } from '@/lib/documentation-page';
import type { DocumentationReading } from '@/lib/documentation-reading';
import type { Lines } from '@/lib/design-reading';
import { unreadWords } from '@/lib/design-view';
import type { DocAnchor } from '@/lib/process-documentation';
import type { PdData, ProcessDocument } from '@/lib/process-document';
import { DocFigure } from './DocFigure';

/**
 * Documentation (release 3.9.3, DESIGN.md §2.13): the process description, one page for every reader, to read here and
 * to take away. A help, so there is no input and no sign-off (owner, 10.10.2026); the five questions are Design's, in
 * Design's words.
 *
 * Pure: the page model (`lib/documentation-page.ts`) and the reading of the source (`lib/documentation-reading.ts`)
 * come in, the exports and the appendix's folds are handed in, so a project and the demo show the same page.
 */
export type DocExportKind = 'docx' | 'html' | 'md' | 'print' | 'bpmn';

export interface DocumentationViewProps {
  page: DocumentationPage;
  document: ProcessDocument;
  /** The program as the reader knows it. */
  title: string;
  /** Null while the source is read. */
  reading: DocumentationReading | null | 'failed';
  /** How far the reading of the roles is; the chapter says so until they stand. */
  rolesState?: 'reading' | 'ready' | 'failed';
  sourceLine?: string | null;
  exports: {
    kinds: readonly DocExportKind[];
    onExport: (kind: DocExportKind) => void;
    /** The files need an account (the demo): the click says so. */
    account?: boolean;
    /** Under the button of every format. */
    note?: React.ReactNode;
    /** What the BPMN file is, and the part that is not established. */
    bpmnNote?: React.ReactNode;
    stale?: boolean;
    staleNoteId?: string;
  };
  analyzeHref: string | null;
  /** Design, where the questions are answered. */
  questionsHref: string | null;
  next: {
    label: string;
    href: string;
    /** The program's one next step, where it is another one than the next tool; `line` when nothing waits for the reader. */
    step?: { kind: string; label: string; href: string | null; line: string | null } | null;
  } | null;
  /** The model's SOP and RACI proposal, read-only, and the owner's way to ask for one. */
  proposals?: React.ReactNode;
  appendix?: React.ReactNode;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** The engine joins clauses with arrows and dashes; in a sentence they read as punctuation. */
const plainSigns = (t: string) => t.replace(/^It decides: /, '').replace(/ → /g, ': ').replace(/ — /g, ', ');
const upper = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** The lines of a statement, each once. */
const uniq = (anchors: readonly DocAnchor[] | readonly Lines[], max: number): Lines[] => {
  const seen = new Set<number>();
  return anchors.filter((a) => !seen.has(a.lineStart) && seen.add(a.lineStart)).slice(0, max).map((a) => ({ lineStart: a.lineStart, lineEnd: a.lineEnd }));
};
const chip = (anchors: readonly DocAnchor[] | readonly Lines[], max = 1) => uniq(anchors, max).map((a) => <LineChip key={a.lineStart} lines={a} />);
const chapterId = (key: DocChapterKey) => DOC_CHAPTERS.find((c) => c.key === key)!.id;
const inside = (ranges: readonly Lines[], line: number) => ranges.some((r) => r.lineStart <= line && line <= r.lineEnd);

const EXPORT_ATTRS: Record<DocExportKind, Record<`data-${string}`, string>> = {
  docx: { 'data-export-process-docx': '' },
  html: { 'data-export-confluence': 'current' },
  md: { 'data-export-process-md': '' },
  print: { 'data-export-print': '' },
  bpmn: { 'data-export-bpmn': '' },
};

function formats(p: DocumentationViewProps): FormatItem[] {
  const { exports: x, page, title } = p;
  const words: Record<DocExportKind, Omit<FormatItem, 'key' | 'action' | 'note'> & { button: string }> = {
    docx: { icon: <FileText aria-hidden={true} />, title: 'Word', text: 'the usual choice, ready to edit', about: 'Headings are real Word headings, so contents and numbering work, and your own template can take over the look. The process picture is cut to fit the page.', button: 'Download Word file' },
    html: { icon: <BookOpen aria-hidden={true} />, title: 'Confluence', text: 'a page to paste into your space', about: 'Open the file, copy it and paste it into an empty page. Tables, links and headings stay.', button: 'Download Confluence page' },
    print: { icon: <FileDown aria-hidden={true} />, title: 'PDF', text: 'to read or to print', about: 'Fixed layout for reading and printing. Your browser opens its print window; choose "Save as PDF" there. Use Word if somebody has to change the text.', button: 'Print or save as PDF' },
    md: {
      icon: <Hash aria-hidden={true} />,
      title: 'Markdown',
      text: 'for a wiki or a code repository',
      about: 'Plain text with simple marks. The process is a list here, because the format has no pictures of its own.',
      sample: [`# ${title}`, '', '## Steps', ...page.steps.slice(0, 7).map((s) => `${s.position}. ${s.name}`)].join('\n'),
      button: 'Download Markdown file',
    },
    bpmn: { icon: <Workflow aria-hidden={true} />, title: 'Process picture only', text: 'for SAP Signavio and other process tools', about: 'Only the process, as a BPMN 2.0 file that process tools can open and edit. Rules and gaps are not in it.', button: 'Download process file' },
  };
  return (['docx', 'html', 'print', 'md', 'bpmn'] as const)
    .filter((k) => x.kinds.includes(k))
    .map((k) => {
      const { button, ...w } = words[k];
      return {
        key: k,
        ...w,
        action: (
          <UiButton
            variant="primary"
            icon={<Download size={20} aria-hidden={true} />}
            account={x.account}
            onClick={() => x.onExport(k)}
            describedBy={k === 'html' && x.stale ? x.staleNoteId : undefined}
            {...EXPORT_ATTRS[k]}
            {...(k === 'html' && x.stale ? { 'data-export-confluence': 'stale' } : {})}
          >
            {button}
          </UiButton>
        ),
        note: (
          <>
            {x.note}
          </>
        ),
      };
    });
}

export default function DocumentationView(p: DocumentationViewProps) {
  const { exports: { bpmnNote } } = p;
  const { analyzeHref } = p;
  const step = p.next?.step ?? null;
  // Amounts as every page shows them; the files keep the code's own writing.
  const page = useMemo(() => showAmountsIn(p.page), [p.page]);
  const doc = useMemo(() => showAmountsIn(p.document), [p.document]);
  const reading = p.reading === 'failed' ? null : p.reading;
  const [open, setOpen] = useState<number | null>(null);
  const root = useRef<HTMLDivElement | null>(null);
  // Printed, the page is the document: every fold opens for the print, the appendix included.
  useEffect(() => {
    let closed: HTMLDetailsElement[] = [];
    const unfold = () => {
      closed = [...closed, ...(root.current?.querySelectorAll<HTMLDetailsElement>('details:not([open])') ?? [])];
      closed.forEach((d) => { d.open = true; });
    };
    // After the print the page is as the reader left it.
    const refold = () => {
      closed.forEach((d) => { d.open = false; });
      closed = [];
    };
    window.addEventListener('beforeprint', unfold);
    window.addEventListener('afterprint', refold);
    return () => {
      window.removeEventListener('beforeprint', unfold);
      window.removeEventListener('afterprint', refold);
    };
  }, []);

  const n = page.steps.length;
  const writes = doc.writes ?? [];
  const reads = doc.trigger.data.filter((d) => !writes.some((w) => w.name === d.name));
  const ends = page.ends;
  const unread = reading?.unread ?? [];
  const aiNames = page.steps.some((s) => s.aiName);
  const inStep = (anchors: readonly DocAnchor[]): DocStep | undefined => {
    const line = anchors[0]?.lineStart;
    return line === undefined ? undefined : page.steps.find((s) => inside(reading?.within[s.id] ?? s.anchors, line));
  };
  const when = (anchors: readonly DocAnchor[]) => {
    const s = inStep(anchors);
    return s ? `In step ${s.position}, ${s.name}` : 'Outside the numbered steps';
  };
  const named = (plain: string | null, name: string | null) => (
    <>
      {plain ?? name}
      {plain && name ? <SapName>{name}</SapName> : null}
    </>
  );

  /* ---- 1: in short ---- */
  const effects = doc.outputs.filter((o) => !/^(?:Shows|Reads)/i.test(o.kind));
  const changesText = effects.length ? effects.slice(0, 4).map((o, i) => (i ? o.what.charAt(0).toLowerCase() + o.what.slice(1) : o.what).replace(/\.$/, '')).join('; ') + (effects.length > 4 ? `; and ${effects.length - 4} more, see chapter ${chapterNumber('changes')}` : '') + '.' : writes.length ? `${writes.map((w) => w.meaning ?? w.name).join(', ')}.` : 'Nothing that the code reaches.';
  const short = [
    { term: 'It starts', text: page.answer.starts?.text ?? 'The code does not show who or what starts it.', lines: page.answer.starts ? uniq(page.answer.starts.anchors, 2) : undefined },
    { term: 'It ends', text: page.answer.ends.replace(/ What it changes on the way is chapter \d+\./, '') },
    { term: 'It changes', text: changesText },
    ...page.answer.needsDecision.slice(0, 2).map((s, i) => ({ term: i ? 'Also good to know' : 'Good to know', text: s.text, lines: uniq(s.anchors, 2) })),
  ];

  /* ---- 2: the steps ---- */
  const facts = (list: DocStep['decides'], none: string) => (list.length ? list.map((f, i) => <div key={i}><WithLines text={plainSigns(f.text)} lines={uniq(f.anchors, 1)} /></div>) : none);
  const objects = (list: DocStep['reads']) => (list.length ? list.map((o, i) => <React.Fragment key={`${o.name}-${i}`}>{i ? ', ' : ''}{o.plain ?? o.name}{o.plain ? <SapName>{o.name}</SapName> : null}</React.Fragment>) : 'Nothing.');
  const steps = page.steps.map((s) => ({
    n: s.position,
    id: `doc-step-${s.position}`,
    title: s.name,
    mark: s.aiName ? <FamilyChip kind="ai" /> : null,
    note: plainSigns(s.sentence),
    data: { 'data-doc-step': String(s.position) },
    rows: [
      { term: 'Decides', text: facts(s.decides, 'Nothing.') },
      { term: 'Stops when', text: facts(s.stops, 'Never; no early end stands in this step.') },
      { term: 'Reads', text: objects(s.reads) },
      { term: 'Changes', text: objects(s.changes) },
      ...(s.gateAfter ? [{ term: 'After it', text: plainSigns(`${s.gateAfter.label} ${s.gateAfter.line}`) }] : []),
      { term: 'In the code', text: <><WithLines text="The whole step" lines={uniq(s.anchors, 2)} /><SapName>{s.technicalName}</SapName></> },
    ],
  }));
  const pick = (position: number) => {
    setOpen(open === position ? null : position);
    if (open !== position) window.requestAnimationFrame(() => jumpTo(`doc-step-${position}`));
  };

  /* ---- 3: the rules ---- */
  const others = doc.rules.filter((r) => !/^BR-\d+$/.test(r.ref));
  const ruleGroups = [
    ...(reading
      ? reading.rules.map((g) => ({ key: g.key, title: g.title, note: g.note, rows: g.rows.map((r) => ({ key: r.id, cells: [<>{r.title}{r.field ? <SapName>{r.field}</SapName> : null}</>, r.text, r.value ?? 'No fixed value', chip(r.lines, 3)] })) }))
      : [{ key: 'rules', title: '', rows: doc.rules.filter((r) => /^BR-\d+$/.test(r.ref)).map((r, i) => ({ key: `${r.ref}-${i}`, cells: [r.condition || r.ref, r.effect, '', chip(r.anchors)] })) }]),
    { key: 'more-decisions', title: 'Other decision points in the code', note: 'They choose the path, but hold no value somebody fixed.', rows: others.map((r, i) => ({ key: `${r.ref}-${i}`, cells: [r.condition || r.ref, r.effect || 'Not said in the code.', 'No fixed value', chip(r.anchors)] })) },
  ];

  /* ---- 4: how it can end ---- */
  const stepNamed = (label: string) => /“(.+)”/.exec(label)?.[1] ?? null;
  const endRow = (r: NonNullable<DocumentationPage['ends']>['rows'][number], i: number) => {
    const at = stepNamed(r.label);
    const here = at ? doc.exceptions.filter((e) => e.where === at && !/continues|leaves its normal path/i.test(e.outcome)) : [];
    const message = here.find((e) => e.shown);
    return {
      key: `${r.label}-${i}`,
      cells: [
        <>{at ? `In “${at}”` : r.label}{r.count > 1 ? `, ${r.count} ways` : ''}</>,
        <WithLines key="w" text={r.detail ? `${upper(r.detail.replace(/ends early: /g, '').replace(/ · /g, '; '))}.` : 'The code names no reason.'} lines={uniq(here.flatMap((e) => e.anchors), 2)} />,
        at ? (message ? `A message on the screen: “${message.shown}”` : 'No message of its own.') : `What chapter ${chapterNumber('changes')} lists, wherever its condition was met.`,
      ],
    };
  };
  const warned = doc.exceptions.filter((e) => /continues/i.test(e.outcome));
  const endGroups = [
    { key: 'stops', title: 'It stops early', note: 'the later steps do not run', rows: (ends?.rows ?? []).filter((r) => stepNamed(r.label)).map(endRow) },
    { key: 'through', title: 'It goes through', note: 'every step had its turn', open: true, rows: (ends?.rows ?? []).filter((r) => !stepNamed(r.label)).map(endRow) },
    { key: 'warned', title: 'Something fails, and it goes on', note: 'a message is shown, the run continues', rows: warned.map((e, i) => ({ key: `w${i}`, cells: [e.shown ? `“${e.shown}”` : e.what, <WithLines key="w" text={e.where ? `In “${e.where}”` : 'On the way'} lines={uniq(e.anchors, 1)} />, 'A warning on the screen. The step goes on without it.'] })) },
  ];

  /* ---- 5: what it changes and reads ---- */
  const change = new Set(effects.flatMap((o) => o.objects.map((x) => x.toUpperCase())));
  const dataRow = (d: PdData, i: number) => ({ key: `${d.name}-${i}`, cells: [named(d.meaning, d.name), when(d.anchors), chip(d.anchors)] });
  const said = new Set([...doc.outputs.flatMap((o) => o.objects), ...writes.map((w) => w.name)].map((x) => x.toUpperCase()));
  const outRow = (o: ProcessDocument['outputs'][number], i: number) => ({ key: `o${i}`, cells: [named(o.what, o.objects.join(', ') || null), when(o.anchors), chip(o.anchors)] });
  const dataGroups = [
    { key: 'changes', title: 'It creates or changes', note: 'a new solution has to take this over, or stop it on purpose', rows: [...effects.map(outRow), ...writes.filter((w) => !change.has(w.name.toUpperCase())).map(dataRow)] },
    { key: 'reads', title: 'It only looks up', note: 'nothing is changed here', rows: reads.map(dataRow) },
    {
      key: 'exchanges',
      title: 'It shows or calls',
      note: 'screens, files and other programs',
      rows: [
        ...doc.outputs.filter((o) => !effects.includes(o)).map(outRow),
        ...doc.integrations.filter((x) => !said.has(x.name.toUpperCase())).map((x, i) => ({ key: `i${i}`, cells: [named(x.purpose || x.kind, x.name), when(x.anchors), chip(x.anchors)] })),
      ],
    },
    { key: 'controls', title: 'It checks or records', note: 'the controls the code shows', rows: doc.controls.map((c, i) => ({ key: `c${i}`, cells: [named(c.text, c.detail), when(c.anchors), chip(c.anchors)] })) },
  ];

  /* ---- 7: what it cannot tell ---- */
  const openGroups = [
    {
      key: 'unread',
      title: 'Parts nobody could read',
      note: 'missing here does not mean harmless',
      rows: unread.map((u) => {
        const w = unreadWords(u);
        return { key: `u${u.line}`, cells: [u.missing ? w.title : <>A call chosen while the program runs<SapName>{w.title}</SapName></>, `${w.text} ${w.next}`, chip([{ lineStart: u.line, lineEnd: u.line }])] };
      }),
    },
    { key: 'questions', title: 'Questions for the department', note: 'the code shows what happens, not whether it is wanted', rows: (reading?.questions ?? []).map((q) => ({ key: q.key, cells: [<span key="q" data-doc-question={q.key}>{q.title}</span>, q.text, chip(q.lines)] })) },
    {
      key: 'nowhere',
      title: 'Not written in any program',
      note: 'ask the people who work with it',
      rows: [
        { key: 'why', cells: ['Why the program was built', 'A program shows what it does, not why somebody wanted it.', 'none'] },
        { key: 'often', cells: ['How often it runs, and for whom', 'Your IT can look this up in the SAP system.', 'none'] },
        { key: 'owner', cells: ['Who answers for the process', 'Left free for your own standard.', 'none'] },
      ],
    },
  ];

  const ch = (key: DocChapterKey) => ({ id: chapterId(key), n: chapterNumber(key), title: DOC_CHAPTERS.find((c) => c.key === key)!.title, 'data-doc-chapter': key });
  const items = formats(p);
  return (
    <div ref={root} data-documentation-view="" data-process-document="">
      <Opening
        eyebrow="Process description, read from the code"
        title="What this program does, written down for everyone"
        lead="Read it here, look something up, or take it with you as a file. There is nothing to fill in and nothing to sign."
        actions={
          <>
            <UiButton variant="primary" icon={<Download size={20} aria-hidden={true} />} jump={DOC_EXPORT_ID}>
              Take it with you
            </UiButton>
            <UiButton variant="secondary" icon={<BookOpen size={20} aria-hidden={true} />} jump={DOC_READ_ID}>
              Read it here
            </UiButton>
          </>
        }
        factsTitle="What is in it"
        facts={[
          { icon: <Workflow size={20} aria-hidden={true} />, title: n ? `The process in ${plural(n, 'step')}` : 'No steps could be read', text: n ? (page.figure ? 'One picture, and every step explained.' : 'Every step explained.') : 'The program has no main flow the reading could follow.' },
          { icon: <ListChecks size={20} aria-hidden={true} />, title: page.rules.businessRules ? `${plural(page.rules.businessRules, 'business rule')} in plain sentences` : 'No business rule', text: page.rules.businessRules ? 'Each with the program line it comes from.' : 'The program holds no value somebody fixed.' },
          { icon: <ScanLine size={20} aria-hidden={true} />, title: p.reading === null ? 'Looking for gaps' : p.reading === 'failed' ? 'Gaps could not be looked for' : unread.length ? `${plural(unread.length, 'place')} nobody could read` : 'Every part could be read', text: p.reading === null ? undefined : unread.length || !reading ? 'The document names them. It does not guess.' : 'No file is missing and no call is chosen while it runs.' },
          { icon: <UserRound size={20} aria-hidden={true} />, title: 'Not confirmed by the department yet', text: 'It says what the code does, not what is wanted.' },
        ]}
        linked
        data-doc-opening=""
      />

      <Section id={DOC_READ_ID} title="The document" sub="The file you download holds the same content in the same order.">
        <Reader title="Contents of the document" chapters={DOC_CHAPTERS.map((c) => ({ id: c.id, title: c.nav }))} names="Show SAP names" placeholder="for example: price" data-doc-reader="">
          <Chapter {...ch('short')} text={<span data-doc-does="">{page.answer.does.map((s) => s.text).join(' ') || 'The process description of this program, read from its code.'}</span>}>
            <div data-doc-answer-facts="">
              <KeyValues lined items={short.map((r) => ({ label: r.term, value: <WithLines text={r.text} lines={r.lines} /> }))} />
            </div>
            {p.sourceLine ? <p data-doc-source-line="" className="u3-sub mt-3">{p.sourceLine}</p> : null}
          </Chapter>

          <Chapter {...ch('process')} text={n ? (page.figure ? 'Pick a step in the picture or in the list to see what it decides, reads and changes.' : 'Open a step to see what it decides, reads and changes.') : undefined}>
            {n ? (
              <>
                {page.figure ? (
                  <Figure caption={<><b>Figure 1.</b> The process as in Analyze, reconstructed from the code. It does not show how the program is used in practice.</>}>
                    <DocFigure figure={page.figure} open={open} onStep={pick} />
                  </Figure>
                ) : null}
                <StepFolds steps={steps} open={open} onOpen={setOpen} />
              </>
            ) : (
              <Honest title="No step could be read" text="The code has no main flow the reading could follow. The appendix holds every statement that was read." />
            )}
          </Chapter>

          <Chapter
            {...ch('rules')}
            text={page.rules.businessRules ? `${page.rules.businessRules === 1 ? 'The one rule' : `All ${page.rules.businessRules} rules`} with a value or a condition written into the program. To change one of them, a developer has to change the program.` : 'No value and no condition of the business is written into this program.'}
          >
            {doc.rules.length ? <FoldingTable label="The rules" columns={['Rule', 'What it does', 'Value in the program', 'Program line']} widths={[1.15, 1.9, 0.75, 0.55]} groups={ruleGroups} /> : null}
          </Chapter>

          <Chapter {...ch('stops')} text={ends ? `${plural(ends.total, 'way', 'ways')} on the map, and what is left behind in each of them.` : 'The map shows no end for a case.'}>
            {ends || warned.length ? <FoldingTable label="How it can end" columns={['How it ends', 'When', 'What is left behind']} widths={[1, 1.5, 1.3]} groups={endGroups} /> : null}
          </Chapter>

          <Chapter {...ch('changes')} text={dataGroups.some((g) => g.rows.length) ? 'What a change takes with it, if the program is replaced or switched off.' : 'It reads no table by name, changes no data and calls no other program by name.'}>
            {dataGroups.some((g) => g.rows.length) ? <FoldingTable label="What it changes and what it reads" columns={['What', 'When', 'Program line']} widths={[1.5, 1.3, 0.55]} groups={dataGroups} /> : null}
          </Chapter>

          <Chapter {...ch('roles')} text={page.roles.length ? `${plural(page.roles.length, 'role appears', 'roles appear')} in the code. Names and departments do not.` : p.rolesState === 'reading' ? 'Who takes part is being read from the code.' : p.rolesState === 'failed' ? 'Who takes part could not be read from the code.' : 'The code names no role. Who does which part is left to your department and to your own standard.'}>
            {page.roles.length ? (
              <div data-doc-roles="">
                <FoldingTable label="Who is involved" columns={['Role', 'What the program expects', 'Program line']} widths={[1, 1.9, 0.5]} groups={[{ key: 'roles', title: '', rows: page.roles.map((r, i) => ({ key: `r${i}`, cells: [r.role, upper(r.text), chip(r.anchors)] })) }]} />
              </div>
            ) : null}
          </Chapter>

          <Chapter {...ch('questions')} text="Gaps stay visible, here and in every file you download.">
            <div data-doc-questions={String(reading?.questions.length ?? 0)}>
              <FoldingTable label="What this document cannot tell you" columns={['Gap', 'What it means', 'Program line']} widths={[1.4, 1.6, 0.5]} groups={openGroups} />
            </div>
            {p.questionsHref && reading?.questions.length ? (
              <p className="cc-no-print">
                {reading.questionsMore > 0 ? `${plural(reading.questionsMore, 'more question')} and the answers stand in ` : 'The answers stand in '}
                <Link href={p.questionsHref} data-doc-questions-link="" className="u3-link">
                  Design
                </Link>
                .
              </p>
            ) : null}
          </Chapter>

          <Chapter {...ch('appendix')} text="For IT and for whoever keeps the document up to date." data-doc-appendix="">
            <Appendix>
              {p.proposals}
              {p.appendix}
            </Appendix>
          </Chapter>
        </Reader>
      </Section>

      <div className="cc-no-print">
        <Section id={DOC_EXPORT_ID} title="Take it into your own format" sub="Choose where the document should live. Your company's own standard stays in charge of the rest.">
          {items.length ? (
            <div data-documentation-exports="">
              <FormatPicker label="Format" items={items} />
              {/* Said for every reader, whichever format is picked (UX-029). */}
              {bpmnNote ? <ActionNote>{bpmnNote}</ActionNote> : null}
            </div>
          ) : (
            <Honest title="No file yet" text="The files are made from the code the last analysis signed, and this project has none." />
          )}
          <ContainsFree
            contains={{ title: 'What the document contains', icon: <Check aria-hidden={true} />, items: ['All seven chapters and the appendix', 'The picture of the process', 'The program line behind each rule', 'The gaps and the open questions'] }}
            free={{ title: 'Left free for your own standard', icon: <CircleDashed aria-hidden={true} />, items: ['Document number and version', 'Who owns the document', 'Who approves it, and when', 'How confidential it is'] }}
          />
        </Section>
        {p.next ? (
          <Closing
            data-doc-end=""
            title={!step ? 'Described. Does it also work?' : step.line ? 'The program is described.' : 'Described. One step comes first.'}
            text={!step ? 'Next come the cases somebody has to try, taken from these steps and rules.' : step.line ? `${step.line.replace(/\.$/, '')}.` : 'It is still missing on the way to the handover. The cases to try can be read before it.'}
            actions={
              <>
                <UiButton variant={step ? 'secondary' : 'primary'} href={p.next.href} iconEnd={step ? undefined : <ArrowRight size={20} aria-hidden={true} />}>
                  Open {p.next.label}
                </UiButton>
                {step?.href ? (
                  <UiButton variant={step.line ? 'secondary' : 'primary'} href={step.href} iconEnd={<ArrowRight size={20} aria-hidden={true} />} data-documentation-next={step.kind}>
                    {step.label}
                  </UiButton>
                ) : null}
              </>
            }
          />
        ) : null}
        <FootNotes
          items={[
            aiNames ? 'Read from the program code. Only the step names marked as AI were worded by a language model.' : 'Read from the program code. No language model wrote this text.',
            ...(analyzeHref ? [(
              <React.Fragment key="a">
                Something wrong in the process picture? It is corrected in{' '}
                <Link href={analyzeHref} className="u3-link">
                  Analyze
                </Link>
                .
              </React.Fragment>
            )] : []),
          ]}
        />
      </div>
    </div>
  );
}

/** One fold of the appendix, the same in a project and in the demo. */
export function DocFold({ id, title, count, open, children }: { id: string; title: React.ReactNode; count?: string; open?: boolean; children: React.ReactNode }) {
  return (
    <Fold title={title} note={count} open={open} data-doc-fold={id}>
      {children}
    </Fold>
  );
}
