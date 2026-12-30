import { test, expect } from '@playwright/test';
import { findingsOf } from '../lib/it-findings-build';
import { criteriaOfRun, criteriaSentence, type CriterionKey, type OptionCriterion } from '../lib/decision-criteria';
import { decisionOptionsView, type DecisionOptionsSource } from '../lib/decision-option-signals';
import { decisionWeighing } from '../lib/decision-weighing';
import { measuredUse, reasonsOf, saysDecide, NO_ANSWERS, openingWay, type DecideFacts } from '../lib/decide-view';
import { decideCostLine } from '../lib/decide';
import { initialCostAssumptions } from '../lib/cost-options';
import { proposeEffort } from '../lib/cost-assumptions';
import { DECISION_OPTIONS } from '../lib/decision-options';
import type { StandardFit } from '../lib/standard-fit';
import type { UsageReport } from '../lib/abap/usage-model';

/**
 * Engine 6b (3.9.4): the four options carry reasons for and against and what is not known. One named successor of SAP is
 * no longer a recommendation to rebuild, and a run of an earlier engine keeps the reading it had.
 */
const WRITES = `REPORT z_write.
START-OF-SELECTION.
  UPDATE vbak SET lifsk = '01' WHERE vbeln = '1'.
  INSERT zlog FROM @( VALUE #( id = 1 ) ).
`;
const READS = `REPORT z_read.
SELECT SINGLE * FROM mara INTO @DATA(ls_mara) WHERE matnr = '1'.
WRITE ls_mara-mtart.
`;
const EXIT = `FORM userexit_save_document_prepare.
  IF vbak-auart = 'ZOR'.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.
`;
const FIT: StandardFit = { state: 'ready', basis: 'signed-run', platform: 'private', platformLabel: 'Private Edition', fits: 1, counted: 1, percent: 100, released: 0, successor: 1, blocking: 0, notSorted: 0, retire: 0, sentence: '', coverage: '', blockers: [], clear: [], groups: [] };
const options = (over: Partial<DecisionOptionsSource> = {}) =>
  decisionOptionsView({ subject: 'Z_READ', mode: 'project', hasRun: true, fit: FIT, decision: null, status: null, confirmation: null, signOff: null, engineRoute: 'rap', usage: null, economics: null, ...over });
const read = (source: string, version = '3.9.4') => findingsOf(source, 'z.abap', 'private', undefined, version);
const has = (criteria: readonly OptionCriterion[], key: CriterionKey) => criteria.find((c) => c.key === key);
const usage = (callCount: number, days: number) =>
  ({ records: [{ objectName: 'Z_READ', callCount }], window: { from: '2025-01-01', to: '2026-06-01', days } }) as unknown as UsageReport;

test('the criteria come with the findings of a run of 3.9.4, not before', () => {
  expect(read(READS, '3.9.3').optionCriteria).toBeUndefined();
  expect(read(READS).optionCriteria).toBeDefined();
  expect(criteriaOfRun('3.9.3', read(READS))).toBeUndefined();
  expect(criteriaOfRun('3.9.4', null)).toBeNull();
});

test('a direct write speaks against keeping and for another form, with its line; own data against the standard', () => {
  const c = read(WRITES).optionCriteria!;
  expect(has(c, 'hard')).toMatchObject({ option: 'keep', side: 'against', title: 'It writes directly to SAP tables', lines: [[3, 3]] });
  expect(has(c, 'built-form')).toMatchObject({ option: 'rebuild', side: 'for' });
  expect(has(c, 'own-data')).toMatchObject({ option: 'standard', side: 'against', lines: [[4, 4]] });
  expect(has(c, 'adapt')).toBeUndefined();
});

test('a program that only reads is not told to be rebuilt; a table named at run time is not known', () => {
  const c = read(READS).optionCriteria!;
  expect(has(c, 'no-hard')?.side).toBe('for');
  expect(has(c, 'adapt')).toMatchObject({ option: 'rebuild', side: 'against', title: 'Only reads and calls have to be adapted' });
  const open = read("REPORT z.\nDATA lv TYPE string.\nPARAMETERS p TYPE string.\nlv = p.\nUPDATE (lv) SET a = '1' WHERE b = '2'.\n").optionCriteria!;
  expect(has(open, 'open-write')).toMatchObject({ option: 'keep', side: 'unknown', lines: [[5, 5]] });
  expect(has(open, 'no-hard')).toBeUndefined();
  expect(has(open, 'adapt')).toBeUndefined();
});

test('a user exit is SAP code, and the function it sits in is in use already', () => {
  const c = read(EXIT).optionCriteria!;
  expect(has(c, 'hard')?.title).toContain('sits in the user exits of SAP code');
  expect(has(c, 'hook')).toMatchObject({ option: 'standard', side: 'against', lines: [[1, 5]] });
});

test('one named successor proposed a rebuild before 3.9.4; from then on no option comes first', () => {
  const before = options();
  expect(before.cards.find((c) => c.option === 'rebuild')!.signal).toBe('for');
  expect(before.cards.every((c) => c.criteria === undefined)).toBe(true);
  for (const criteria of [read(READS).optionCriteria!, read(WRITES).optionCriteria!, null]) {
    const now = options({ criteria });
    expect(now.proposed).toBeNull();
    expect(now.cards.every((c) => !c.proposed && !['for', 'against'].includes(c.signal) && c.reason.length > 0)).toBe(true);
    expect(now.proposal).toContain('that is your call');
  }
  const now = options({ criteria: read(READS).optionCriteria! });
  expect(now.cards.find((c) => c.option === 'rebuild')!.reason).toBe('For: SAP names a released successor for 1 object it uses. Against: Only reads and calls have to be adapted.');
  expect(now.cards.find((c) => c.option === 'standard')!.signal).toBe('not-determined');
});

test('only usage figures count for retiring, and a measured zero is not "can be retired"', () => {
  const card = (u: UsageReport | null) => options({ usage: u, criteria: [] }).cards.find((c) => c.option === 'retire')!;
  expect(card(null)).toMatchObject({ signal: 'not-determined', provenance: 'not-determined' });
  expect(card(usage(0, 500))).toMatchObject({ signal: 'weighed', provenance: 'imported' });
  expect(card(usage(0, 90))).toMatchObject({ signal: 'not-determined', provenance: 'imported' });
  expect(card(usage(7, 500)).criteria![0]).toMatchObject({ side: 'against', key: 'usage-runs' });
  expect(measuredUse([card(usage(0, 500))])).toBe('n');
  expect(measuredUse([card(usage(7, 500))])).toBe('y');
  expect(measuredUse([card(null)])).toBeNull();
  expect(JSON.stringify(options({ usage: usage(0, 500), criteria: read(WRITES).optionCriteria! }))).not.toMatch(/can be retired|standard fits|is covered/i);
});

const cost = decideCostLine({ stored: null, seed: initialCostAssumptions(), proposals: { effort: proposeEffort(200), baseline: null } });
const page = (source: string, u: UsageReport | null = null): DecideFacts => {
  const findings = read(source);
  const view = options({ usage: u, criteria: findings.optionCriteria! });
  return { cards: view.cards, indicated: view.proposed, findings, touch: null, cost, route: 'rap', missing: { count: 0, lines: [] }, dynamic: { count: 0, lines: [] }, chosen: null };
};

test('the Decide page points to a way only after a person has answered, not from a measured zero', () => {
  const facts = page(READS, usage(0, 500));
  const silent = saysDecide(facts, NO_ANSWERS);
  expect(silent.points).toBeNull();
  expect(silent.lead).toBe('The code points to no single way. Look at the reasons for and against each one. You decide.');
  expect(saysDecide(facts, { ...NO_ANSWERS, used: 'n' }).points).toBe('retire');
  expect(saysDecide(facts, { ...NO_ANSWERS, standard: 'y' }).points).toBe('standard');
  expect(saysDecide(page(READS), { ...NO_ANSWERS, called: 'n' }).points).toBeNull();
  expect(openingWay(facts.cards)).toBe('keep');
  expect(openingWay(options().cards)).toBe('rebuild');
});

test('the page shows the criteria with their lines and says nothing twice', () => {
  for (const source of [READS, WRITES, EXIT, "REPORT z.\nEXEC SQL.\n  UPDATE vbak SET lifsk = '01'\nENDEXEC.\n"]) {
    const facts = page(source);
    for (const o of DECISION_OPTIONS) {
      const r = reasonsOf(o, facts, NO_ANSWERS);
      const titles = [...r.for, ...r.against, ...r.open].map((x) => x.title);
      expect(new Set(titles).size, `${o}: ${titles.join(' | ')}`).toBe(titles.length);
    }
  }
  expect(reasonsOf('keep', page(EXIT), NO_ANSWERS).against.map((x) => x.title).join()).toContain('user exits');
  expect(reasonsOf('rebuild', page(READS), NO_ANSWERS).against.map((x) => x.title)).toContain('Only reads and calls have to be adapted');
});

test('the decision record weighs without naming an option the evidence speaks for', () => {
  const src = { subject: 'Z_READ', hasRun: true, decision: null, status: null, engineRoute: 'rap', engineReasoning: 'No construct forces a split', usage: null, design: null, keyUser: null } as const;
  const old = decisionWeighing(src);
  expect(old.reason).toContain('the evidence speaks for');
  const now = decisionWeighing({ ...src, criteria: read(READS).optionCriteria! });
  expect(now.reason).toMatch(/The code puts no option first\.$/);
  expect(now.rows.every((r) => r.signal !== 'for')).toBe(true);
  expect(now.rows.find((r) => r.key === 'rap')!.why).toContain('If it is rebuilt, this is the route the engine reads from the code.');
  expect(now.rows.find((r) => r.key === 'keep')!.why).toBe(criteriaSentence(read(READS).optionCriteria!.filter((c) => c.option === 'keep')));
});
