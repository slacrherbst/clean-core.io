'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CircleCheck, Code, Flag, FileText, FlaskConical, ListChecks, PencilLine, Presentation, Route, ShieldCheck, SpellCheck, UserRound } from 'lucide-react';
import {
  ActionNote,
  Tick,
  Closing,
  Command,
  Definitions,
  Fold,
  FoldList,
  FoldTable,
  FolderDetail,
  FolderList,
  FootNotes,
  WordLink,
  LineList,
  Opening,
  Pill,
  Section,
  SectionRows,
  Segmented,
  StepList,
  UiButton,
  WithLines,
  Workbench,
  jumpTo,
  type Fact,
} from '@/components/ui393';
import { formatTextDate } from '@/lib/format';
import { NEVER_IN_PACK, PROOF_GROUP_LABELS, type ProofRow, type ProofStatus } from '@/lib/delivery-view';
import {
  DELIVERY_READERS,
  DELIVERY_READER_NAMES,
  firstPageLine,
  plainDash,
  readersOf,
  type DeliveryFolder,
  type DeliveryReader,
  type FirstPage,
  type FirstPageRow,
  type FolderKey,
} from '@/lib/delivery-screen';

/**
 * The Delivery tool (3.9.3, `scratch/mockup-tools/delivery.html`): what can be handed over today, the first page of the
 * package, its eight folders with who needs them, what is proven and what is not, and the part for IT and auditors.
 * One page for every reader. Pure presentation: the product page and the demo pass the data and the actions in.
 */

const FOLDER_ICONS: Readonly<Record<FolderKey, React.ReactNode>> = {
  start: <Flag size={20} aria-hidden={true} />,
  description: <FileText size={20} aria-hidden={true} />,
  rules: <ListChecks size={20} aria-hidden={true} />,
  code: <Code size={20} aria-hidden={true} />,
  tests: <FlaskConical size={20} aria-hidden={true} />,
  checks: <SpellCheck size={20} aria-hidden={true} />,
  slides: <Presentation size={20} aria-hidden={true} />,
  signed: <ShieldCheck size={20} aria-hidden={true} />,
};

/** Element ids the folders own: a jump to one of them opens its folder. */
const FOLDER_OF_ID: Readonly<Record<string, FolderKey>> = { 'audit-pack': 'signed', 'presentation-preview': 'slides' };

export interface FileExtra {
  title?: React.ReactNode;
  text?: React.ReactNode;
  action?: React.ReactNode;
  data?: { [data: `data-${string}`]: string | undefined };
}

export interface DeliveryViewProps {
  /** The demo puts its mark in front of the question. */
  eyebrow?: string;
  opening: { title: string; lead: string; verdict: string };
  /** The buttons of the opening card and the sentence under them. */
  actions: React.ReactNode;
  next: { kind: string; note: React.ReactNode };
  facts: readonly Fact[];
  program: string;
  page: FirstPage;
  /** Said on the first page when nothing holds the handover back. */
  nothingOpen?: string;
  folders: readonly DeliveryFolder[];
  files?: Readonly<Record<string, FileExtra>>;
  more?: Partial<Readonly<Record<FolderKey, React.ReactNode>>>;
  /** The download, and what it holds. */
  foot: React.ReactNode;
  /** Under the workbench: an error, a refused package. */
  notices?: React.ReactNode;
  proof: readonly ProofRow[];
  demo?: boolean;
  chain?: { links: ReadonlyArray<{ key: string; state: string; text: string }>; pack: ReadonlyArray<{ id: string; provenance: string; label: string; text: string }> };
  importSteps: readonly React.ReactNode[];
  importLead: React.ReactNode;
  happened: React.ReactNode;
  happenedNote?: string;
  closing: { title: string; text: string; actions: React.ReactNode };
}

const PROOF_WORDS: Readonly<Record<ProofStatus, { text: string; tone: 'proven' | 'info' | 'neutral' }>> = {
  signed: { text: 'Signed', tone: 'proven' },
  sealed: { text: 'Sealed, your word', tone: 'info' },
  'not-signed': { text: 'Not signed', tone: 'neutral' },
  never: { text: 'Never signed', tone: 'neutral' },
  'not-yet': { text: 'Not yet', tone: 'neutral' },
};

const DOT: Readonly<Record<keyof FirstPage, 'done' | 'open' | 'ask'>> = { done: 'done', open: 'open', ask: 'ask' };
const GROUPS: ReadonlyArray<{ key: keyof FirstPage; title: string; note: string }> = [
  { key: 'done', title: 'Done', note: 'can be used as it is' },
  { key: 'open', title: 'Still open', note: 'somebody has to do something' },
  { key: 'ask', title: 'To decide or to test', note: 'the code cannot answer this' },
];

export default function DeliveryView(p: DeliveryViewProps) {
  const [reader, setReader] = useState<DeliveryReader>('everyone');
  const [folder, setFolder] = useState<FolderKey>('start');
  const [names, setNames] = useState(false);
  // The day is the reader's: known in the browser, never printed into a page that was built on another day.
  const [today, setToday] = useState<string | null>(null);

  const open = useCallback((id: string) => {
    const key = FOLDER_OF_ID[id];
    if (key) setFolder(key);
    const el = document.getElementById(id);
    if (el instanceof HTMLDetailsElement) el.open = true;
    window.requestAnimationFrame(() => jumpTo(id));
  }, []);

  useEffect(() => {
    setToday(formatTextDate(new Date()));
    const go = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (id) open(id);
    };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, [open]);

  const needs = (f: DeliveryFolder) => reader === 'everyone' || f.readers.includes(reader);
  const n = p.folders.filter(needs).length;
  const pickReader = (r: DeliveryReader) => {
    setReader(r);
    const now = p.folders.find((f) => f.key === folder);
    if (r !== 'everyone' && now && !now.readers.includes(r)) setFolder(p.folders.find((f) => f.readers.includes(r))?.key ?? folder);
  };

  const row = (r: FirstPageRow) => ({
    key: r.key,
    'data-handover-step': r.step,
    'data-handover-step-mark': r.step ? r.mark : undefined,
    'data-still-needed-item': r.needed,
    'data-travels-item': r.travels,
    cells: [
      r.title,
      <WithLines key="w" text={r.where} lines={r.lines?.map((l) => ({ lineStart: l, lineEnd: l }))} />,
      r.who,
      r.look ? (
        <WordLink key="l" href={r.look.href} onClick={r.look.href.startsWith('#') ? () => open(r.look!.href.slice(1)) : undefined}>
          {r.look.label}
        </WordLink>
      ) : (
        ''
      ),
    ],
  });

  return (
    <>
      <Opening
        data-handover-answer=""
        data-handover-verdict={p.opening.verdict}
        eyebrow={p.eyebrow ?? 'What you can hand over today'}
        title={p.opening.title}
        lead={p.opening.lead}
        actions={
          <>
            {p.actions}
            <ActionNote data-handover-next={p.next.kind}>{p.next.note}</ActionNote>
          </>
        }
        factsTitle="At a glance"
        facts={p.facts}
        linked
      />

      <Section id="before-go-live" data-shot="delivery-page-one" title="The first page of the package" sub="Whoever opens the package reads this first. It always reflects the state on the day of the download." data-handover-open="">
        <FoldTable
          label="The first page of the package"
          head={{ title: p.program, text: `${firstPageLine(p.page, today)}${p.nothingOpen ? ` ${p.nothingOpen}` : ''}` }}
          columns={['What', 'Where it stands', 'Who', 'Look at it in']}
          widths={[1.3, 1.8, 0.9, 1.1]}
          groups={GROUPS.filter((g) => p.page[g.key].length > 0).map((g) => ({ key: g.key, title: g.title, note: g.note, dot: DOT[g.key], open: true, rows: p.page[g.key].map(row) }))}
        />
      </Section>

      <Section id="in-the-package" data-shot="delivery-parts" title="What is inside, and who needs it" sub="Eight folders. Pick a reader to see what matters for them, or open a folder." data-handover-package="">
        <Workbench
          listWidth="minmax(0, 0.8fr)"
          top={
            <>
              <b>I hand it to</b>
              <Segmented dataName="segment" label="I hand it to" value={reader} options={DELIVERY_READERS.map((r) => ({ value: r, label: DELIVERY_READER_NAMES[r] }))} onChange={pickReader} />
              <p aria-live="polite">{reader === 'everyone' ? 'All 8 folders.' : `${n} of 8 folders matter here.`}</p>
            </>
          }
          list={
            <FolderList
              label="Folders"
              items={p.folders.map((f) => ({ key: f.key, icon: FOLDER_ICONS[f.key], title: f.title, sub: f.sub, quiet: !needs(f), pill: <Pill tone={f.pill.tone}>{f.pill.text}</Pill> }))}
              value={folder}
              onPick={(k) => setFolder(k as FolderKey)}
            />
          }
          foot={
            <>
              {p.foot}
              <Tick label="Show file names" checked={names} onChange={setNames} />
            </>
          }
        >
          {p.folders.map((f) => (
            <FolderDetail
              key={f.key}
              id={f.key === 'signed' ? 'audit-pack' : undefined}
              data-folder-detail={f.key}
              hidden={f.key !== folder}
              title={f.title}
              text={`${f.sub.charAt(0).toUpperCase()}${f.sub.slice(1)}`}
              names={names}
              empty={f.empty}
              files={f.files.map((x) => {
                const extra = p.files?.[x.key];
                return { key: x.key, title: extra?.title ?? x.title, text: extra?.text ?? x.text, path: x.path, action: extra?.action, data: extra?.data };
              })}
              facts={[
                { title: 'Who needs it', text: readersOf(f) },
                { title: 'Good to know', text: f.know },
              ]}
            >
              {p.more?.[f.key]}
            </FolderDetail>
          ))}
        </Workbench>
        {p.notices ? (
          <div id="package-message" className="scroll-mt-32">
            {p.notices}
          </div>
        ) : null}
      </Section>

      <Section id="proof" title="What is proven, and what is not" sub={p.demo ? 'So it is in a package of your own. In the demo nothing is signed and nothing is kept.' : 'A signature shows that nothing was changed. It does not show that something is right.'} data-proof="">
        <SectionRows
          label="What is proven, and what is not"
          columns={['What', 'What you can rely on', 'What it does not say']}
          widths={[1.15, 1.35, 1.35]}
          groups={[
            {
              key: 'three',
              rows: [
                { key: 'signed', icon: <ShieldCheck size={20} aria-hidden={true} />, tone: 'proven', title: <b>{p.demo ? 'A signature: not in the demo' : 'Signed by Clean-Core.io'}</b>, sub: 'the analysis: findings, score, reasons', cells: [p.demo ? 'In a package of your own: it is exactly what the analysis found in your program, and anyone can check that.' : 'It is exactly what the analysis found in the program you uploaded. Anyone can check that.', 'Whether the program does what your department wants.'] },
                { key: 'word', icon: <UserRound size={20} aria-hidden={true} />, title: <b>Your own word</b>, sub: 'what you chose or stated', cells: [p.demo ? 'With an account it is kept with your name and the time. Here nothing is kept.' : 'It is kept with your account and the time.', 'Whether it is true. We did not check it.'] },
                { key: 'not-signed', icon: <PencilLine size={20} aria-hidden={true} />, title: <b>Not signed</b>, sub: 'new code, tests, texts, slides, costs', cells: ['The list of files has a fingerprint for each, so you can see if one was changed.', 'Whether the code works. A draft stays a draft until SAP has run it.'] },
              ],
            },
          ]}
        />
      </Section>

      <Section title="For IT and for auditors" sub="Checking a package, importing the code, and what stays in your hands." data-delivery-experts="">
        <FoldList>
          <Fold title="Statement by statement: what is signed today" data-proof-detail="">
            <SectionRows
              label="Every statement and whether it is signed"
              columns={['Statement', 'What it rests on', 'Status']}
              widths={[1.1, 2, 0.7]}
              groups={(['server', 'yours', 'not-signed'] as const).map((g) => ({
                key: g,
                title: PROOF_GROUP_LABELS[g],
                rows: p.proof
                  .filter((r) => r.group === g)
                  .map((r) => {
                    const status: ProofStatus = p.demo && r.status !== 'never' ? 'not-yet' : r.status;
                    return {
                      key: r.key,
                      'data-proof-row': r.key,
                      'data-proof-status': status,
                      icon: g === 'server' ? <ShieldCheck size={18} aria-hidden={true} /> : g === 'yours' ? <UserRound size={18} aria-hidden={true} /> : <PencilLine size={18} aria-hidden={true} />,
                      tone: status === 'signed' ? ('proven' as const) : undefined,
                      title: r.statement,
                      sub: r.file ?? undefined,
                      cells: [p.demo ? (r.status === 'never' ? 'Never part of the signed file.' : r.file ? 'In a real project: in the signed file.' : 'In a real project: on the project, not signed.') : plainDash(r.restsOn), <Pill key="s" tone={PROOF_WORDS[status].tone}>{PROOF_WORDS[status].text}</Pill>],
                    };
                  }),
              }))}
            />
          </Fold>
          {p.chain ? (
            <Fold title="From the program to the decision, link by link" note={`${p.chain.links.filter((l) => l.state === 'on-record').length} of ${p.chain.links.length} on record`} data-chain-detail="">
              <LineList items={p.chain.links.map((l) => ({ key: l.key, id: `chain-${l.key}`, text: plainDash(l.text.replace(' — ', ', ')), data: { 'data-chain-link': l.key, 'data-chain-state': l.state } }))} />
              <p>
                <b>What the signed file says about its own chain</b>
              </p>
              {/* The state of this project's record per step, in words, never the kind of coverage a step could have
                  (UX review 22.11.2026, Q6): no "Decision, confirmed" where nobody confirmed anything. */}
              <LineList
                data-pack-chain=""
                items={p.chain.pack.map((s) => ({
                  key: s.id,
                  text: (
                    <>
                      <b>{s.label}:</b> {plainDash(s.text)}
                    </>
                  ),
                  data: { 'data-pack-chain-step': s.id, 'data-pack-chain-status': s.provenance },
                }))}
              />
            </Fold>
          ) : null}
          <Fold id="check-a-package" title="Check a package somebody gave you" data-pack-check="">
            <p>Choose the file on the check page. The check runs in the browser and the file is not uploaded. It says whether the signature is valid and whether a file was changed, added or removed. No account is needed.</p>
            <UiButton href="/verify-pack" variant="secondary" icon={<ShieldCheck size={20} aria-hidden={true} />}>
              Check a package
            </UiButton>
            <p>Without a connection, with the published key, the signed file and the package together:</p>
            <Command>node scripts/verify-pack.mjs pack.zip --package package.zip</Command>
            <p>Result 0 means verified, 1 means the check failed, 2 means it could not be checked. “Could not check” never means “forged”. For the package, “verified” means it matches its own list of files and names the signed analysis.</p>
          </Fold>
          <Fold id="import-into-sap" title="Import the new code into SAP" data-delivery-import="">
            <p>{p.importLead}</p>
            <StepList items={p.importSteps} />
          </Fold>
          <Fold title="What stays in your hands" data-yours-in-your-system="">
            <p>Activation, transport, acceptance by the department and the day of the switch happen in your SAP system. This page does not see them and never says “live”.</p>
          </Fold>
          <Fold title="What never goes into the signed file" data-signature-covers="">
            <p>These can be in the package. They are never signed.</p>
            <Definitions wide lined items={NEVER_IN_PACK.map(([title, text]) => ({ title, text }))} />
          </Fold>
          <Fold id="timeline" title="What happened so far" note={p.happenedNote} data-handover-timeline="">
            {p.happened}
          </Fold>
        </FoldList>
      </Section>

      <Closing title={p.closing.title} text={p.closing.text} actions={p.closing.actions} />
      <FootNotes items={['Made from the program code, its analysis and what you decided.', 'Nothing leaves this page until you download it.', 'Every download shows the state of that day.']} />
    </>
  );
}

/** The four facts of the opening card, the same words for the product and the demo. */
export function deliveryFacts(f: { lines: number | null; analyzed: boolean; code: 'draft' | 'key-user' | null; decision: string | null; signed: boolean; sealedOn?: string | null; demo?: boolean }): Fact[] {
  return [
    f.analyzed
      ? { icon: <CircleCheck size={20} aria-hidden={true} />, title: 'The analysis is done', text: f.lines ? `Read from the ${f.lines} lines of the program.` : 'Read from the program.' }
      : { icon: <CircleCheck size={20} aria-hidden={true} />, title: 'The analysis is missing', text: 'Everything else is built on it.' },
    f.code === 'draft'
      ? { icon: <PencilLine size={20} aria-hidden={true} />, title: 'The new code is a draft', text: 'It has not been activated in SAP.' }
      : f.code === 'key-user'
        ? { icon: <PencilLine size={20} aria-hidden={true} />, title: 'No new code is needed', text: 'A key user sets it up in the system.' }
        : { icon: <PencilLine size={20} aria-hidden={true} />, title: 'There is no new code', text: f.demo ? 'The demo writes none.' : 'It is written in Transformation.' },
    f.decision ? { icon: <Route size={20} aria-hidden={true} />, title: 'The decision is confirmed', text: f.decision } : { icon: <Route size={20} aria-hidden={true} />, title: 'Nothing is decided', text: 'Keep, rebuild, use SAP standard or retire.' },
    f.signed
      ? { icon: <ShieldCheck size={20} aria-hidden={true} />, title: 'The analysis is signed', text: f.sealedOn ? `Sealed on ${f.sealedOn}. A later change would show.` : 'A later change to it would show.' }
      : { icon: <ShieldCheck size={20} aria-hidden={true} />, title: 'Nothing is signed', text: f.demo ? 'A demo is never signed.' : 'Only a signed analysis can be sealed.' },
  ];
}
