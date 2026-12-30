/**
 * The Delivery screen as data (3.9.3): the opening, the first page of the package, its eight folders and the facts
 * beside them. The product page and the demo call the same functions, so they cannot say different things.
 *
 * Every verdict is read from a module that already owns it (`lib/delivery-view.ts`, `lib/handover.ts`); this file
 * only orders and words them. It names a file only when the ZIP or the audit pack really holds it.
 *
 * Pure: no React, no Firestore.
 */
import type { HandoverAnswer, TravelsOpen } from './delivery-view';

/** The screen's texts carry no long dashes. */
export const plainDash = (s: string) => s.replace(/\s+[—–]\s+/g, ': ');
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* ---------------------------------------------------------------- opening */

export interface DeliveryOpening {
  title: string;
  lead: string;
}

/** What the page answers. The verdict itself is `handoverAnswer`'s; the title says it in one line. */
export function deliveryOpening(answer: HandoverAnswer, made: { any: boolean; code: boolean }): DeliveryOpening {
  const lead = plainDash(cap(answer.answer.replace(/^(?:Not yet|Stop|Yes)\s*(?:[.—–:]\s*)/, '')));
  if (answer.verdict === 'stop') return { title: 'Stop. This must not be handed over yet.', lead };
  if (answer.verdict === 'yes') return { title: 'The package is ready to hand over.', lead };
  if (!made.any) return { title: 'There is nothing to hand over yet.', lead };
  return { title: made.code ? 'The package is ready. The new version is not.' : 'The package is ready. There is no new code in it.', lead };
}

/* ------------------------------------------------------------- first page */

export type StepKey = 'analyze' | 'tco' | 'design' | 'transformation' | 'documentation' | 'testing' | 'decision' | 'audit-pack';

export interface DeliveryStep {
  key: StepKey;
  done: boolean;
  failed?: boolean;
  /** The state in one sentence, as the tool bar's phase contract says it. */
  detail: string;
}

/** A line the handover still waits for (`handoverStillNeeded`), or the demo's own list. */
export interface NeededLine {
  key: string;
  text: string;
  step: StepKey;
}

export interface FirstPageRow {
  key: string;
  step?: StepKey;
  mark?: 'done' | 'open' | 'failed';
  needed?: string;
  travels?: string;
  title: string;
  where: string;
  lines?: number[];
  who: string;
  look: { label: string; href: string } | null;
}

export interface FirstPage {
  done: FirstPageRow[];
  open: FirstPageRow[];
  ask: FirstPageRow[];
}

export interface Place {
  label: string;
  href: string;
}

const STEP: Readonly<Record<StepKey, { done: string; missing: string; group: 'open' | 'ask'; who: string }>> = {
  analyze: { done: 'The program is analyzed', missing: 'The program has to be analyzed', group: 'open', who: 'IT' },
  documentation: { done: 'The process is described', missing: 'The description is missing', group: 'open', who: 'IT' },
  tco: { done: 'The ways are compared', missing: 'What would each way cost?', group: 'ask', who: 'Management and IT' },
  transformation: { done: 'The new code is written, as a draft', missing: 'There is no new code yet', group: 'open', who: 'Developer' },
  decision: { done: 'The decision is confirmed', missing: 'What should happen to the program?', group: 'ask', who: 'Management' },
  design: { done: 'The target is confirmed', missing: 'Where should the new version run?', group: 'ask', who: 'IT' },
  testing: { done: 'The tests have a result', missing: 'Does the new version work in SAP?', group: 'ask', who: 'Department and IT' },
  'audit-pack': { done: 'The signed file is sealed', missing: 'The signed file is not sealed yet', group: 'open', who: 'You' },
};
const STEP_ORDER: readonly StepKey[] = ['analyze', 'documentation', 'tco', 'transformation', 'decision', 'design', 'testing', 'audit-pack'];

export function firstPage(input: {
  steps: readonly DeliveryStep[];
  needed: readonly NeededLine[];
  travels: readonly TravelsOpen[];
  /** The cases to try, read from the program (`lib/testing-screen.ts`). */
  cases: number;
  /** The program lines nobody could read. */
  unread: readonly number[];
  keyUser?: boolean;
  place: (step: StepKey) => Place | null;
}): FirstPage {
  const page: FirstPage = { done: [], open: [], ask: [] };
  const travelOf: Record<string, StepKey> = { 'tests-closed': 'testing', conditions: 'decision' };
  const codeTravels = input.travels.some((t) => t.key === 'code-draft');
  for (const key of STEP_ORDER) {
    const step = input.steps.find((s) => s.key === key);
    if (!step) continue;
    const words = STEP[key];
    const needed = input.needed.filter((n) => n.step === key);
    if (needed.length === 0 && step.done) {
      page.done.push({
        key,
        step: key,
        mark: 'done',
        title: key === 'transformation' && input.keyUser ? 'The steps for a key user are written' : words.done,
        where: plainDash(step.detail),
        who: 'Nothing to do',
        look: input.place(key),
      });
      continue;
    }
    const lines = needed.length ? needed : [null];
    lines.forEach((n, i) => {
      page[words.group].push({
        key: n ? `${key}-${n.key}` : key,
        step: i === 0 ? key : undefined,
        mark: step.failed ? 'failed' : step.done ? 'done' : 'open',
        needed: n?.key,
        title: words.missing,
        where: n ? sentenceOf(n.text, step, key) : plainDash(step.detail),
        who: words.who,
        look: input.place(key),
      });
    });
  }
  if (input.cases > 0)
    page.done.splice(Math.min(2, page.done.length), 0, { key: 'cases', title: 'The cases to try are written', where: `${count(input.cases, 'case')} with the expected result, read from the program.`, who: 'Nothing to do', look: input.place('testing') });
  if (input.unread.length > 0)
    page.open.unshift({
      key: 'unread',
      title: input.unread.length === 1 ? 'One place could not be read' : `${input.unread.length} places could not be read`,
      where: 'Nobody knows from the code what happens there.',
      lines: input.unread.slice(0, 4),
      who: 'IT',
      look: input.place('analyze'),
    });
  for (const t of input.travels) {
    const step = travelOf[t.key] ?? 'transformation';
    page.open.push({ key: `travels-${t.key}`, travels: t.key, title: plainDash(t.title), where: plainDash(t.detail), who: step === 'transformation' ? 'Developer' : step === 'decision' ? 'Management' : 'Department and IT', look: input.place(step) });
  }
  // The draft is said once: as what is open, not also as done.
  if (codeTravels) {
    const at = page.done.findIndex((r) => r.step === 'transformation');
    const row = page.open.find((r) => r.travels === 'code-draft');
    if (at >= 0 && row) {
      row.step = 'transformation';
      row.mark = 'done';
      page.done.splice(at, 1);
    }
  }
  return page;
}

function sentenceOf(text: string, step: DeliveryStep, key: StepKey): string {
  const t = `${plainDash(cap(text)).replace(/\.$/, '')}.`;
  // The two acts carry their own state beside what is still needed ("Not sealed", "Not confirmed").
  return key === 'decision' || key === 'audit-pack' ? `${plainDash(step.detail).replace(/\.$/, '')}. ${t}` : t;
}

export const firstPageLine = (page: FirstPage, today: string | null) =>
  `${today ? `State of ${today}. ` : ''}${count(page.done.length, 'thing')} done, ${page.open.length} open, ${page.ask.length} to decide or to test.`;

/* ---------------------------------------------------------------- folders */

export const DELIVERY_READERS = ['everyone', 'department', 'management', 'developer', 'auditor'] as const;
export type DeliveryReader = (typeof DELIVERY_READERS)[number];
export const DELIVERY_READER_NAMES: Readonly<Record<DeliveryReader, string>> = { everyone: 'Everyone', department: 'Department', management: 'Management', developer: 'Developer', auditor: 'Auditor' };

export type FolderKey = 'start' | 'description' | 'rules' | 'code' | 'tests' | 'checks' | 'slides' | 'signed';

export interface DeliveryFile {
  key: string;
  title: string;
  text: string;
  path?: string;
}

export interface DeliveryFolder {
  key: FolderKey;
  title: string;
  sub: string;
  readers: readonly DeliveryReader[];
  pill: { text: string; tone: 'info' | 'warning' | 'proven' | 'neutral' | 'error' };
  know: string;
  files: DeliveryFile[];
  /** Said when the folder holds nothing. */
  empty: string;
}

export interface FolderFacts {
  /** Something can go into the ZIP. */
  zip: boolean;
  code: 'abap' | 'node' | 'key-user' | null;
  codeStale: boolean;
  documentation: boolean;
  businessDocumentation: boolean;
  documentationStale: boolean;
  bpmn: boolean;
  spec: boolean;
  analysis: boolean;
  design: boolean;
  rules: number | null;
  costs: boolean;
  decided: boolean;
  tests: boolean;
  engineCases: boolean;
  /** The state word of the tests facet: "Not yet", "Passed", "Written, not run" … */
  testsWord: string;
  slides: boolean;
  /** The state word of the audit pack: "Sealed", "Not sealed", "Blocked", "Not available" … */
  packWord: string;
  signed: boolean;
}

const file = (key: string, title: string, text: string, path?: string): DeliveryFile => ({ key, title, text, path });

export function deliveryFolders(f: FolderFacts): DeliveryFolder[] {
  const notYet = { text: 'Not yet', tone: 'neutral' as const };
  const has = (...files: Array<DeliveryFile | false>) => files.filter((x): x is DeliveryFile => !!x);
  return [
    {
      key: 'start',
      title: 'Start here',
      sub: 'the first page and the list of files',
      readers: ['department', 'management', 'developer', 'auditor'],
      pill: f.zip ? { text: 'Done', tone: 'info' } : notYet,
      know: 'Read this first. It names every gap.',
      files: f.zip
        ? has(file('status', 'First page', 'done, open, to decide or to test', 'STATUS.md'), file('readme', 'Guide to the package', 'what is in which folder, and how to import it', 'README.md'), file('manifest', 'List of all files', 'with a fingerprint for each', 'manifest.json'))
        : [],
      empty: 'It is written as soon as there is new code, a test or a description to put in the package.',
    },
    {
      key: 'description',
      title: 'Description',
      sub: 'what the program does, for readers',
      readers: ['department', 'developer'],
      pill: f.documentationStale ? { text: 'Out of date', tone: 'warning' } : f.documentation || f.businessDocumentation ? { text: 'Done', tone: 'info' } : notYet,
      know: 'Read from the code, not confirmed by the department. The process picture and the requirements are downloads of their own.',
      files: [
        file('documentation', 'Process description', f.documentation ? 'every step, with its lines' : 'not written yet', 'docs/process-documentation.md'),
        ...has(f.businessDocumentation && file('business', 'Business description', 'operating procedures, roles and controls, written by a language model', 'docs/business-documentation.md'), f.analysis && file('analysis', 'The analysis in words', 'what was found, for readers', 'docs/business-analysis.md')),
        file('bpmn', 'Process picture', f.bpmn ? 'BPMN 2.0, opens in SAP Signavio and other process tools' : 'not available for this state of the program'),
        file('spec', 'Requirements', f.spec ? 'what a new solution has to do' : 'not started, written in Design'),
      ],
      empty: '',
    },
    {
      key: 'rules',
      title: 'Rules and decisions',
      sub: 'what has to be kept, changed or dropped',
      readers: ['department', 'management', 'developer'],
      pill: f.decided ? { text: 'Decided', tone: 'info' } : { text: 'Decision open', tone: 'warning' },
      know: f.decided ? 'The decision is a statement of the account that confirmed it.' : 'The rules are complete for the parts that could be read. The decision is missing.',
      files: f.zip
        ? has(
            file('rules', f.rules ? `The ${f.rules} rules` : 'The rules', 'to read, and as a spreadsheet', 'docs/rule-register.md, docs/rule-register.csv'),
            file('decision', 'Decision', f.decided ? 'what was chosen, by whom, and the reasons' : 'today it says: nothing decided', 'docs/decision.md'),
            f.costs && file('costs', 'Cost comparison', 'a scenario from your figures, not a quote', 'docs/cost-revision.md'),
            f.design && file('design', 'Solution design', 'how the new version is built', 'docs/solution-design.md'),
          )
        : [],
      empty: 'These files are written with the package.',
    },
    {
      key: 'code',
      title: f.code === 'key-user' ? 'Steps for a key user' : 'New code',
      sub: f.code === 'key-user' ? 'what to set up in SAP, without code' : f.code === 'node' ? 'a first version for SAP BTP' : 'a first version for ABAP Cloud',
      readers: ['developer'],
      pill: f.code === null ? notYet : f.codeStale ? { text: 'Out of date', tone: 'warning' } : f.code === 'key-user' ? { text: 'Done', tone: 'info' } : { text: 'Draft', tone: 'warning' },
      know: f.code === 'key-user' ? 'Nothing is built here. A key user sets it up in the system and checks it there.' : 'Do not use it in daily work. A developer has to read, activate and test it.',
      files: [
        file('code', f.code === 'key-user' ? 'The step list' : 'The program objects', f.code === null ? 'none yet' : f.code === 'key-user' ? 'with a check for each step' : f.code === 'abap' ? 'ready to import into a development system' : 'a project for the SAP Business Technology Platform', f.code === 'key-user' ? 'docs/key-user-steps.md' : 'src/'),
        ...has(f.code === 'abap' && file('abapgit', 'Import settings', 'so that SAP finds the objects', '.abapgit.xml'), f.zip && file('guide', 'Guide for developers', 'rules for this route, with the SAP tables the program uses', 'docs/developer-guidelines.md')),
      ],
      empty: '',
    },
    {
      key: 'tests',
      title: 'Tests',
      sub: 'small checks for developers',
      readers: ['department', 'developer'],
      pill: { text: f.testsWord, tone: f.testsWord === 'Passed' ? 'info' : f.testsWord === 'Not yet' ? 'neutral' : 'warning' },
      know: 'The checks are read from the old program. The cases for people are in Testing, with a list to take along.',
      files: [
        file('tests', 'Test code', f.tests ? 'small checks for the new code' : 'not written yet', f.code === 'abap' ? 'src/ (test class)' : 'src/test.ts'),
        ...has(f.tests && f.engineCases && file('engine-cases', 'Values and expected results', 'the limits of the old program, as data', 'test/engine-cases.json')),
      ],
      empty: '',
    },
    {
      key: 'checks',
      title: 'Check reports',
      sub: 'what was checked here, and what was not',
      readers: ['developer', 'auditor'],
      pill: f.code === 'abap' ? { text: 'Not in SAP', tone: 'warning' } : notYet,
      know: 'A check of the written code, outside SAP. It does not replace an activation.',
      files: f.code === 'abap' ? [file('check', 'Check report', 'errors, warnings and blind spots', 'checks/abaplint.md'), file('check-data', 'The same as data', 'for a build pipeline', 'checks/abaplint.json')] : [],
      empty: f.code === 'node' || f.code === 'key-user' ? 'This way has no ABAP code, so there is no ABAP check. The guide of the package says how to build and test it.' : 'There is no code to check yet.',
    },
    {
      key: 'slides',
      title: 'Slides',
      sub: 'seven slides for a meeting',
      readers: ['management'],
      pill: f.slides ? { text: 'Done', tone: 'info' } : { text: 'Not available', tone: 'neutral' },
      know: 'Built from the analysis. No language model wrote them, and they promise no savings. You look at them here; they are not in the package file.',
      files: [file('slides', 'Slides', f.slides ? 'shown below' : 'not available')],
      empty: '',
    },
    {
      key: 'signed',
      title: 'Signed analysis',
      sub: 'for audit and for later questions',
      readers: ['management', 'auditor'],
      pill: { text: f.packWord, tone: f.packWord === 'Sealed' ? 'proven' : f.packWord === 'Blocked' ? 'error' : f.signed ? 'warning' : 'neutral' },
      know: 'The signature shows that nothing was changed. It does not judge the program. It is a file of its own, beside the package.',
      files: f.signed ? SIGNED_FILES.map((x) => ({ ...x })) : [],
      empty: 'It is sealed only for a signed analysis, and there is none here.',
    },
  ];
}

/** The thirteen files of the audit pack in five groups; `tests/delivery-screen-393.spec.ts` holds them against `AUDIT_PACK_FILES`. */
export const SIGNED_FILES: readonly DeliveryFile[] = [
  file('summary', 'Summary and findings', 'what was found, with the reasons and the recommendation', '00-executive-summary.md, 00-executive-summary.doc, 00-provenance.md, 02-decision-record.json, 03-findings.csv, 06-architecture-decision-record.md'),
  file('fingerprint', 'Fingerprint of the program', 'shows which version was analyzed', '01-input-fingerprint.json, 08-input-manifest.json'),
  file('limits', 'Known limits', 'what the analysis cannot see, and whether a language model took part', '04-model-card.md, 05-known-limitations.md, 09-evidence-chain.json'),
  file('attested', 'Your own statements', 'what you chose and stated, sealed as your word', '07-user-attested.md'),
  file('signature', 'Signature', 'to check with or without an account', 'manifest.json'),
];

export const readersOf = (folder: DeliveryFolder): string =>
  folder.readers.length === DELIVERY_READERS.length - 1 ? 'Everyone' : folder.readers.map((r) => DELIVERY_READER_NAMES[r]).join(', ');
