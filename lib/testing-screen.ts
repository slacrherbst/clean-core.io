/**
 * The Testing screen as data (3.9.3): the cases to try, what no case covers, and the places nobody could read. Read
 * from the program by the engine, never from a model and never from a stored verdict. The product and the demo build
 * their page from the same call, so they cannot say different things.
 *
 * A case is one side of one business rule, as `lib/abap/counter-check.ts` derives it, in the words
 * `lib/abap/business-rule-set-explain.ts` finds for that rule. A side the engine cannot put into a record somebody
 * could prepare is no case: it is listed under what is not proven, with the reason.
 *
 * Pure: no React, no Firestore, no catalog.
 */
import { deriveBusinessRules, type BusinessRule } from './abap/business-rule-set';
import { deriveCounterCheckScenariosFrom, type CounterCheckScenario } from './abap/counter-check';
import { explainBusinessRules, type RuleExplanation } from './abap/business-rule-set-explain';
import { buildProcessFactsFor } from './abap/process-facts';
import { conditionToPhrase, humaniseField, plainContext, type PlainContext } from './abap/plain-language';
import type { CoverageReport } from './abap/coverage';
import { gapsOfRun } from './abap/gaps-of-run';
import { csvCell } from './csv-formula';
import { showAmounts, showAmountsIn } from './format';
import { APP_VERSION } from './version';

export interface LineSpan {
  lineStart: number;
  lineEnd: number;
}

export interface TestCase {
  /** The scenario's id, stable per source. */
  id: string;
  /** `BR-nnn` of the rule it tries. */
  ruleId: string;
  /** The heading it stands under. */
  group: string;
  title: string;
  /** What to prepare. */
  take: string;
  /** What the program does today with it. */
  expect: string;
  lines: LineSpan[];
  /** A question only the department can answer, where the rule raises one. */
  question: string | null;
}

export interface NotProvenRow {
  key: string;
  title: string;
  why: string;
  lines: LineSpan[];
  who: string;
}

export interface NotProvenGroup {
  key: 'rules' | 'places' | 'hard';
  title: string;
  note: string;
  rows: NotProvenRow[];
}

export interface TestingScreen {
  cases: TestCase[];
  /** The rules the program holds, and how many of them have a case. */
  rules: number;
  rulesWithCase: number;
  /** Which case tries which rule: the rule in words, and the numbers of its cases. */
  coverage: Array<{ ruleId: string; title: string; cases: number[] }>;
  notProven: NotProvenGroup[];
  places: number;
}

const EMPTY: TestingScreen = { cases: [], rules: 0, rulesWithCase: 0, coverage: [], notProven: [], places: 0 };

const spans = (anchors: ReadonlyArray<{ lineStart: number; lineEnd: number }>, max = 2): LineSpan[] => {
  const seen = new Set<string>();
  const out: LineSpan[] = [];
  for (const a of anchors) {
    const key = `${a.lineStart}-${a.lineEnd}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ lineStart: a.lineStart, lineEnd: a.lineEnd });
  }
  return out.slice(0, max);
};

const sentence = (s: string) => {
  const t = s.trim();
  if (!t) return t;
  // A name from the code keeps its own spelling.
  const up = /^\S*_/.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?…”"]$/.test(up) ? up : `${up}.`;
};
const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
/** The screen's texts carry no long dashes. */
export const plainDash = (s: string) => s.replace(/\s+[—–]\s+/g, ': ');

/** Why nobody could read a place, in one plain sentence. */
export function placeWhy(gap: string, snippet: string): string {
  if (gap === 'include-not-read') {
    const name = /include\s+(\S+)/i.exec(snippet)?.[1]?.toUpperCase().replace(/\.$/, '');
    return `${name ?? 'This part of the program'} was not uploaded, so nobody knows what it does.`;
  }
  if (gap === 'dynamic-invocation') return 'What runs here is chosen while the program runs. The code does not name it.';
  return 'The program does something here that could not be read.';
}

/** The rule in a few words: its headline, or its condition as a phrase; a rule whose condition has none is named by its field. */
function ruleTitle(rule: BusinessRule, explained: RuleExplanation | undefined, ctx: PlainContext): string {
  if (explained?.headline) return plainDash(explained.headline);
  const phrase = /^case\s/i.test(rule.label) ? null : conditionToPhrase(rule.label, ctx);
  if (phrase && phrase !== 'Condition met') return plainDash(phrase);
  const p = rule.parameters.find((x) => x.subject);
  if (p?.subject) {
    const values = rule.parameters.filter((x) => x.subject === p.subject).map((x) => x.literal.replace(/^'|'$/g, ''));
    return `${humaniseField(p.subject, ctx)} ${values.join(' or ')}`.trim();
  }
  return rule.label;
}

/** "is '01'", "is not '01'", "is greater than 5": what the value has to be, without the code's quotes. */
const requirementWords = (r: string) => plainDash(r).replace(/^equal to /, '').replace(/^different from /, 'not ').replace(/'([^']*)'/g, (_, v: string) => v || 'empty');

/** What to prepare: every value the record needs, in the reader's words; a condition read as a whole is said as a whole. */
function takeOf(s: CounterCheckScenario, title: string, ctx: PlainContext): string {
  if (s.combination === 'as-written' || s.data.some((d) => /\bsuch that\b/.test(d.requirement)))
    return `A record where this is ${s.arm === 'applies' ? 'true' : 'not true'}: ${lower(title)}.`;
  const seen = new Set<string>();
  const needs = s.data
    .filter((d) => d.field)
    .map((d) => `${lower(humaniseField(d.field as string, ctx))} ${requirementWords(d.requirement)}`.replace(/\s+/g, ' '))
    .filter((t) => (seen.has(t) ? false : (seen.add(t), true)));
  if (needs.length === 0) return 'A record as the lines beside it describe it.';
  const join = s.combination === 'any' ? ' or ' : ' and ';
  const caveat = s.data.map((d) => d.caveat).find((c) => !!c);
  return `A record with: ${needs.length > 2 ? `${needs.slice(0, -1).join(', ')}${join}${needs[needs.length - 1]}` : needs.join(join)}.${caveat ? ` ${sentence(plainDash(caveat))}` : ''}`;
}

/** The explanation names the line the program goes on after; here the lines stand beside the sentence. */
const expectWords = (s: string) => plainDash(sentence(s.replace(SIDE_LEAD, ''))).replace(/^This branch is skipped and the program goes on after line \d+\.$/, 'This step is skipped and the program goes on.');

const SIDE_LEAD = /^Where it (?:holds|does not):\s*/;

/**
 * `coverage`: the places the signed run could not read, as Analyze says them (the catalog answers calls the browser
 * cannot). `null` where that reading is not available: the places are read here without the catalog.
 */
export function buildTestingScreen(source: string | null | undefined, engineVersion: string | null = APP_VERSION, unread: Pick<CoverageReport, 'unassessed' | 'gaps'> | null = null): TestingScreen {
  if (typeof source !== 'string' || !source.trim()) return EMPTY;
  const set = deriveBusinessRules(source, engineVersion);
  const derived = deriveCounterCheckScenariosFrom(set, engineVersion);
  const explained = explainBusinessRules(source, set, buildProcessFactsFor(source, engineVersion), engineVersion);
  const ctx = plainContext(source);
  const byRule = new Map(set.rules.map((r) => [r.id, r]));
  const words = new Map(explained.rules.map((r) => [r.id, r]));
  const topicOf = new Map(explained.topics.flatMap((t) => t.ruleIds.map((id) => [id, plainDash(t.label)] as const)));
  const questionOf = new Map(explained.questions.flatMap((q) => q.ruleIds.map((id) => [id, q.ask] as const)));
  const titleOf = (id: string) => ruleTitle(byRule.get(id)!, words.get(id), ctx);

  const runnable = derived.scenarios.filter((s) => !s.blocked);
  const order = explained.topics.map((t) => plainDash(t.label));
  const rank = (s: CounterCheckScenario) => {
    const i = order.indexOf(topicOf.get(s.ruleId) ?? '');
    return i < 0 ? order.length : i;
  };
  const cases: TestCase[] = runnable
    .map((s, i) => ({ s, i }))
    .sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i)
    .map(({ s }) => {
      const e = words.get(s.ruleId);
      const side = s.arm === 'applies' ? e?.sides?.holds?.text : e?.sides?.otherwise?.text;
      const title = titleOf(s.ruleId);
      return {
        id: s.id,
        ruleId: s.ruleId,
        group: topicOf.get(s.ruleId) ?? 'Other rules',
        title: s.arm === 'applies' ? title : `The opposite: ${lower(title)}`,
        take: takeOf(s, title, ctx),
        expect: expectWords(side ?? s.then.text.replace(/^Then /, '')),
        lines: spans(s.then.anchors),
        question: s.arm === 'applies' && questionOf.get(s.ruleId) ? plainDash(questionOf.get(s.ruleId)!) : null,
      };
    });

  const coverage = new Map<string, number[]>();
  cases.forEach((c, i) => coverage.set(c.ruleId, [...(coverage.get(c.ruleId) ?? []), i + 1]));

  const linesOf = (r: BusinessRule) => spans(r.sentences.flatMap((x) => x.anchors), 1);
  const without: NotProvenRow[] = derived.withoutScenario.map((w) => ({ key: w.ruleId, title: titleOf(w.ruleId), why: plainDash(sentence(w.detail)), lines: linesOf(byRule.get(w.ruleId)!), who: 'A developer' }));
  const blockedRules = new Map<string, CounterCheckScenario>();
  for (const s of derived.scenarios) if (s.blocked && !blockedRules.has(s.ruleId)) blockedRules.set(s.ruleId, s);
  const hard: NotProvenRow[] = [...blockedRules.values()].map((s) => ({
    key: s.ruleId,
    title: titleOf(s.ruleId),
    why:
      s.blocked!.reason === 'condition-partly-read'
        ? 'The condition compares more than could be read, so the values alone do not make a case.'
        : 'The code compares with a calculated value, so nobody can say from the code what to enter.',
    lines: spans(s.then.anchors, 1),
    who: 'A developer, at these lines',
  }));
  const gaps = unread ?? gapsOfRun(source, engineVersion);
  const places: NotProvenRow[] = gaps.unassessed.map((u, i) => ({
    key: `${u.gap}-${u.line}-${i}`,
    title: u.label,
    why: placeWhy(u.gap, u.snippet),
    lines: [{ lineStart: u.line, lineEnd: u.line }],
    who: u.gap === 'include-not-read' ? 'IT: upload it' : 'IT: check it at this line',
  }));

  const n = set.rules.length;
  const groups: NotProvenGroup[] = [
    { key: 'rules', title: 'Rules without a case', note: `${without.length} of the ${n} rules`, rows: without },
    { key: 'places', title: 'Places nobody could read', note: 'missing here does not mean harmless', rows: places },
    { key: 'hard', title: 'Hard to provoke in a test', note: 'the code does not say what to enter', rows: hard },
  ];
  // Amounts as every page shows them; ids and keys stay as they are, marks are kept by them.
  return {
    cases: cases.map((c) => ({ ...showAmountsIn(c), id: c.id })),
    rules: n,
    rulesWithCase: coverage.size,
    coverage: [...coverage].map(([ruleId, nums]) => ({ ruleId, title: showAmounts(titleOf(ruleId)), cases: nums })),
    notProven: groups.filter((g) => g.rows.length > 0).map((g) => ({ ...g, rows: g.rows.map((r) => ({ ...showAmountsIn(r), key: r.key })) })),
    places: places.length,
  };
}

/** What the reader saw with a case, and when. Kept on the open page only. */
export type CaseMarks = Readonly<Record<string, { ok: boolean; at: string }>>;

/** The page's title: how many cases there are, and how far the reader is with them. */
export function casesTitle(n: number, done: number, bad: number, fromSap: boolean): string {
  if (n === 0) return 'No case could be read from this program.';
  const cases = n === 1 ? '1 case' : `${n} cases`;
  if (done === 0) return `${cases} to try. ${fromSap ? 'The small checks have a result from SAP.' : 'No result from SAP yet.'}`;
  if (bad > 0) return `${done} of ${cases} tried. ${bad} ended differently.`;
  return done === n ? `${n === 1 ? 'The case' : `All ${cases}`} worked, as you saw it.` : `${done} of ${cases} tried. ${n - done} to go.`;
}

/** The cases are a list of their own: the package holds what was written, so the page never says they travel in it. */
export function casesClosing(n: number, done: number): string {
  if (n === 0) return 'The package says by name what nobody has proven.';
  return done > 0 ? 'The package holds what was analyzed and written. Your marks are not in it: take the list with you and add it.' : 'The package holds what was analyzed and written, and says that nothing is tested. The list of cases is a file of its own.';
}

/** The list to take along: one line per case, with the marks made so far. */
export function caseListCsv(cases: readonly TestCase[], marks: CaseMarks): string {
  const lines = (c: TestCase) => c.lines.map((l) => (l.lineStart === l.lineEnd ? `L${l.lineStart}` : `L${l.lineStart}-${l.lineEnd}`)).join(' ');
  return [
    ['Case', 'About', 'What is tried', 'Take this', 'This should happen', 'Lines in the code', 'Ask the department', 'What happened', 'Marked at'],
    ...cases.map((c, i) => [i + 1, c.group, c.title, c.take, c.expect, lines(c), c.question ?? '', marks[c.id] ? (marks[c.id].ok ? 'It worked like this' : 'Something else happened') : '', marks[c.id]?.at ?? '']),
  ]
    .map((row) => row.map(csvCell).join(','))
    .join('\r\n');
}
