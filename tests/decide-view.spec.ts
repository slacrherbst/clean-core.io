import { test, expect } from '@playwright/test';
import { DECISION_OPTIONS } from '../lib/decision-options';
import { compareRows, knownFunctions, measuredUse, notRead, pointsTo, readingOf, reasonsOf, saysDecide, stationsOf, NO_ANSWERS, type Answers, type DecideFacts } from '../lib/decide-view';
import { demoDecideFacts } from '../lib/demo-decide';
import { buildDemoWorkspace } from '../lib/demo-workspace';
import { decideCostLine } from '../lib/decide';
import { initialCostAssumptions } from '../lib/cost-options';
import { proposeEffort, proposeMaintenanceBaseline } from '../lib/cost-assumptions';
import { standardAnswerOf } from '../lib/standard-library';
import type { StandardTouch } from '../lib/standard-touch';

/**
 * What the Decide page says (3.9.3, `lib/decide-view.ts`), server-free, on the demo's real reading: every reason comes
 * from the code, the costs or a person's answer, and nothing claims that SAP standard covers the work.
 */
const data = buildDemoWorkspace();
const loc = data.demo.economics.loc;
const cost = decideCostLine({ stored: null, seed: initialCostAssumptions(), proposals: { effort: proposeEffort(loc), baseline: proposeMaintenanceBaseline(loc, data.demo.economics.scoreBefore) } });
const facts: DecideFacts = { ...demoDecideFacts(data), cost, chosen: null };
const empty: DecideFacts = {
  ...facts,
  cards: [],
  findings: null,
  touch: null,
  indicated: null,
  route: null,
  missing: { count: 0, lines: [] },
  dynamic: { count: 0, lines: [] },
  cost: decideCostLine({ stored: null, seed: initialCostAssumptions(), proposals: { effort: proposeEffort(null), baseline: null } }),
};
const words = (f: DecideFacts, a: Answers) =>
  DECISION_OPTIONS.flatMap((o) => {
    const r = reasonsOf(o, f, a);
    return [...r.for, ...r.against, ...r.open].flatMap((x) => [x.title, x.text ?? '']);
  })
    .concat(DECISION_OPTIONS.flatMap((o) => stationsOf(o, readingOf(f.findings)).items.flatMap((s) => [s.title, s.text])))
    .concat(compareRows(f, readingOf(f.findings)).flatMap((r) => JSON.stringify(r)))
    .concat(notRead(f).flatMap((r) => JSON.stringify(r)))
    .concat(saysDecide(f, a).lead, saysDecide(f, a).facts.flatMap((x) => [x.title, x.text]))
    .join(' | ');
const ALL: Answers[] = (['?', 'y', 'n'] as const).flatMap((standard) => (['?', 'y', 'n'] as const).flatMap((used) => (['?', 'y', 'n'] as const).map((called) => ({ standard, used, called }))));

test('every way has a reason for it, one against it and says what is open, with the lines of the program', () => {
  for (const o of DECISION_OPTIONS) {
    const r = reasonsOf(o, facts, NO_ANSWERS);
    expect(r.for.length, o).toBeGreaterThan(0);
    expect(r.against.length, o).toBeGreaterThan(0);
    expect(r.open.length, o).toBeGreaterThan(0);
  }
  const lines = DECISION_OPTIONS.flatMap((o) => Object.values(reasonsOf(o, facts, NO_ANSWERS)).flat()).flatMap((x) => x.lines ?? []);
  expect(lines.length).toBeGreaterThan(5);
  for (const [from, to] of lines) {
    expect(from).toBeGreaterThan(0);
    expect(to).toBeGreaterThanOrEqual(from);
    expect(to).toBeLessThanOrEqual(data.source.split('\n').length);
  }
});

test('an answer moves the hint, a person decides: no answer chooses, and no use wins only where nothing calls it', () => {
  expect(pointsTo(facts, NO_ANSWERS)).toBe(facts.indicated);
  expect(pointsTo(facts, { ...NO_ANSWERS, standard: 'y' })).toBe('standard');
  expect(pointsTo(facts, { ...NO_ANSWERS, used: 'n' })).toBe('retire');
  expect(pointsTo(facts, { ...NO_ANSWERS, used: 'n', called: 'y' })).toBe(facts.indicated);
  expect(pointsTo(facts, { standard: 'n', used: 'y', called: 'n' })).toBe(facts.indicated);
  // Without a choice every lead leaves the decision to the reader; with one it says what was chosen.
  for (const a of ALL) expect(saysDecide(facts, a).lead, JSON.stringify(a)).toMatch(/You decide\.$/);
  expect(saysDecide({ ...facts, chosen: 'keep' }, NO_ANSWERS).lead).toMatch(/^You chose: Keep\./);
});

test('imported usage figures answer the question themselves', () => {
  // The card of a run before engine 6b, without reasons; tests/option-criteria-394.spec.ts holds the newer one.
  const card = (signal: 'for' | 'against') => ({ ...facts.cards.find((c) => c.option === 'retire')!, provenance: 'imported' as const, signal, criteria: undefined });
  expect(measuredUse([card('for')])).toBe('n');
  expect(measuredUse([card('against')])).toBe('y');
  expect(measuredUse(facts.cards)).toBeNull();
});

test('nothing on the page claims that SAP standard covers the work, in any answer and with nothing read', () => {
  for (const f of [facts, empty, { ...facts, findings: { ...facts.findings!, standard: standardAnswerOf(data.source, '3.9.2') } }])
    for (const a of ALL) {
      const text = words(f, a);
      expect(text).not.toMatch(/undefined|NaN|\bnull\b(?!,|\})|\b0 rules/);
      expect(text).not.toMatch(/SAP standard (covers|supports|fits)/i);
      expect(text).not.toContain('—');
    }
});

test('SAP standard: signs in the code only where the gate is offered with class B or C; A is a reason against from engine 6b on, D alone says nothing', () => {
  const touch = (gate: StandardTouch['gate']): StandardTouch => ({ areas: [], areasNotRecorded: false, departures: [], gate, sentence: '' });
  // Without the library's answer, which speaks first where it names a function (the test below holds that).
  const bare: DecideFacts = { ...facts, findings: { ...facts.findings!, standard: standardAnswerOf('REPORT zt.\nWRITE 1.', '3.9.2') } };
  const signs = (t: StandardTouch | null) => reasonsOf('standard', { ...bare, touch: t }, NO_ANSWERS).for.find((r) => r.title === 'It works close to SAP standard already');
  const open = (t: StandardTouch | null) => reasonsOf('rebuild', { ...bare, touch: t }, NO_ANSWERS).open.find((r) => r.title === 'Whether SAP standard already does it')!.text;
  for (const [cls, line] of [['A', 12], ['B', 230], ['C', 475]] as const) {
    const offered = touch({ outcome: 'offered', classes: [cls], signals: [{ cls, text: 'x', anchors: [{ lineStart: line, lineEnd: null }] }] });
    // An own rule inside an SAP function (A) shows what the standard lacks; it is no closeness to it.
    if (cls === 'A') expect(signs(offered), cls).toBeUndefined();
    else expect(signs(offered), cls).toMatchObject({ lines: [[line, line]] });
    expect(open(offered), cls).toContain('Signs in the code point there.');
  }
  for (const t of [null, touch({ outcome: 'not-determined', sentence: 'x' }), touch({ outcome: 'not-offered', exclusion: 'own-persistence', sentence: 'x', anchors: [] }), touch({ outcome: 'offered', classes: ['D'], signals: [{ cls: 'D', text: 'x', anchors: [] }] })]) {
    expect(signs(t)).toBeUndefined();
    expect(open(t)).toContain('The code cannot say.');
  }
});

test('the functions of SAP standard our library finds are named, counted and never more than a hint', () => {
  const answer = standardAnswerOf(data.source, '3.9.2');
  const f: DecideFacts = { ...facts, findings: { ...facts.findings!, standard: answer } };
  expect(knownFunctions(f).map((k) => k.name)).toEqual(answer.matches.map((m) => m.name));
  for (const k of knownFunctions(f)) expect(k.lines.length, k.name).toBeGreaterThan(0);
  const fact = saysDecide(f, NO_ANSWERS).facts.find((x) => x.key === 'standard')!;
  expect(fact.title).toBe('SAP standard may do the work');
  expect(fact.text).toMatch(/of SAP standard looks? like it\. Not checked in your system\.$/);
  expect(knownFunctions(empty)).toEqual([]);
});
