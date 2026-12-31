/**
 * What the Decide page says (3.9.3, mock-up `decide.html`): the four ways with the reasons for and against each, what
 * is not known, what comes next, and the same questions put to every way. Pure, so the product and the demo say the
 * same and `tests/decide-view.spec.ts` can check it without a page.
 *
 * It measures nothing itself. The evidence for a way is `decisionOptionsView` (ADR-079), the parts and lines are the
 * findings of the run, the amounts are `decideCostLine`. Three answers only a person can give change the reasons on the
 * page at once; they are never stored and never change what the server reads as indicated.
 *
 * For a run of engine 6b (3.9.4) the cards carry reasons and no verdict (`lib/decision-criteria.ts`): the page then points
 * to a way only after a person has answered, never from the code or the usage figures alone.
 */
import type { DecideCostLine } from './decide';
import { DECISION_OPTIONS, DECISION_OPTION_LABELS, type DecisionOption } from './decision-options';
import type { CriterionKey, OptionCriterion } from './decision-criteria';
import type { OptionCard } from './decision-option-signals';
import type { ItFindingRow, ItFindingsSource } from './it-findings';
import type { TargetArchitectureCode } from './project-commands';
import type { StandardTouch } from './standard-touch';

export type Answer = '?' | 'y' | 'n';
export type AnswerKey = 'standard' | 'used' | 'called';
export type Answers = Readonly<Record<AnswerKey, Answer>>;
export const NO_ANSWERS: Answers = Object.freeze({ standard: '?', used: '?', called: '?' });

export type DecideLines = ReadonlyArray<readonly [number, number]>;
export interface Reason {
  title: string;
  text?: string;
  lines?: DecideLines;
}
export interface WayReasons {
  for: Reason[];
  against: Reason[];
  open: Reason[];
}

export interface DecideFacts {
  cards: readonly OptionCard[];
  /** The way the evidence points to, or `null` when none or more than one stands out. */
  indicated: DecisionOption | null;
  /** The findings of the run; `null` while they are read, or when they could not be. */
  findings: ItFindingsSource | null;
  touch: StandardTouch | null;
  cost: DecideCostLine;
  /** The way to rebuild: the reader's own, else the analysis'. */
  route: TargetArchitectureCode | null;
  missing: { count: number; lines: readonly number[] };
  /** Calls whose target is only known when the program runs. */
  dynamic: { count: number; lines: readonly number[] };
  chosen: DecisionOption | null;
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const count = (n: number) => WORDS[n] ?? String(n);
const Count = (n: number) => upper(count(n));
const many = (n: number, one: string, more: string) => `${count(n)} ${n === 1 ? one : more}`;
const plain = (text: string) => text.replace(/\s+—\s+/g, ': ');
/** The first half of a sentence that goes on after a dash. */
const first = (text: string) => (text.includes(' — ') ? `${text.split(' — ')[0]}.` : text);
const upper = (text: string) => text[0].toUpperCase() + text.slice(1);

const SHORT: Readonly<Record<DecisionOption, string>> = { keep: 'Keep', rebuild: 'Rebuild', standard: 'SAP standard', retire: 'Retire' };
export const shortWay = (o: DecisionOption) => SHORT[o];

/** One sentence under the name of the way. */
export const WAY_LEAD: Readonly<Record<DecisionOption, string>> = Object.freeze({
  keep: 'Nothing is built. The program goes on as it is, with its weak spots.',
  rebuild: 'A new extension does the same work on interfaces SAP supports.',
  standard: 'Functions SAP already ships take over. Your own program goes.',
  retire: 'The program is switched off and nothing replaces it.',
});

const ROUTE_TEXT: Readonly<Partial<Record<TargetArchitectureCode, string>>> = {
  rap: 'On your SAP system, with ABAP Cloud, SAP’s way for upgrade-safe extensions.',
  cap: 'Beside your SAP system, on SAP BTP, connected by supported interfaces.',
  keyuser: 'With SAP’s key-user tools, set up in the system without code.',
  integration: 'On SAP Integration Suite, outside your SAP system.',
  event: 'On SAP Event Mesh, outside your SAP system.',
};

const SIGN: Readonly<Record<'A' | 'B' | 'C', string>> = {
  A: 'It changes or extends a standard SAP process.',
  B: 'It only reads standard SAP data.',
  C: 'It calls standard SAP functions or fills in an SAP screen.',
};

/* ------------------------------------------------------------- the evidence */

const PARTS = new Set(['standard-table-read', 'standard-table-write', 'unreleased-api', 'unreleased-class', 'classic-api', 'bdc', 'batch-input']);
const WRITES = new Set(['standard-table-write', 'custom-table-write', 'bdc', 'batch-input', 'update-task']);
const linesOf = (rows: ReadonlyArray<Pick<ItFindingRow, 'lineStart' | 'lineEnd'>>, limit = 8): DecideLines => {
  const seen = new Map<number, readonly [number, number]>();
  for (const r of rows) if (!seen.has(r.lineStart)) seen.set(r.lineStart, [r.lineStart, r.lineEnd ?? r.lineStart]);
  return [...seen.values()].sort((a, b) => a[0] - b[0]).slice(0, limit);
};
const single = (lines: readonly number[]): DecideLines => lines.slice(0, 8).map((l) => [l, l] as const);

export interface DecideReading {
  rules: number;
  serious: number;
  sapWrites: ItFindingRow[];
  unlocked: boolean;
  screens: ItFindingRow[];
  writes: ItFindingRow[];
  modified: ItFindingRow[];
  /** Distinct successors SAP names for the data the program uses. */
  successors: { count: number; lines: DecideLines };
  /** SAP parts without a named successor, one row per object. */
  open: { count: number; lines: DecideLines };
}

/** The findings of the run as this page counts them. Nothing in code no run reaches is counted. */
export function readingOf(source: ItFindingsSource | null): DecideReading {
  const rows = (source?.rows ?? []).filter((r) => !r.notReached);
  const of = (...kinds: string[]) => rows.filter((r) => kinds.includes(r.kind));
  const parts = rows.filter((r) => PARTS.has(r.kind) && r.objectName && r.level !== 'A');
  const open = new Map<string, ItFindingRow>();
  for (const r of parts) if (!r.successor && !open.has(r.objectName!)) open.set(r.objectName!, r);
  const named = new Map<string, ItFindingRow>();
  for (const r of parts) if (r.successor && !named.has(r.successor)) named.set(r.successor, r);
  const sapWrites = of('standard-table-write');
  return {
    rules: source?.rulesDerived ?? 0,
    // One per pattern and object, as Analyze counts them.
    serious: new Set(rows.filter((r) => r.severity === 'Critical' || r.severity === 'High').map((r) => `${r.kind}::${r.objectName || r.title}`)).size,
    sapWrites,
    // The finding names the table in its title, not as its object.
    unlocked: rows.some((r) => r.kind === 'runtime-risk' && /without a lock/i.test(r.title) && sapWrites.some((w) => w.objectName !== null && r.title.includes(w.objectName))),
    screens: of('bdc', 'batch-input'),
    writes: rows.filter((r) => WRITES.has(r.kind)),
    modified: of('modification'),
    successors: { count: named.size, lines: linesOf([...named.values()]) },
    open: { count: open.size, lines: linesOf([...open.values()]) },
  };
}

/** Whether the imported usage figures already answer "does anyone still use it"; `null` when they do not. */
export function measuredUse(cards: readonly OptionCard[]): Exclude<Answer, '?'> | null {
  const retire = cards.find((c) => c.option === 'retire');
  if (!retire || retire.provenance !== 'imported') return null;
  if (retire.criteria) return retire.criteria.some((c) => c.key === 'usage-zero') ? 'n' : retire.criteria.some((c) => c.key === 'usage-runs') ? 'y' : null;
  return retire.signal === 'for' ? 'n' : retire.signal === 'against' ? 'y' : null;
}

/** The way the page points to: a clear answer first, else the evidence. Never stored, never the server's reading. */
export function pointsTo(f: DecideFacts, a: Answers): DecisionOption | null {
  if (a.used === 'n' && a.called !== 'y') return 'retire';
  if (a.standard === 'y') return 'standard';
  return f.indicated;
}

/** Whether the cards carry reasons and no verdict: a run of engine 6b or later. */
export const weighsOnly = (f: Pick<DecideFacts, 'cards'>): boolean => f.cards.some((c) => c.criteria !== undefined);

/** The way the page opens on when none is chosen or indicated: the first of the list from engine 6b on, so none is put forward. */
export const openingWay = (cards: DecideFacts['cards']): DecisionOption => (weighsOnly({ cards }) ? DECISION_OPTIONS[0] : 'rebuild');

/* -------------------------------------------------------------- the reasons */

const lowest = (f: DecideFacts, o: DecisionOption, against: readonly DecisionOption[]) => {
  const mine = f.cost.range[o];
  return mine !== null && against.every((x) => x === o || (f.cost.range[x] !== null && mine[1] < f.cost.range[x]![0]));
};
const over = (f: DecideFacts) => (f.cost.period ? ` over ${f.cost.period}` : '');

export function reasonsOf(way: DecisionOption, f: DecideFacts, a: Answers, r: DecideReading = readingOf(f.findings)): WayReasons {
  const card = f.cards.find((c) => c.option === way);
  const out: WayReasons = { for: [], against: [], open: [] };
  const rules = r.rules > 0 ? r.rules : null;
  const measured = measuredUse(f.cards);
  const range = f.cost.range[way];
  // Engine 6b: the criteria of the card that this page does not say in its own words already.
  const criterion = (...keys: CriterionKey[]): Reason[] =>
    (card?.criteria ?? []).filter((c) => keys.includes(c.key)).map((c: OptionCriterion) => ({ title: c.title, ...(c.text ? { text: c.text } : {}), ...(c.lines.length > 0 ? { lines: c.lines } : {}) }));

  if (way === 'keep') {
    out.for.push({ title: 'No project', text: 'Nothing to design, build or test now.' });
    if (card?.signal === 'for') out.for.push({ title: 'Nothing in the code stands in the way of a clean SAP core', text: plain(card.reason) });
    out.for.push(...criterion('no-hard'));
    if (rules) out.for.push({ title: rules === 1 ? 'Its one rule stays as it is' : `All ${rules} rules stay as they are`, text: 'The work goes on tomorrow the way it does today.' });
    if (r.modified.length > 0) out.against.push({ title: 'It changes SAP’s own code', text: 'Every upgrade can overwrite the change.', lines: linesOf(r.modified) });
    if (r.sapWrites.length > 0)
      out.against.push({
        title: 'It changes SAP’s own data past SAP’s checks',
        text: r.unlocked ? 'The data is changed directly, and it is not locked while that happens.' : 'The data is changed directly, not through a function SAP supports.',
        lines: linesOf(r.sapWrites),
      });
    if (r.screens.length > 0) out.against.push({ title: 'It can break with an SAP upgrade', text: 'It fills in an SAP screen by itself. A changed screen stops it.', lines: linesOf(r.screens) });
    const native = card?.criteria ? (f.findings?.rows ?? []).filter((x) => !x.notReached && x.kind === 'native-sql') : [];
    if (native.length > 0) out.against.push({ title: 'It uses native SQL', text: 'It reads or writes the database past ABAP. A change in the database can stop it.', lines: linesOf(native) });
    // A user exit, a recorded session: named by the criterion where no line above says it.
    if (out.against.length === 0) out.against.push(...criterion('hard'));
    out.against.push(...criterion('blocking'));
    if (card?.signal === 'against' && out.against.length === 0) out.against.push({ title: 'It stands in the way of a clean SAP core', text: first(card.reason) });
    if (range && DECISION_OPTIONS.every((x) => x === 'keep' || (f.cost.range[x] !== null && f.cost.range[x]![1] < range[0])))
      out.against.push({ title: `It costs the most${over(f)}`, text: `${upper(f.cost.cost.keep!)}, for upgrades and yearly care.` });
    if (card?.signal === 'not-determined') out.open.push({ title: 'Whether it stands in the way of a clean SAP core', text: plain(card.reason) });
    out.open.push(...criterion('open-write', 'fit-unread', 'code-unread'));
    out.open.push({ title: 'How far it holds back your next SAP upgrade', text: 'The code does not say. Your IT can judge it.' });
  }

  if (way === 'rebuild') {
    out.for.push(...criterion('built-form'));
    if (f.route) out.for.push({ title: 'There is a route', text: ROUTE_TEXT[f.route] ?? 'The analysis names one.' });
    if (r.successors.count > 0)
      out.for.push({ title: r.successors.count === 1 ? 'SAP names a supported interface for data it uses' : `SAP names supported interfaces for ${count(r.successors.count)} kinds of data it uses`, lines: r.successors.lines });
    if (rules) out.for.push({ title: 'You keep your own rules', text: rules === 1 ? 'Its one rule moves over, or is dropped on purpose.' : `All ${rules} move over one by one, or are dropped on purpose.` });
    if (card?.signal === 'against') out.against.push({ title: 'Something has to be cleared first', text: plain(card.reason) });
    for (const c of criterion('contract')) out.against.push({ title: 'Something has to be cleared first', text: `${plain(c.title)}.` });
    out.against.push(...criterion('adapt'));
    if (r.open.count > 0)
      out.against.push({ title: `For ${many(r.open.count, `${r.successors.count > 0 ? 'other ' : ''}SAP part`, `${r.successors.count > 0 ? 'other ' : ''}SAP parts`)} we found no named replacement`, text: r.open.count === 1 ? 'The new design has to solve it.' : 'The new design has to solve them.', lines: r.open.lines });
    out.against.push({
      title: 'It has to be built and tested',
      text: f.cost.rebuildDays ? `About ${f.cost.rebuildDays}${f.cost.basis === 'stored' && !f.cost.typical ? ', by the figures in Economics.' : ' for a program of this size. A typical figure, not a quote.'}` : 'How long it takes is not priced yet.',
    });
    if (a.standard === 'y') out.against.push({ title: 'You would build what SAP already has', text: 'You answered that SAP standard does this work.' });
    if (a.used === 'n') out.against.push({ title: 'Nobody would use it', text: measured === 'n' ? 'The imported usage figures show no use.' : 'You answered that the program is no longer used.' });
    if (!f.route) out.open.push({ title: 'Which way to rebuild it', text: card?.signal === 'not-determined' ? plain(card.reason) : 'The analysis names none. Choose one below.' });
    if (a.standard === '?') out.open.push({ title: 'Whether SAP standard already does it', text: `${familiar(f) ?? 'The code cannot say.'} Check before you build.` });
    if (f.missing.count > 0) out.open.push({ title: 'What the missing parts do', text: filesMissing(f.missing.count), lines: single(f.missing.lines) });
  }

  if (way === 'standard') {
    if (a.standard === 'y') out.for.push({ title: 'SAP standard does the work', text: 'Your answer. It was not checked by this product.' });
    if (lowest(f, 'standard', ['keep', 'rebuild'])) out.for.push({ title: 'The lowest cost that keeps the work done', text: `${upper(f.cost.cost.standard!)}${over(f)}. Licences are not in it.` });
    out.for.push({ title: 'SAP looks after it', text: 'Upgrades still need a short test, but no repair of your own code.' });
    if (f.touch?.gate.outcome === 'offered') {
      // From engine 6b an own rule inside an SAP function is a reason against, not a closeness to the standard.
      const signs = f.touch.gate.signals.filter((s) => s.cls !== 'D' && !(card?.criteria && s.cls === 'A'));
      if (signs.length > 0)
        out.for.push({
          title: 'It works close to SAP standard already',
          text: signs.map((s) => SIGN[s.cls as 'A' | 'B' | 'C']).join(' '),
          lines: linesOf(signs.flatMap((s) => s.anchors)),
        });
    }
    out.against.push(...criterion('hook', 'own-data'));
    if (a.standard === 'n') out.against.push({ title: 'SAP standard does not do the work', text: 'Your answer. This way needs it.' });
    if (a.used === 'n') out.against.push({ title: 'Nobody needs the work any more', text: 'Then switching it off is enough.' });
    out.against.push({ title: 'People have to change how they work', text: 'The standard has its own steps and messages.' });
    if (a.standard === '?') out.open.push({ title: 'Whether it does the work well enough', text: `${familiar(f) ?? 'The code cannot say.'} Nothing was checked in your system.` });
    if (rules) out.open.push({ title: rules === 1 ? 'Whether its one rule has a counterpart' : `Which of its ${rules} rules have a counterpart`, text: 'Your process owners and your SAP consultant can compare them.' });
    out.open.push({ title: 'Whether your licence includes these functions', text: 'The code does not say. Your SAP contact can.' });
  }

  if (way === 'retire') {
    if (a.used === 'n') out.for.push({ title: 'Nobody uses it any more', text: measured === 'n' && card ? plain(card.reason) : 'Your answer. Confirm it with the usage figures from SAP.' });
    if (lowest(f, 'retire', DECISION_OPTIONS)) out.for.push({ title: 'The lowest cost of all', text: `${upper(f.cost.cost.retire!)}, once.` });
    if (r.serious > 0) out.for.push({ title: 'All weak spots go with it', text: 'Nothing is left to repair or test.' });
    if (a.used === 'y') out.against.push({ title: 'It is still in use', text: measured === 'y' && card ? plain(card.reason) : 'Your answer. Someone needs what it does.' });
    if (a.called === 'y') out.against.push({ title: 'Other programs call it', text: 'Your answer. They would stop, or need a change first.' });
    if (r.writes.length > 0) out.against.push({ title: 'What it records would stop', text: `It writes data in ${many(linesOf(r.writes, 999).length, 'place', 'places')}. Someone has to take that over, or do without it.`, lines: linesOf(r.writes) });
    if (rules) out.against.push({ title: rules === 1 ? 'Its one rule would go' : `Its ${rules} rules would go`, text: 'Unless someone takes them over on purpose.' });
    if (a.used === '?') out.open.push({ title: 'Whether anyone still uses it', text: card && card.provenance === 'imported' ? plain(card.reason) : 'The code does not say. Usage figures from SAP do.' });
    if (a.called === '?') out.open.push({ title: 'Whether other programs call it', text: 'Only this one program was read.' });
  }
  return out;
}

const filesMissing = (n: number) => (n === 1 ? 'One file was not uploaded.' : `${Count(n)} files were not uploaded.`);

export interface KnownFunction {
  name: string;
  does: string;
  where: string | null;
  check: string | null;
  lines: DecideLines;
  /** Where the function is known from, each source once. */
  sources: { label: string; url: string | null }[];
}

/** The functions of SAP standard our library finds in what the program does (`lib/abap/standard-answer.ts`). */
export function knownFunctions(f: Pick<DecideFacts, 'findings'>): KnownFunction[] {
  return (f.findings?.standard?.matches ?? []).map((m) => ({
    name: m.name,
    does: m.does,
    where: m.where || null,
    check: m.check[0] ?? null,
    lines: single([...new Set(m.signs.flatMap((s) => s.lines.slice(0, 1)))].sort((x, y) => x - y)).slice(0, 4),
    sources: m.sources.filter((s, i) => m.sources.findIndex((x) => x.label === s.label && x.url === s.url) === i).map(({ label, url }) => ({ label, url })),
  }));
}

/** What is known about SAP standard doing the work, or `null`: a hint, never "covered". */
function familiar(f: DecideFacts): string | null {
  const known = knownFunctions(f).length;
  if (known > 0) return `${Count(known)} ${known === 1 ? 'function' : 'functions'} of SAP standard ${known === 1 ? 'looks' : 'look'} like it.`;
  if (f.touch?.gate.outcome === 'offered' && f.touch.gate.signals.some((s) => s.cls !== 'D')) return 'Signs in the code point there.';
  return null;
}

/* ---------------------------------------------------------- what comes next */

export const NEXT_TITLE: Readonly<Record<DecisionOption, string>> = Object.freeze({
  keep: 'If you keep it, this comes next',
  rebuild: 'If you rebuild it, this comes next',
  standard: 'If you move to SAP standard, this comes next',
  retire: 'If you retire it, this comes next',
});

export interface Station {
  title: string;
  text: string;
  /** The tool it happens in; absent: in the company. */
  here?: string;
}

export function stationsOf(way: DecisionOption, r: DecideReading): { items: Station[]; note: string } {
  switch (way) {
    case 'rebuild':
      return {
        items: [
          { here: 'Design', title: 'Draw the new solution', text: 'Every old rule gets its place, or is dropped on purpose.' },
          { here: 'Transformation', title: 'Get a draft of the code', text: 'Written by a language model. Your developers check it.' },
          { here: 'Testing', title: 'Compare old and new', text: 'The test cases are prepared. Your team runs them.' },
          { title: 'Switch over', text: 'Your IT brings it live and switches the old program off.' },
        ],
        note: 'Documentation and Delivery come along: a description of the process and one package for your developers.',
      };
    case 'keep':
      return {
        items: [
          { here: 'Design', title: 'See what stays', text: 'The parts that stand in the way of a clean SAP core, by name.' },
          { title: 'Agree who looks after it', text: 'The rules live only in this code.' },
          { title: 'Test it at SAP upgrades', text: r.screens.length > 0 ? 'By hand, above all the SAP screen it fills in.' : 'By hand, with the people who use it.' },
          { here: 'Decide', title: 'Look again after a change', text: 'A new analysis marks this choice as out of date.' },
        ],
        note: 'Not needed for this way: Transformation, Testing and Delivery. Nothing is built.',
      };
    case 'standard':
      return {
        items: [
          { title: 'Check it in your own system', text: 'The people who do the work and your SAP consultant.' },
          { here: 'Design', title: 'See what has to be covered', text: 'Step by step, ready for that workshop.' },
          { title: 'Set it up and try it', text: 'Your SAP team, with real cases.' },
          { title: 'Switch the old program off', text: 'Once the standard does the work.' },
        ],
        note: 'Not needed for this way: Transformation, Testing and Delivery. Nothing is built here.',
      };
    case 'retire':
      return {
        items: [
          { title: 'Prove that nobody uses it', text: 'Your IT reads the usage figures over a full year.' },
          { here: 'Design', title: 'See what would be lost', text: 'Who may still need it, and which data stays behind.' },
          { title: 'Agree on work and data', text: 'Who takes over what it does, and who keeps its data?' },
          { title: 'Switch it off', text: 'Your IT does it. This product never touches your system.' },
        ],
        note: 'Not needed for this way: Transformation, Testing and Delivery. Nothing is built.',
      };
  }
}

/* ------------------------------------------------------------- side by side */

export interface CompareRow {
  title: string;
  cells: Readonly<Record<DecisionOption, string>>;
  strong?: boolean;
}

export function compareRows(f: DecideFacts, r: DecideReading): CompareRow[] {
  const cost = (o: DecisionOption) => f.cost.cost[o] ?? 'Not priced yet';
  return [
    { title: 'What you do', cells: { keep: 'Nothing now', rebuild: 'Design, build and test a new extension', standard: 'Check it, then set it up in SAP', retire: 'Prove it is not used, then switch it off' } },
    ...(r.rules > 0
      ? [{ title: r.rules === 1 ? 'Its one rule' : `Its ${r.rules} rules`, cells: { keep: 'Stay in the code', rebuild: 'Move over, one by one', standard: 'Follow the standard, or are dropped', retire: 'Go, unless someone takes them over' } }]
      : []),
    ...(r.serious > 0
      ? [{ title: r.serious === 1 ? 'Its one serious weak spot' : `Its ${r.serious} serious weak spots`, cells: { keep: 'Stay', rebuild: 'Have to be solved in the new design', standard: 'Go with the program', retire: 'Go with the program' } }]
      : []),
    { title: 'At every SAP upgrade', cells: { keep: 'Test by hand, repair if it breaks', rebuild: 'Test the extension', standard: 'A short test', retire: 'Nothing' } },
    { title: `Cost${over(f)}`, cells: { keep: cost('keep'), rebuild: cost('rebuild'), standard: cost('standard'), retire: cost('retire') }, strong: true },
    { title: 'Works only if', cells: { keep: 'you accept the weak spots', rebuild: f.route === 'cap' ? 'you have developers for SAP BTP' : f.route === 'keyuser' ? 'key-user tools are enough' : f.route === 'integration' || f.route === 'event' ? 'you have developers for SAP integration' : f.route === null ? 'you have developers for the new version' : 'you have developers for ABAP Cloud', standard: 'the standard does the work', retire: 'nobody needs it any more' } },
  ];
}
export const compareSub = (rows: number) => `The same ${count(rows)} questions, put to each way.`;

/* ---------------------------------------------------- the words at the top */

export interface DecideSays {
  points: DecisionOption | null;
  /** An answer was given on the page. */
  said: boolean;
  lead: string;
  facts: ReadonlyArray<{ key: 'points' | 'standard' | 'used' | 'stand'; title: string; text: string }>;
  answersLine: string;
  /** The word of a way in the list: chosen, pointed at, or its counts. */
  note: (o: DecisionOption) => string;
}

const label = (o: DecisionOption) => DECISION_OPTION_LABELS[o];

/** `given`: the answers a person gave; `a`: with what the usage figures already say. */
export function saysDecide(f: DecideFacts, given: Answers, r: DecideReading = readingOf(f.findings)): DecideSays & { answers: Answers } {
  const measured = measuredUse(f.cards);
  const a: Answers = given.used === '?' && measured ? { ...given, used: measured } : given;
  const said = Object.values(given).some((v) => v !== '?');
  // From engine 6b only what a person answered points to a way; a measured figure stays a reason.
  const points = pointsTo(f, weighsOnly(f) ? given : a);
  const missing = Object.values(a).filter((v) => v === '?').length;
  const by = (yours: string, evidence: string) => (said ? yours : evidence);
  const hint = familiar(f);
  const cheaper = f.cost.range.standard && f.cost.range.rebuild && f.cost.range.standard[1] < f.cost.range.rebuild[0];

  const lead = f.chosen
    ? `You chose: ${label(f.chosen)}. ${points === f.chosen ? 'The reasons point the same way.' : points ? `The reasons point to ${label(points)}. The choice is still yours.` : 'The reasons point to no single way.'}`
    : said
      ? points
        ? `With your answers, the reasons point to: ${label(points)}. This is a hint. You decide.`
        : 'Even with your answers, the reasons point to no single way. You decide.'
      : points === 'rebuild'
        ? `The code speaks for rebuilding it. But nobody has checked yet whether SAP standard already does the work${cheaper ? ', for less money' : ''}. You decide.`
        : points === 'keep'
          ? 'Nothing in the code stands in the way of a clean SAP core, so it can stay. You decide.'
          : points
            ? `The evidence points to: ${label(points)}. This is a hint. You decide.`
            : 'The code points to no single way. Look at the reasons for and against each one. You decide.';

  return {
    answers: a,
    points,
    said,
    lead,
    facts: [
      { key: 'points', title: points ? `${by('The reasons point', 'The evidence points')} to: ${label(points)}` : `${by('The reasons point', 'The evidence points')} to no single way`, text: 'A hint, not a decision.' },
      a.standard === '?'
        ? {
            key: 'standard',
            title: hint ? 'SAP standard may do the work' : 'Whether SAP standard does it is not known',
            text: hint ? `${hint} Not checked in your system.` : 'The code cannot say.',
          }
        : { key: 'standard', title: a.standard === 'y' ? 'SAP standard does the work' : 'SAP standard does not do the work', text: 'Your answer.' },
      a.used === '?'
        ? { key: 'used', title: 'How often it runs is not known', text: 'The code does not say. Your IT can.' }
        : { key: 'used', title: a.used === 'y' ? 'It is still in use' : 'Nobody uses it any more', text: given.used === '?' ? 'From the usage figures you imported.' : 'Your answer.' },
      f.chosen
        ? { key: 'stand', title: `Chosen: ${label(f.chosen)}`, text: 'You can take it back at any time.' }
        : { key: 'stand', title: 'Nobody has decided yet', text: missing > 0 ? `${Count(missing)} ${missing === 1 ? 'answer is' : 'answers are'} still missing.` : 'All three answers are there.' },
    ],
    answersLine: said
      ? points
        ? `With your answers, the reasons point to: ${label(points)}.`
        : 'With your answers, the reasons still point to no single way.'
      : points
        ? `No answer yet. ${measured ? 'The code and the usage figures point' : 'The code alone points'} to: ${label(points)}.`
        : `No answer yet. ${measured ? 'The code and the usage figures point' : 'The code alone points'} to no single way.`,
    note: (o) => {
      if (f.chosen === o) return 'Your choice';
      if (points === o) return said ? 'With your answers, points here' : 'The evidence points here';
      const w = reasonsOf(o, f, a, r);
      return `${w.for.length} for, ${w.against.length} against, ${w.open.length} open`;
    },
  };
}

/* -------------------------------------------------------- how it is read */

/** What the evidence can say for each way, and what it says here. */
export function howItPoints(f: DecideFacts, r: DecideReading): Array<{ term: string; text: string; lines?: DecideLines }> {
  const card = (o: DecisionOption) => f.cards.find((c) => c.option === o);
  if (weighsOnly(f)) {
    const said = (o: DecisionOption) => (card(o)?.reason ? ` Here: ${card(o)!.reason[0].toLowerCase()}${card(o)!.reason.slice(1)}` : '');
    return [
      { term: label('keep'), text: `Counts whether the program writes to SAP tables, fills in SAP screens, uses native SQL or changes SAP code.${said('keep')}`, lines: linesOf(r.sapWrites.length > 0 ? r.sapWrites : r.screens, 4) },
      { term: label('rebuild'), text: `Counts whether what stands in the way is how the program is built. A released successor of SAP says that a rebuild is possible, not that it is better.${said('rebuild')}` },
      { term: label('standard'), text: `Counts whether it adds to an SAP function already and whether it keeps its own data. Whether the standard does the work is your answer.${said('standard')}` },
      { term: label('retire'), text: `Only usage figures from SAP count, never the code.${said('retire')}` },
    ];
  }
  const here = (o: DecisionOption) => {
    const c = card(o);
    return c ? ` Here: ${first(c.reason)}` : '';
  };
  return [
    { term: label('keep'), text: `Speaks for it when nothing in the code stands in the way of a clean SAP core.${here('keep')}`, lines: linesOf(r.sapWrites.length > 0 ? r.sapWrites : r.screens, 4) },
    { term: label('rebuild'), text: `Speaks for it when there is a route and SAP names supported interfaces for what the program uses.${here('rebuild')}` },
    { term: label('standard'), text: 'The code can only show where the program touches SAP standard. Whether the standard does the work well enough is your answer.' },
    { term: label('retire'), text: `Needs proof that nobody uses the program. The code cannot show that. Usage figures from SAP can.${card('retire')?.provenance === 'imported' ? here('retire') : ''}` },
  ];
}

/** What the engine could not read, in the reader's words. */
export function notRead(f: DecideFacts): Array<{ term: string; text: string; lines?: DecideLines }> {
  const other = (f.findings?.coverage?.gaps ?? []).filter((g) => !/^include /i.test(g.label) && !/^dynamic /i.test(g.label));
  return [
    ...(f.missing.count > 0
      ? [{ term: f.missing.count === 1 ? 'One missing part' : `${Count(f.missing.count)} missing parts`, text: `The program loads ${many(f.missing.count, 'more file that was', 'more files that were')} not uploaded. What ${f.missing.count === 1 ? 'it does' : 'they do'} is not known.`, lines: single(f.missing.lines) }]
      : []),
    ...(f.dynamic.count > 0
      ? [{ term: f.dynamic.count === 1 ? 'One open call' : `${Count(f.dynamic.count)} open calls`, text: `What is called there is decided while the program runs. The code does not name it.`, lines: single(f.dynamic.lines) }]
      : []),
    ...other.map((g) => ({ term: g.label, text: `Seen ${g.count === 1 ? 'once' : `${g.count} times`}, not judged.`, lines: single([g.firstLine]) })),
    { term: 'Your company', text: 'Licences, other programs that call this one, and how the work is really done are not in the code.' },
  ];
}
