/**
 * The words of the Design screens of 3.9.3 (DESIGN.md §2.13), put together from the reading of the source
 * (`lib/design-reading.ts`) and the answers on record. Pure and light: no engine, no I/O, no React.
 *
 * Two rules hold for every sentence here. It says what the program does or what an answer changes, never what the
 * product cannot know (whether SAP standard covers a step, who the approver is). And an open point is named as open;
 * the design then carries on as the code works today.
 */
import { showAmounts, showAmountsIn } from './format';
import type { RuleExplanation, RuleSetExplanation, ExplainedSentence, RuleProposalKind } from './abap/business-rule-set-explain';
import type { StateChoiceInput, StateEntry } from './process-states';
import { decisionKindOf } from './rule-decision-flow';
import { ACCEPTED_AS_CODED_NOTE, TECHNICAL_KEEP_NOTE, answerOfDecision, answerTextOf, questionAnswerOf, type QuestionAnswer } from './rule-questions';
import type { DecisionKind, DesignOpenDecision, DesignReading, DesignStep, DesignUnread, Lines } from './design-reading';

export type DesignWay = 'rebuild' | 'standard' | 'keep' | 'retire';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const listWords = (a: readonly string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

/* ------------------------------------------------------------- the rules */

/** At most so many questions stand on top with a number; the rest are rows. */
export const NUMBERED_QUESTIONS = 5;

export interface RuleItem {
  /** `Q-BR-009` for a question, the rule's id otherwise. */
  key: string;
  ruleIds: string[];
  kind: 'question' | 'technical' | 'undetermined';
  title: ExplainedSentence;
  ask: string | null;
  /** The engine's reason for its suggestion. */
  reason: ExplainedSentence | null;
  proposal: RuleProposalKind;
  answer: QuestionAnswer | null;
  /** The reader's own words with the answer. */
  text: string | null;
  customerText: string | null;
}

export interface RuleBoard {
  /** Counted in rules, not in questions. */
  total: number;
  kept: number;
  changed: number;
  dropped: number;
  answered: number;
  open: number;
  numbered: RuleItem[];
  numberedOpen: number;
  groups: Array<{ key: 'values' | 'cases' | 'reading'; title: string; items: RuleItem[]; rules: number; open: number }>;
  /** Rules in the groups, and how many of them have no decision. */
  rest: number;
  restOpen: number;
  /** One Keep for every rule of the groups nobody answered. */
  acceptRest: StateChoiceInput[];
}

export const NO_RULE_BOARD: RuleBoard = Object.freeze({ total: 0, kept: 0, changed: 0, dropped: 0, answered: 0, open: 0, numbered: [], numberedOpen: 0, groups: [], rest: 0, restOpen: 0, acceptRest: [] }) as unknown as RuleBoard;

const VALUES = new Set(['amounts', 'credit', 'dates', 'organisation', 'documents', 'currency']);
const CASES = new Set(['status', 'accounting', 'materials', 'partners']);
const GROUP_TITLES = { values: 'Limits and fixed values', cases: 'Cases that are refused or handled differently', reading: 'How a case is read, and technical rules' } as const;

export const PROPOSAL_WORDS: Readonly<Record<RuleProposalKind, string>> = Object.freeze({
  keep: 'keep',
  configure: 'keep, as a setting',
  standard: 'check SAP standard first',
  'change-value': 'say the value again',
  drop: 'drop',
});

export function ruleBoard(explanation: RuleSetExplanation | null, entries: Readonly<Record<string, StateEntry>>): RuleBoard {
  if (!explanation || explanation.rules.length === 0) return NO_RULE_BOARD;
  const byId = new Map(explanation.rules.map((r) => [r.id, r]));
  const open = (id: string) => {
    const a = answerOfDecision(decisionKindOf(entries[id]));
    return a === null || a === 'unsure';
  };
  const tally = { kept: 0, changed: 0, dropped: 0 };
  for (const r of explanation.rules) {
    const a = answerOfDecision(decisionKindOf(entries[r.id]));
    if (a === 'yes') tally.kept += 1;
    else if (a === 'change') tally.changed += 1;
    else if (a === 'drop') tally.dropped += 1;
  }
  const answered = tally.kept + tally.changed + tally.dropped;

  const itemOf = (key: string, ruleIds: string[], lead: RuleExplanation, q: RuleSetExplanation['questions'][number] | null): RuleItem => ({
    key,
    ruleIds,
    kind: q ? 'question' : lead.basket.kind === 'technical' ? 'technical' : 'undetermined',
    title: showAmountsIn(q ? q.statement : lead.protects),
    ask: q ? showAmounts(q.ask) : null,
    reason: showAmountsIn(lead.proposal.reason),
    // The strongest suggestion of the question's rules: one rule to change makes it a question that changes something.
    proposal: ruleIds.map((id) => byId.get(id)?.proposal.kind ?? 'keep').find((k) => k !== 'keep') ?? 'keep',
    answer: questionAnswerOf({ ruleIds }, entries),
    text: answerTextOf({ ruleIds }, entries),
    customerText: q?.customerText ?? lead.customerText ?? null,
  });
  const questions = explanation.questions.flatMap((q) => {
    const lead = byId.get(q.ruleIds[0]);
    return lead ? [itemOf(q.id, q.ruleIds, lead, q)] : [];
  });
  // The place of a question follows the engine's suggestion alone, so an answer never makes it jump.
  const numbered = questions.filter((q) => q.proposal !== 'keep').slice(0, NUMBERED_QUESTIONS);
  const asked = new Set(numbered.map((q) => q.key));
  const inQuestions = new Set(questions.flatMap((q) => q.ruleIds));
  const rest: RuleItem[] = [
    ...questions.filter((q) => !asked.has(q.key)),
    ...explanation.order.filter((id) => !inQuestions.has(id)).flatMap((id) => (byId.has(id) ? [itemOf(id, [id], byId.get(id)!, null)] : [])),
  ];
  const groupOf = (i: RuleItem): keyof typeof GROUP_TITLES => {
    const topic = byId.get(i.ruleIds[0])!.topic;
    return i.kind !== 'question' ? 'reading' : VALUES.has(topic) || i.proposal === 'configure' ? 'values' : CASES.has(topic) ? 'cases' : 'reading';
  };
  const groups = (['values', 'cases', 'reading'] as const)
    .map((key) => {
      const items = rest.filter((i) => groupOf(i) === key);
      const ids = items.flatMap((i) => i.ruleIds);
      return { key, title: GROUP_TITLES[key], items, rules: ids.length, open: ids.filter(open).length };
    })
    .filter((g) => g.items.length > 0);
  const restIds = rest.flatMap((i) => i.ruleIds);
  return {
    total: explanation.rules.length,
    ...tally,
    answered,
    open: explanation.rules.length - answered,
    numbered,
    numberedOpen: numbered.filter((q) => q.answer === null || q.answer === 'unsure').length,
    groups,
    rest: restIds.length,
    restOpen: restIds.filter(open).length,
    acceptRest: restIds
      .filter((id) => decisionKindOf(entries[id]) === null)
      .map((subject) => ({ subject, kind: 'rule', state: 'keep', note: byId.get(subject)?.basket.kind === 'technical' ? TECHNICAL_KEEP_NOTE : ACCEPTED_AS_CODED_NOTE, valueSource: null, appliesTo: [] })),
  };
}

export const allItems = (b: RuleBoard): RuleItem[] => [...b.numbered, ...b.groups.flatMap((g) => g.items)];

/** What an answer does, in one sentence. */
export function effectOf(item: RuleItem): { text: string; open: boolean } {
  if (item.answer === null) return { text: 'Open. Until you answer, it is built as it works today.', open: true };
  if (item.answer === 'unsure') return { text: `Open. Somebody else has to answer${item.text ? `: ${item.text}` : ''}. Until then it is built as it works today.`, open: true };
  if (item.answer === 'drop') return { text: 'The new solution leaves this rule out.', open: false };
  if (item.answer === 'change') return { text: `It changes. What should apply: ${item.text ?? 'not said'}`, open: false };
  return { text: item.proposal === 'configure' || item.proposal === 'change-value' ? 'It stays. As a setting, a new value needs no developer.' : 'It stays as it works today.', open: false };
}

/* ------------------------------------------------- old way and new way */

export interface CompareLine {
  key: string;
  icon: 'input' | 'read' | 'check' | 'change' | 'list' | 'work';
  title: string;
  before: string;
  lines: Lines[];
  after: string;
  mark: 'stays' | 'changes' | 'question';
  /** The numbered question that decides it. */
  question?: { n: number; key: string };
}

const overlaps = (a: readonly Lines[], b: readonly Lines[]) => a.some((x) => b.some((y) => x.lineStart <= y.lineEnd && y.lineStart <= x.lineEnd));

function rebuildOf(s: DesignStep, board: RuleBoard, cap: boolean): Pick<CompareLine, 'after' | 'mark' | 'question'> {
  const mine = allItems(board).filter((i) => overlaps(i.title.anchors, s.within));
  const said: string[] = [];
  const changed = mine.filter((i) => i.answer === 'change');
  const dropped = mine.filter((i) => i.answer === 'drop');
  if (changed.length === 1) said.push(`One rule changes. What should apply: ${changed[0].text ?? 'not said'}.`);
  if (changed.length > 1) said.push(`${changed.length} rules change as you answered.`);
  if (dropped.length > 0) said.push(`${plural(dropped.length, 'rule is', 'rules are')} left out as you answered.`);
  if (s.direct.length > 0) said.push(`SAP’s own data (${listWords([...new Set(s.direct)])}) is no longer changed directly. Which SAP interface does it is still open.`);
  const parts = s.open.filter((o) => !/^BAPI_TRANSACTION_/.test(o)).length;
  if (parts > 0) said.push(`${plural(parts, 'SAP part needs', 'SAP parts need')} a replacement, and an architect has to choose it.`);
  if (s.commits.length > 0) said.push('It is saved once, at the end.');
  const moves = said.length > 0;
  if (!moves) said.push(s.named > 0 ? 'Works as today. The data comes through interfaces SAP has released.' : 'Works as it does today.');
  if (cap && !moves && s.named === 0) said[0] = 'Works as it does today, in the new service.';
  const at = board.numbered.findIndex((q) => (q.answer === null || q.answer === 'unsure') && overlaps(q.title.anchors, s.within.slice(1)));
  if (at >= 0) return { after: said.join(' '), mark: 'question', question: { n: at + 1, key: board.numbered[at].key } };
  return { after: said.join(' '), mark: moves ? 'changes' : 'stays' };
}

export function compareLines(reading: DesignReading, way: DesignWay, board: RuleBoard, explanation: RuleSetExplanation | null): CompareLine[] {
  const cap = reading.route === 'cap';
  const standard = (explanation?.rules ?? []).filter((r) => r.proposal.kind === 'standard');
  const after = (s: DesignStep): Pick<CompareLine, 'after' | 'mark' | 'question'> => {
    if (way === 'rebuild') return rebuildOf(s, board, cap);
    if (way === 'keep') return { after: 'Stays as it is today.', mark: 'stays' };
    if (way === 'retire') return { after: s.writes.length > 0 || s.direct.length > 0 ? 'Ends. Somebody has to say who does this from then on.' : 'Ends with the program.', mark: 'changes' };
    const hint = standard.find((r) => overlaps(r.protects.anchors, s.within));
    return { after: hint ? hint.proposal.reason.text : 'Not checked. Compare this step with your SAP standard.', mark: 'changes' };
  };
  const rows: CompareLine[] = [];
  if (reading.inputs.length > 0) {
    rows.push({
      key: 'start',
      icon: 'input',
      title: 'Start',
      before: 'Somebody fills in a classic SAP screen and starts the program.',
      lines: reading.inputs,
      ...(way === 'rebuild'
        ? { after: 'The same input, on a page in the browser.', mark: 'changes' as const }
        : way === 'standard'
          ? { after: 'The input is made in SAP’s own app for this task, if there is one.', mark: 'changes' as const }
          : way === 'keep'
            ? { after: 'Stays as it is today.', mark: 'stays' as const }
            : { after: 'Nobody starts it any more.', mark: 'changes' as const }),
    });
  }
  for (const s of reading.steps) {
    rows.push({
      key: s.id,
      icon: s.writes.length > 0 || s.direct.length > 0 ? 'change' : /^(?:Write|Show|Display|Print)\b/i.test(s.name) ? 'list' : /^(?:Check|Decide|Validate)\b/i.test(s.name) ? 'check' : s.reads.length > 0 ? 'read' : 'work',
      title: s.name,
      before: s.today,
      lines: s.lines,
      ...after(s),
    });
  }
  return rows.map((r) => showAmountsIn(r));
}

export const WAY_WORDS: Readonly<Record<DesignWay, { title: string; head: string; sub: string; means: readonly string[] }>> = Object.freeze({
  rebuild: { title: 'Rebuild', head: 'New', sub: 'The right column follows your answers above. Pick another way to see what it would mean.', means: [] },
  standard: {
    title: 'Use SAP standard',
    head: 'With SAP standard',
    sub: 'What is known about SAP standard for each step. Nothing of this has been checked in your system.',
    means: ['Nothing is built. The work is to compare each step with SAP and set it up there.', 'What the standard does not do is given up, or stays as a small extension.'],
  },
  keep: {
    title: 'Keep',
    head: 'If you keep it',
    sub: 'Nothing changes, so the weak spots stay as well.',
    means: ['Nothing is built. The program stays as it is.', 'It also answers none of the questions above. An answer “No” is a reason to decide again.'],
  },
  retire: {
    title: 'Retire',
    head: 'If you retire it',
    sub: 'What ends when the program is switched off.',
    means: ['Nothing is built. The program is switched off by your IT.', 'The code cannot show who else calls it. Your IT has to look that up first.'],
  },
});

/* ------------------------------------------------- decisions for an architect */

export interface ArchitectDecision {
  key: string;
  title: string;
  object: string;
  level: string;
  why: string;
  lines: Lines[];
  options: Array<{ key: string; label: string; text: string }>;
  open: string;
}

const RELEASED = { key: 'released', label: 'Released API', text: 'Level A. The synced catalog names none, so it has to be looked up in your release.' };
const WRAPPER = (level: string) => ({ key: 'wrapper', label: 'Wrapper', text: `A classic ABAP class around it, released for ABAP Cloud. Level ${level} stays behind it.` });

const DECISION_WORDS: Readonly<Record<DecisionKind, (d: DesignOpenDecision) => Pick<ArchitectDecision, 'title' | 'why' | 'options' | 'open'>>> = Object.freeze({
  write: (d) => ({
    title: `What changes ${d.object} instead?`,
    why: 'The program writes into this SAP table directly. No edition of ABAP Cloud allows that, and a wrapper does not heal it.',
    options: [
      d.successor
        ? { key: 'released', label: 'Released API', text: /^I_/i.test(d.successor) ? `${d.successor} only reads. Look up a released interface that makes this change.` : `${d.successor}. Check first whether it can make this change.` }
        : RELEASED,
      { key: 'own', label: 'Own field', text: 'Keep the state in a table of your own. The SAP table stays untouched, so other programs no longer see it there.' },
    ],
    open: 'Open. Until it is decided, the generated method stays empty and the change does not happen.',
  }),
  screen: (d) => ({
    title: `What replaces filling in ${d.object}?`,
    why: 'Batch input fills in a classic SAP screen. That does not run in ABAP Cloud.',
    options: [
      { key: 'released', label: 'Released call', text: 'Call the released interface of the same business object, and repeat it if it fails.' },
      { key: 'stop', label: 'Stop', text: 'Show the error and do nothing. A person decides.' },
    ],
    open: 'Open. The generated method stays empty.',
  }),
  file: (d) => ({
    title: `Where does the file of ${d.object} come from?`,
    why: 'It reads or writes a file on the user’s PC. A program on the server cannot do that in ABAP Cloud.',
    options: [
      { key: 'field', label: 'File field', text: 'Upload it on the page, into a large object field of the business object.' },
      { key: 'none', label: 'Leave it out', text: 'Attach files where SAP keeps them, not in this app.' },
    ],
    open: 'Open. The draft expects the file as a parameter.',
  }),
  class: (d) => ({
    title: `What takes over ${d.object}?`,
    why: 'An internal SAP class. SAP gives no promise that it stays as it is.',
    options: [RELEASED, WRAPPER(d.level), { key: 'own', label: 'Own logic', text: 'Write the check yourself, against settings of your own.' }],
    open: 'Open. The generated method stays empty.',
  }),
  read: (d) => ({
    title: `Where is ${d.object} read from?`,
    why: 'The program reads this SAP table directly, and the catalog names no released view for it.',
    options: [{ key: 'released', label: 'Released view', text: 'Level A. The synced catalog names none, so it has to be looked up in your release.' }, WRAPPER(d.level), { key: 'none', label: 'Do without', text: 'Check whether the new solution still needs this data.' }],
    open: 'Open. The generated method stays empty.',
  }),
  call: (d) => ({
    title: `What replaces the call of ${d.object}?`,
    why: 'The program calls it directly, and the catalog names no released successor.',
    options: [RELEASED, WRAPPER(d.level), { key: 'standard', label: 'SAP standard', text: 'No call of your own. Only after the check against SAP standard.' }],
    open: 'Open. The generated method stays empty.',
  }),
});

export function architectDecisions(reading: DesignReading): ArchitectDecision[] {
  return reading.decisions.map((d) => ({
    key: `${d.kind}-${d.object}`,
    object: d.object,
    level: d.level,
    lines: d.lines.map((l) => ({ lineStart: l, lineEnd: l })),
    ...DECISION_WORDS[d.kind](d),
  }));
}

/* ------------------------------------------------- what could not be read */

export function unreadWords(u: DesignUnread): { title: string; text: string; next: string } {
  const include = /^INCLUDE\s+(\S+)/i.exec(u.what);
  if (include) return { title: `Include ${include[1].toUpperCase()}`, text: 'Not uploaded. What it does is not determined.', next: 'Upload it together with the program and analyze again.' };
  if (/^DEFINE\b/i.test(u.what)) return { title: u.what, text: 'A block of code with a short name (a macro). What it does where it is used was not read.', next: 'Read these lines yourself, or ask who wrote them.' };
  return { title: u.what.replace(/\s+(?:EXPORTING|IMPORTING|TABLES|CHANGING|EXCEPTIONS|USING|DESTINATION)\b.*$/i, ''), text: 'What is reached here is chosen while the program runs. The code does not name it.', next: 'Ask whoever runs the program which values are in use.' };
}

/* ------------------------------------------------- save, lock, authorize, errors */

export interface SolutionLine {
  title: string;
  text: string;
  lines: Lines[];
  code: string;
  after: string;
  open: string;
}

const lineOf = (n: number): Lines => ({ lineStart: n, lineEnd: n });

export function solutionLines(r: DesignReading): SolutionLine[] {
  const cap = r.route === 'cap';
  const managed = r.rap?.variant === 'managed-bo';
  const commits = r.save.commits;
  const out: SolutionLine[] = [];
  out.push({
    title: 'Save',
    text: commits.length > 1 ? `The program saves for good at ${commits.length} places. If a later one fails, the earlier changes stay.` : commits.length === 1 ? 'The program saves for good at one place.' : 'No statement of this program saves for good on its own.',
    lines: commits.slice(0, 4).map((c) => lineOf(c.line)),
    code: commits[0] ? `${commits[0].text}.` : 'No COMMIT WORK in the code.',
    after: cap ? 'One transaction per request (cds.tx). Calls to SAP run outside of it.' : managed ? 'managed with unmanaged save. The saver method save_modified writes once, at the end.' : 'A custom entity only reads. There is nothing to save.',
    open: r.save.calls.length > 0 ? `${listWords(r.save.calls)} changes data in SAP. When it runs relative to the save has to be settled.` : commits.length > 1 ? 'Which changes have to be saved together.' : 'Nothing read from the code.',
  });
  if (r.lock.first || managed)
    out.push({
      title: 'Lock',
      text: r.lock.taken ? 'The program sets a lock before it changes data.' : r.lock.first ? 'It changes data without a lock of its own. The last one wins.' : 'The program sets no lock.',
      lines: r.lock.first ? [lineOf(r.lock.first.line)] : [],
      code: r.lock.first ? `${r.lock.first.text}.` : 'No change of a table in the code.',
      after: cap ? 'An ETag on the entity. A second change of the same record is refused.' : managed ? `lock master on ${r.rap!.root.toUpperCase()}, with an ETag on the last change.` : 'A custom entity locks nothing.',
      open: 'This locks the new record. The lock on the SAP document has to come from the interface that changes it.',
    });
  const check = r.authority.checks[0];
  out.push({
    title: 'Authorization',
    text: r.authority.checks.length > 1 ? `${r.authority.checks.length} checks in the code.` : check ? 'One check in the code.' : 'No permission check was found in the code.',
    lines: r.authority.at.slice(0, 4).map(lineOf),
    code: check ? `${check.text}.` : 'No AUTHORITY-CHECK in the code.',
    after: cap ? 'A role in xs-security.json, required on the service with @requires.' : managed ? 'authorization master ( instance, global ), plus access control on both views.' : 'The query provider checks the authorization before it returns a row. A custom entity has no access control.',
    open: r.authority.objects.length > 0 ? `Everything is denied until ${listWords(r.authority.objects)}, or an object of your own, is linked.` : 'Who may use it. Everything is denied until somebody says so.',
  });
  const m = r.messages;
  out.push({
    title: 'Errors',
    text: m.first ? `${plural(m.stop, 'message stops', 'messages stop')} the run, ${plural(m.warn, 'lets', 'let')} it go on.` : 'The program shows no message.',
    lines: m.lines.slice(0, 5).map(lineOf),
    code: m.first ? `${m.first.text}.` : 'No MESSAGE in the code.',
    after: cap ? 'req.reject for a refusal, req.info for a hint. The page shows both.' : managed ? 'Exceptions fill reported. The record keeps status and message.' : 'Exceptions become messages of the service.',
    open: m.warn > 0 ? 'Which of the warnings have to stop the run in the new solution.' : 'Nothing read from the code.',
  });
  return out;
}

/* ------------------------------------------------- go-ahead (Management) */

export interface ManagementMoney {
  /** "11,000 to 15,000 €", or null without figures. */
  rebuild: string | null;
  rebuildDays: string | null;
  keep: string | null;
  years: string | null;
}
export const NO_MONEY: ManagementMoney = Object.freeze({ rebuild: null, rebuildDays: null, keep: null, years: null });

export interface GoCheck {
  key: 'standard' | 'cost' | 'way' | 'rules' | 'architecture' | 'missing';
  title: string;
  text: string;
  lines?: Lines[];
  state: string;
  tone: 'warning' | 'info' | 'proven';
  who: string;
  way: string;
}

export function goChecks({ reading, board, decisions, money, decided, decidedLabel, waySeen }: { reading: DesignReading | null; board: RuleBoard; decisions: readonly ArchitectDecision[]; money: ManagementMoney; decided: boolean; decidedLabel: string | null; waySeen: DesignWay }): Array<{ title: string; items: GoCheck[] }> {
  const before: GoCheck[] = [
    decided
      ? { key: 'standard', title: 'SAP standard compared', text: 'The way is chosen. What was checked against SAP standard is shown on Decide.', state: 'See Decide', tone: 'info', who: 'You', way: 'Open Decide' }
      : { key: 'standard', title: 'SAP standard compared', text: 'The code cannot show whether SAP standard does this already. It has to be checked in your system.', state: 'Not checked', tone: 'warning', who: 'The department, with your SAP consultant', way: 'Open Decide' },
    money.rebuild
      ? { key: 'cost', title: 'A cost basis exists', text: 'Figures from Economics. None was measured in your company.', state: 'Estimate', tone: 'info', who: 'You, or controlling', way: 'Open Economics' }
      : { key: 'cost', title: 'A cost basis exists', text: 'Economics holds no figures for the rebuild yet. Without them there is nothing to weigh.', state: 'No figures', tone: 'warning', who: 'You, or controlling', way: 'Open Economics' },
    decided
      ? { key: 'way', title: 'The way is chosen', text: `Recorded: ${decidedLabel}.`, state: 'Chosen', tone: 'proven', who: 'You', way: 'Open Decide' }
      : { key: 'way', title: 'The way is chosen', text: 'Keep, rebuild, SAP standard or retire. The target is confirmed there too.', state: 'Not chosen', tone: 'warning', who: 'You', way: 'Open Decide' },
  ];
  const groups = [{ title: 'Before the decision', items: before }];
  if (waySeen !== 'rebuild') return groups;
  const build: GoCheck[] = [];
  if (board.total > 0) {
    const n = board.numbered.length;
    const open = n > 0 ? board.numberedOpen : board.open;
    build.push({
      key: 'rules',
      title: n > 0 ? `The ${n === 1 ? 'question to the business is' : `${n} questions to the business are`} answered` : 'The rules are answered',
      text: board.open === 0 ? `All ${plural(board.total, 'rule has', 'rules have')} an answer.` : `${board.answered} of ${plural(board.total, 'rule has', 'rules have')} an answer. The rest would be built as today.`,
      state: open ? `${open} open` : 'Done',
      tone: open ? 'warning' : 'proven',
      who: 'The department that uses it',
      way: 'Open Business',
    });
  }
  if (reading) {
    build.push(
      decisions.length > 0
        ? { key: 'architecture', title: 'Technical decisions are taken', text: `${plural(decisions.length, 'SAP part has', 'SAP parts have')} no ready replacement. For each one a way has to be chosen.`, state: `${decisions.length} open`, tone: 'warning', who: 'An SAP architect', way: 'Open IT' }
        : { key: 'architecture', title: 'Technical decisions are taken', text: 'Every SAP part the program uses has a named replacement.', state: 'None open', tone: 'proven', who: 'An SAP architect', way: 'Open IT' },
    );
    build.push(
      reading.unread.length > 0
        ? { key: 'missing', title: 'The program is complete', text: unreadSentence(reading.unread), lines: reading.unread.slice(0, 3).map((u) => lineOf(u.line)), state: plural(reading.unread.length, 'gap', 'gaps'), tone: 'warning', who: 'Whoever has the source code', way: 'Open IT' }
        : { key: 'missing', title: 'The program is complete', text: 'Everything the program needs was uploaded and read.', state: 'Complete', tone: 'proven', who: 'Whoever has the source code', way: 'Open IT' },
    );
  }
  groups.push({ title: 'Before anything is built', items: build });
  return groups;
}

export function unreadSentence(unread: readonly DesignUnread[]): string {
  const missing = unread.filter((u) => u.missing).length;
  const dynamic = unread.length - missing;
  return [missing > 0 ? `${plural(missing, 'file was', 'files were')} not uploaded` : '', dynamic > 0 ? `${plural(dynamic, 'call is', 'calls are')} chosen while it runs` : ''].filter(Boolean).join(', and ') + '.';
}

export interface WonLost {
  gain: Array<{ title: string; text: string }>;
  loss: Array<{ title: string; text: string }>;
}

export function wonAndLost(r: DesignReading, board: RuleBoard, settings: number): WonLost {
  const gain: WonLost['gain'] = [];
  const loss: WonLost['loss'] = [];
  if (r.route === 'cap' || r.rap?.variant === 'managed-bo')
    gain.push({ title: 'A record of every run', text: r.list.length > 0 ? 'Input, result and reason on one page. Today the result list is gone once it is closed.' : 'Input, result and reason can be looked up afterwards.' });
  if (r.save.commits.length > 1) gain.push({ title: 'One save at the end', text: `Today it saves at ${r.save.commits.length} places and can stop halfway.` });
  if (settings > 0) gain.push({ title: 'Values without a developer', text: `${plural(settings, 'value is', 'values are')} written into the code today. As settings, the department changes them itself.` });
  gain.push({ title: 'Safer SAP upgrades', text: 'The new program uses interfaces SAP has promised to keep, as far as SAP offers them.' });
  if (r.decisions.some((d) => d.kind === 'screen')) loss.push({ title: 'The second try', text: 'If a step fails, nothing fills in an SAP screen in its place any more.' });
  if (r.screen) loss.push({ title: 'The familiar screen', text: 'People get a new page and need a short introduction.' });
  if (r.decisions.some((d) => d.kind === 'file')) loss.push({ title: 'The file from the PC', text: 'It is uploaded on the page, or left out. The program no longer reaches into the PC.' });
  const dropped = allItems(board).filter((i) => i.answer === 'drop');
  if (dropped.length > 0) loss.push({ title: plural(dropped.length, 'dropped rule', 'dropped rules'), text: 'The department no longer needs them. They are listed in the design as dropped.' });
  return { gain, loss };
}

export interface Risk {
  key: 'price' | 'late-rule' | 'effort' | 'twice' | 'callers';
  title: string;
  why: string;
  lines: Lines[];
  helps: string;
}

export function risksOf(r: DesignReading, money: ManagementMoney): Risk[] {
  const out: Risk[] = [];
  const first = r.decisions[0];
  if (first)
    out.push({
      key: 'price',
      title: 'It gets more expensive than planned',
      why: `${plural(r.decisions.length, 'SAP part has', 'SAP parts have')} no ready replacement, for example ${first.object}.`,
      lines: first.lines.slice(0, 1).map(lineOf),
      helps: 'Let an architect settle these decisions before the build starts.',
    });
  if (r.unread.length > 0) out.push({ key: 'late-rule', title: 'A rule turns up late', why: `Not everything could be read. ${unreadSentence(r.unread)}`, lines: r.unread.slice(0, 2).map((u) => lineOf(u.line)), helps: 'Upload what is missing and analyze again before the build starts.' });
  out.push({ key: 'effort', title: 'The effort is wrong', why: money.rebuildDays ? 'Economics works with typical days. Nobody measured them.' : 'There is no estimate yet.', lines: [], helps: 'Let your developers estimate the first step, then correct the figures.' });
  const writes = r.steps.filter((s) => s.writes.length > 0 || s.direct.length > 0);
  if (writes.length > 0 || r.save.calls.length > 0)
    out.push({ key: 'twice', title: 'Something is done twice', why: 'During the switch, old and new could both work on the same case.', lines: r.save.commits.slice(0, 1).map((c) => lineOf(c.line)), helps: 'Set one day for the switch, or say which one may change data.' });
  out.push({ key: 'callers', title: 'Somebody else depends on it', why: 'Which jobs and programs start it is not in the code.', lines: [], helps: 'Let your IT look up callers and background jobs first.' });
  return out.slice(0, 5);
}
