import { test, expect } from '@playwright/test';
import { readFileSync } from 'fs';
import {
  deriveBusinessRules,
  rulesForElement,
  type BusinessRule,
  type BusinessRuleSet,
  type NoProcessElementReason,
} from '../lib/abap/business-rule-set';
import { readBusinessRules, readBusinessRulesFrom } from '../lib/abap/business-rules';
import { buildProcessFacts } from '../lib/abap/process-facts';
import { parsedSourceOf } from '../lib/abap/statement-reader';
import { buildProcessSkeleton } from '../lib/abap/process-skeleton';
import { corpusFiles, examplePath, pinnedExamplePath } from './helpers/starter-example-files';

/**
 * Business rules `BR-nnn` — roadmap 3.4.
 *
 * 2.8 reads 140 rule candidates out of the eight programs this product ships;
 * this spec pins what they become as rules: how many, of which type, tied to
 * which element of the process skeleton, and — for the ones tied to none — why.
 * Every number is measured on the shipped programs, not on snippets written to
 * suit the reader. The snippets below are there only for the constructs no
 * shipped program contains (an error message in a branch, `CHECK` in a loop,
 * copies that differ in a threshold).
 *
 * **Not vacuous.** On 2026-09-18 seventeen changes were made to
 * `lib/abap/business-rule-set.ts`, one at a time, each restored before the next;
 * the number is how many tests of this spec went red:
 *
 *   - no join at all, every candidate its own rule — 12, the DE/AT/CH list among them;
 *   - value-list join dropped — 8 (the CASE, the IF/ELSEIF chains, the numbering);
 *   - constant join dropped — 4 (the constant with its readers, the fourteen copies);
 *   - digits normalised everywhere, not only inside names — 1 (thresholds 100 and 200);
 *   - `RETURN` not ending the flow — 4 (the price tolerance, the plain ELSE);
 *   - the anchor guard removed and one sentence written without a range — 3;
 *   - the gateway looked up by routine instead of by its branch — 2;
 *   - loops ignored — 2 (`CHECK` and `EXIT` inside a loop);
 *   - error messages ignored — 2; every `MESSAGE` ending the flow — 1;
 *   - a `RETURN` in a nested IF counted — 1; `CHECK` never a control — 1;
 *   - `PERFORM reject` counted as ending because of its name — 3;
 *   - " EUR" appended to the amount sentence — 3; the unnamed-field sentence dropped — 1;
 *   - the class of a method dropped — 1; numbers taken from line numbers — 8.
 *
 * Not red under any of them, and not meant to be: the check that the table
 * names every shipped program, and the three rows with no candidate at all —
 * those guard 2.8 and the table, not this file.
 */

const FILES = corpusFiles();
const read = (name: string) => readFileSync(pinnedExamplePath(name), 'utf8');

const LEGACY = 'ZLEGACY_ORDER_FULFILLMENT_AUDIT_1000LOC.abap';
const PO = 'Z_MM_PO_APPROVAL.abap';

/** The rule that holds the 2.8 candidate standing at this line. */
function ruleAt(set: BusinessRuleSet, line: number, subject?: string): BusinessRule | undefined {
  return set.rules.find((r) => r.parameters.some(
    (p) => p.lineStart === line && (subject === undefined || p.subject === subject),
  ));
}

/** A one-FORM program, performed from START-OF-SELECTION. The body starts at line 6. */
function program(body: string): string {
  return `REPORT ztest.\nSTART-OF-SELECTION.\n  PERFORM check_it.\n\nFORM check_it.\n${body}\nENDFORM.\n`;
}

/* ================================================================== *
 * The eight programs this product ships
 * ================================================================== */

type Pinned = [
  file: string,
  candidates: number,
  rules: number,
  byType: { rule: number; control: number },
  withProcessElement: number,
  without: Partial<Record<NoProcessElementReason, number>>,
  /** 3.9.0: numbers left unused, because their constant is part of another rule now; and constants in no rule at all. */
  folded?: { ids: string[]; inNoRule?: string[] },
];

// Engine 3.9.1: the test in front of a fixed value decides it ("no material master": the finding), and each arm of an
// IF … ELSEIF with a value of its own is a rule (blocked customers and export customers are two decisions). Every rule
// of 3.9.0 keeps its number.
const PINNED_391: Pinned[] = [
  // + the two reads that find nothing (L268, L327); 'BLOCKED' / 'EXPORT' (L357, L359) and 'WARN' / 'ERROR' (L638, L640) apart.
  [LEGACY, 145, 36, { rule: 31, control: 5 }, 25, { unreached: 4, 'technical-helper': 2, 'not-in-skeleton': 5 },
    { ids: ['BR-002'], inNoRule: ['C_DEFAULT_WERKS'] }],
  ['Z_BUSINESS_PARTNER_SYNC.txt', 1, 1, { rule: 1, control: 0 }, 1, {}],
  ['Z_EMPLOYEE_EXPENSE_VAL.txt', 2, 2, { rule: 2, control: 0 }, 2, {}],
  ['Z_INVOICE_EXTRACTOR.txt', 1, 1, { rule: 1, control: 0 }, 1, {}],
  ['Z_MATERIAL_STOCK_CALC.txt', 4, 4, { rule: 4, control: 0 }, 4, {}],
  // + the emergency mark (2 days, group E01), the rating without an entry (50), the limit not kept, the missing
  // department head ('PURCH_LEAD').
  [PO, 39, 30, { rule: 24, control: 6 }, 15, { unreached: 13, 'not-in-skeleton': 2 }],
  ['Z_ORDER_INTEGRITY_CHECK.txt', 1, 1, { rule: 1, control: 0 }, 0, { unreached: 1 }],
  ['Z_SALES_ORDER_CREATOR.txt', 0, 0, { rule: 0, control: 0 }, 0, {}],
  // + no entry in the rule table: class C.
  ['Z_SD_DELIVERY_PRIORITY.abap', 8, 6, { rule: 4, control: 2 }, 1, { 'not-in-skeleton': 5 }],
  // + no valid rate card entry (L252); 'G' / 'TO' and 'CCM' / 'L' apart. BR-023 was the test run mark that only writes
  // a line on the list: it shows, it decides nothing.
  ['Z_SD_FREIGHT_RATE_CHECK.abap', 41, 21, { rule: 18, control: 3 }, 20, { 'not-in-skeleton': 1 },
    { ids: ['BR-004', 'BR-005', 'BR-006', 'BR-007', 'BR-023'], inNoRule: ['P_TEST'] }],
];

// Engine 3.9.2: the record a program asks its own tables for decides, and so does the period of an own setting. Every rule
// of 3.9.1 keeps its number.
const PINNED: Pinned[] = PINNED_391.map((row): Pinned => {
  // + a supplier on the block list (L231), no budget kept for the cost center (L342), no notification set up (L501).
  if (row[0] === PO) return [PO, 42, 33, { rule: 25, control: 8 }, 15, { unreached: 14, 'not-in-skeleton': 4 }];
  // + the rate card entry valid today (L247).
  if (row[0] === 'Z_SD_FREIGHT_RATE_CHECK.abap') return [row[0], 42, 22, { rule: 19, control: 3 }, 21, { 'not-in-skeleton': 1 }, row[6]];
  return row;
});

// Engine 3.9.5 (ADR-157): a read and the question directly behind it are one rule. In the rate card (L247, L252) the period of
// the entry and "no valid entry" were two; the rule has the element of the read and the number of
// the question, and the number of the period, the last one, is not used.
const PINNED_395: Pinned[] = PINNED.map((row): Pinned =>
  row[0] === 'Z_SD_FREIGHT_RATE_CHECK.abap' ? [row[0], 42, 21, { rule: 18, control: 3 }, 21, {}, row[6]] : row);

// Engine 3.9.0 (ADR-151): a condition without a fixed number is a rule too (`lv_total > p_limit`), and so is a WHERE
// that says which records are processed. The rules of 3.8.0 are pinned beside it, in PINNED_380.
const PINNED_390: Pinned[] = [
  // 143 candidates: the 121 of 3.8.0 and 22 conditions without a fixed number. `c_default_werks` is the default of a
  // selection field: neither a rule nor "declared, not used", so its number stays free and its candidate is in no rule.
  [LEGACY, 143, 32, { rule: 27, control: 5 }, 23, { unreached: 4, 'technical-helper': 1, 'not-in-skeleton': 4 },
    { ids: ['BR-002'], inNoRule: ['C_DEFAULT_WERKS'] }],
  ['Z_BUSINESS_PARTNER_SYNC.txt', 1, 1, { rule: 1, control: 0 }, 1, {}],
  ['Z_EMPLOYEE_EXPENSE_VAL.txt', 2, 2, { rule: 2, control: 0 }, 2, {}],
  ['Z_INVOICE_EXTRACTOR.txt', 1, 1, { rule: 1, control: 0 }, 1, {}],
  ['Z_MATERIAL_STOCK_CALC.txt', 4, 4, { rule: 4, control: 0 }, 4, {}],
  // The three constants nobody tests in an IF stand in a WHERE: they are read, not only declared.
  [PO, 34, 26, { rule: 20, control: 6 }, 14, { unreached: 11, 'not-in-skeleton': 1 }],
  ['Z_ORDER_INTEGRITY_CHECK.txt', 1, 1, { rule: 1, control: 0 }, 0, { unreached: 1 }],
  ['Z_SALES_ORDER_CREATOR.txt', 0, 0, { rule: 0, control: 0 }, 0, {}],
  ['Z_SD_DELIVERY_PRIORITY.abap', 7, 5, { rule: 4, control: 1 }, 1, { 'not-in-skeleton': 4 }],
  // The four constants of the rate card reach a condition through a field (`lv_charge < ls_rate-min_charge`) and
  // belong to that rule.
  ['Z_SD_FREIGHT_RATE_CHECK.abap', 40, 19, { rule: 17, control: 2 }, 19, {}, { ids: ['BR-004', 'BR-005', 'BR-006', 'BR-007'] }],
];

const PINNED_380: Pinned[] = [
  // 121 candidates: 98 of them sit in fourteen copied FORMs, and a constant with
  // its readers, a value list and a repeated test are one rule each. Since
  // 3.0.7 the two arms of its three-arm CASE on the order action are a rule each.
  [LEGACY, 121, 17, { rule: 17, control: 0 }, 11, { 'declaration-only': 1, unreached: 4, 'technical-helper': 1 }],
  ['Z_BUSINESS_PARTNER_SYNC.txt', 0, 0, { rule: 0, control: 0 }, 0, {}],
  ['Z_EMPLOYEE_EXPENSE_VAL.txt', 1, 1, { rule: 1, control: 0 }, 1, {}],
  ['Z_INVOICE_EXTRACTOR.txt', 0, 0, { rule: 0, control: 0 }, 0, {}],
  // 3.0.7: a CASE with more than two arms gives one rule per arm.
  ['Z_MATERIAL_STOCK_CALC.txt', 3, 3, { rule: 3, control: 0 }, 3, {}],
  [PO, 14, 12, { rule: 11, control: 1 }, 6, { 'declaration-only': 3, unreached: 3 }],
  ['Z_ORDER_INTEGRITY_CHECK.txt', 1, 1, { rule: 1, control: 0 }, 0, { 'not-in-skeleton': 1 }],
  ['Z_SALES_ORDER_CREATOR.txt', 0, 0, { rule: 0, control: 0 }, 0, {}],
  // 3.0.19: the key-user example. Its rules stand in the BAdI methods, which the skeleton does not draw; what the
  // engine reads of them as key-user custom logic is pinned in tests/key-user-3019.spec.ts.
  // 19.10.2026: the BAdI trimmed to the 20-statement custom-logic rule (A by customer group or value in one
  // condition, the "class A below 1000" check removed) — 5 candidates became 3.
  ['Z_SD_DELIVERY_PRIORITY.abap', 3, 1, { rule: 1, control: 0 }, 0, { 'not-in-skeleton': 1 }],
  // 3.0.15: the freight charge check. Four of its rules are constants of the
  // rate card (volume factor, fuel, express, dangerous goods) and have no
  // element of their own; the foreign-currency test guards the comparison.
  ['Z_SD_FREIGHT_RATE_CHECK.abap', 30, 14, { rule: 13, control: 1 }, 10, { 'declaration-only': 4 }],
];

/** What the reader finds from 3.9.0: the candidates of 2.8 and the conditions without a fixed number. */
function candidatesSince390(source: string, engine: string) {
  const facts = buildProcessFacts(source);
  return readBusinessRulesFrom(facts.statements, facts.structure, facts.control, engine, parsedSourceOf(source)).candidates;
}

test.describe('the programs this product ships', () => {
  test('the pinned table covers every shipped program', () => {
    expect(PINNED.map(([file]) => file).sort()).toEqual(FILES);
    expect(PINNED_395.map(([file]) => file).sort()).toEqual(FILES);
    expect(PINNED_391.map(([file]) => file).sort()).toEqual(FILES);
    expect(PINNED_390.map(([file]) => file).sort()).toEqual(FILES);
    expect(PINNED_380.map(([file]) => file).sort()).toEqual(FILES);
  });

  for (const [engine, table] of [['3.9.5', PINNED_395], ['3.9.4', PINNED], ['3.9.1', PINNED_391], ['3.9.0', PINNED_390], ['3.8.0', PINNED_380]] as const) {
    for (const [file, candidates, rules, byType, withElement, without, folded] of table) {
      test(`${file} — ${candidates} candidates become ${rules} rules (engine ${engine})`, () => {
        const set = deriveBusinessRules(read(file), engine);
        const read28 = engine === '3.8.0' ? readBusinessRules(read(file)).candidates : candidatesSince390(read(file), engine);
        expect(read28, '2.8 moved underneath').toHaveLength(candidates);
        expect(set.counts.candidates).toBe(candidates);
        expect(set.counts.rules).toBe(rules);
        expect(set.rules).toHaveLength(rules);
        expect(set.counts.byType).toEqual(byType);
        expect(set.counts.withProcessElement).toBe(withElement);
        expect(set.counts.withoutProcessElement).toEqual({
          'declaration-only': 0, unreached: 0, 'technical-helper': 0, 'not-in-skeleton': 0, ...without,
        });
        // Every candidate lands in exactly one rule — none dropped, none twice — but the ones named in the table.
        const ids = set.rules.flatMap((r) => r.parameters.map((p) => p.candidateId)).sort();
        expect(new Set(ids).size, 'a candidate stands in two rules').toBe(ids.length);
        const left = read28.filter((c) => !ids.includes(c.id));
        expect(left.map((c) => (c.subject ?? '').toUpperCase())).toEqual(folded?.inNoRule ?? []);
        expect(ids).toEqual(read28.filter((c) => !left.includes(c)).map((c) => c.id).sort());
        // Numbers without a gap, but the ones named in the table.
        const unused = folded?.ids ?? [];
        expect(set.rules.map((r) => r.id)).toEqual(
          Array.from({ length: rules + unused.length }, (_, i) => `BR-${String(i + 1).padStart(3, '0')}`)
            .filter((id) => !unused.includes(id)),
        );
      });
    }
  }

  // The eight programs until 3.0.15 gave 140 candidates, 34 rules, one control and 21 rules with an element;
  // the freight charge check adds 30, 14, one and 10; the key-user example of 3.0.19 adds 3, 1, none and none.
  // 3.9.0 adds the conditions without a fixed number: 60 candidates and 41 rules, 14 controls in all.
  // 3.9.1 adds the tests in front of a fixed value (9 candidates) and one rule per arm: 11 rules more, one no longer.
  // 3.9.2 adds three records the PO demo asks its own tables for and the period of the rate card.
  // 3.9.5 tells that period and its missing entry in one rule.
  test('all ten together: 246 candidates, 105 rules, 18 controls', () => {
    const sumOf = (engine: string | undefined, pick: (s: BusinessRuleSet) => number) =>
      FILES.map((file) => deriveBusinessRules(read(file), engine)).reduce((n, s) => n + pick(s), 0);
    const totals = (engine?: string) => [
      sumOf(engine, (s) => s.counts.candidates), sumOf(engine, (s) => s.counts.rules),
      sumOf(engine, (s) => s.counts.byType.control), sumOf(engine, (s) => s.counts.withProcessElement),
    ];
    expect(totals('3.9.5')).toEqual([246, 105, 18, 70]);
    expect(totals('3.9.4')).toEqual([246, 106, 18, 70]);
    expect(totals('3.9.1')).toEqual([242, 102, 16, 69]);
    expect(totals('3.9.0')).toEqual([233, 91, 14, 65]);
    expect(totals('3.8.0')).toEqual([173, 49, 2, 31]);
  });

  // An answer is stored against `BR-nnn`. The rules 3.9.1 set apart (one per arm) had drawn their numbers last, and 3.9.2
  // gave the first of those numbers to its new rules until 30.12.2026.
  for (const engine of ['3.9.4', '3.9.5']) test(`a rule of 3.9.1 keeps its number in ${engine}, also one it set apart; the new rules come after all of them`, () => {
    const conditionsOf = (r: BusinessRule) => r.parameters.filter((p) => p.origin !== 'constant').map((p) => `${p.lineStart} ${p.conditionText}`);
    let apart = 0;
    for (const file of FILES) {
      const source = readFileSync(examplePath(file), 'utf8');
      const before = new Map(deriveBusinessRules(source, '3.9.1').rules.map((r) => [r.id, r]));
      const last = [...before.keys()].sort().at(-1) ?? 'BR-000';
      for (const rule of deriveBusinessRules(source, engine).rules) {
        const held = before.get(rule.id);
        if (!held) { expect(rule.id > last, `${file} ${rule.id} ${rule.label}`).toBe(true); apart += 1; continue; }
        // 3.9.5: the question of a rule can have its read beside it now; what the rule asked it still asks.
        const joined = engine === '3.9.5' && held.parameters.every((p) => p.origin === 'if') && rule.parameters.some((p) => p.origin === 'where');
        expect(conditionsOf(joined ? { ...rule, parameters: rule.parameters.filter((p) => p.origin !== 'where') } : rule), `${file} ${rule.id} was ${held.label}`).toEqual(conditionsOf(held));
      }
    }
    expect(apart, 'no program has a new rule: the test would hold nothing').toBeGreaterThan(engine === '3.9.5' ? 2 : 3); // 3.9.5: the fourth, the period of the rate card, stands with its question
  });

  test('every sentence has an anchor, and every anchor quotes its lines verbatim', () => {
    for (const file of FILES) {
      const source = read(file);
      const lines = source.split(/\r?\n/);
      for (const rule of deriveBusinessRules(source).rules) {
        expect(rule.sentences.length, `${file} ${rule.id} has no text`).toBeGreaterThan(0);
        expect(rule.text).toBe(rule.sentences.map((s) => s.text).join(' '));
        const anchors = [...rule.sentences.flatMap((s) => s.anchors), ...rule.typeBasis.flatMap((b) => b.anchors)];
        for (const sentence of rule.sentences) {
          expect(sentence.anchors.length, `${file} ${rule.id}: "${sentence.text}" has no anchor`).toBeGreaterThan(0);
          expect(sentence.text).toBe(sentence.parts.map((p) => p.value).join(''));
        }
        for (const anchor of anchors) {
          expect(anchor.lineStart).toBeGreaterThan(0);
          expect(anchor.lineEnd).toBeGreaterThanOrEqual(anchor.lineStart);
          expect(anchor.lineEnd).toBeLessThanOrEqual(lines.length);
          expect(anchor.quote, `${file} ${rule.id} L${anchor.lineStart}`).toBe(
            lines.slice(anchor.lineStart - 1, anchor.lineEnd).map((l) => l.trim()).join('\n'),
          );
          expect(anchor.quote.length, `${file} ${rule.id} quotes an empty line`).toBeGreaterThan(0);
        }
        // Set exactly when there is no element, never both, never neither.
        expect(Boolean(rule.withoutProcessElement)).toBe(rule.processElements.length === 0);
      }
    }
  });

  test('nothing is invented: code is a token of the source, and no text names a currency', () => {
    for (const file of FILES) {
      const flat = read(file).replace(/\s+/g, ' ').toLowerCase();
      for (const rule of deriveBusinessRules(read(file)).rules) {
        for (const part of rule.sentences.flatMap((s) => s.parts)) {
          if (part.kind === 'code') {
            expect(flat, `${file} ${rule.id}: "${part.value}" is not in the source`).toContain(part.value.toLowerCase());
          } else {
            expect(part.value, `${file} ${rule.id} names a currency`).not.toMatch(/\b(EUR|USD|GBP|CHF)\b|€|\$/);
          }
        }
        expect(rule.property).toBe('hard-coded');
        for (const source of rule.sources) expect(source.include).toBeNull();
      }
    }
  });

  test('the same source gives the same numbers; a blank line moves anchors, not numbers', () => {
    const lf = read(LEGACY).replace(/\r\n/g, '\n');
    const once = deriveBusinessRules(lf);
    expect(deriveBusinessRules(lf)).toEqual(once);
    expect(deriveBusinessRules(lf.replace(/\n/g, '\r\n')), 'line endings are not content').toEqual(once);

    const shifted = deriveBusinessRules(`\n${lf}`);
    expect(shifted.rules.map((r) => `${r.id} ${r.label}`)).toEqual(once.rules.map((r) => `${r.id} ${r.label}`));
    expect(shifted.rules.map((r) => r.sentences[0].anchors[0].lineStart))
      .toEqual(once.rules.map((r) => r.sentences[0].anchors[0].lineStart + 1));
  });
});

/* ================================================================== *
 * The rule the step is measured by
 * ================================================================== */

test.describe('the price tolerance agreed with purchasing', () => {
  test(`${PO}:412 — lv_dev_pct > 5 is BR-009, a control, on the gateway of its IF`, () => {
    const set = deriveBusinessRules(read(PO));
    const rule = ruleAt(set, 412);

    expect(rule?.id).toBe('BR-009');
    expect(rule?.label).toBe('lv_dev_pct > 5');
    expect(rule?.parameters.map((p) => `${p.subject} ${p.operator} ${p.literal} ${p.ruleClass}`))
      .toEqual(['lv_dev_pct > 5 toleranz']);
    expect(rule?.sources).toEqual([{
      program: 'Z_MM_PO_APPROVAL', include: null, routine: 'CHECK_PRICE', routineKind: 'form', className: null,
    }]);

    // A control, and the reason is a line: the branch ends the routine.
    expect(rule?.type).toBe('control');
    expect(rule?.typeBasis).toEqual([
      { basis: 'ends-flow', anchors: [{ lineStart: 414, lineEnd: 414, quote: 'RETURN.' }] },
    ]);

    expect(rule?.sentences.map((s) => [s.key, s.text, s.anchors.map((a) => a.quote)])).toEqual([
      ['condition-if', 'In CHECK_PRICE, the code tests lv_dev_pct > 5.', ['IF lv_dev_pct > 5.']],
      ['branch-body', 'If it holds, the code of this branch runs.', ['PERFORM hold_for_buyer.\nRETURN.']],
      ['ends-flow', 'If the test holds, the code leaves CHECK_PRICE here.', ['RETURN.']],
    ]);

    // The gateway the skeleton draws from the same IF — the one 2.1 numbers
    // BR-031. That number is a *branch* number and collides with the rule
    // numbers of DESIGN.md §3; the rule links by node id so the two never meet.
    const skeleton = buildProcessSkeleton(read(PO));
    const gateway = skeleton.nodes.find((n) => n.kind === 'gateway' && n.detail?.branchId === 'BR-031');
    expect(gateway?.anchor?.lineStart).toBe(412);
    expect(rule?.processElements.map((e) => `${e.nodeId} ${e.kind} ${e.relation} ${e.label}`)).toEqual([
      `${gateway?.id} gateway condition IF lv_dev_pct > 5`,
      'nd-263-0 write branch HOLD_FOR_BUYER',
    ]);
    expect(gateway?.id).toBe('nd-262-0');
    expect(rulesForElement(set, 'nd-262-0').map((r) => r.id)).toEqual(['BR-009']);
  });
});

/* ================================================================== *
 * One rule, several places
 * ================================================================== */

test.describe('candidates that are one rule become one rule', () => {
  test(`${LEGACY}:307 — three countries are one rule, not three`, () => {
    const set = deriveBusinessRules(read(LEGACY));
    const rules = set.rules.filter((r) => r.parameters.some((p) => p.lineStart === 307));

    expect(rules).toHaveLength(1);
    const [countries] = rules;
    expect(countries.parameters.map((p) => p.values[0])).toEqual(['DE', 'AT', 'CH']);
    expect(countries.classes).toEqual(['ausnahmeliste']);
    expect(countries.sentences[0].anchors.map((a) => a.quote)).toEqual([
      "ELSEIF cs_customer-land1 <> 'DE' AND cs_customer-land1 <> 'AT' AND cs_customer-land1 <> 'CH'.",
    ]);
    expect(countries.processElements.map((e) => `${e.kind} ${e.relation} L${e.lineStart}`))
      .toEqual(['gateway condition L304']);
    expect(countries.sources.map((s) => s.routine)).toEqual(['DERIVE_CUSTOMER_RISK']);
  });

  test('a CASE with three values and WHEN OTHERS is one rule per valued arm, each with the selector and its WHEN anchored', () => {
    // Roadmap 3.0.7 (MM case review): three arms are three
    // decisions, not one rule whose values all "run" the first arm's step.
    const rules = deriveBusinessRules(read('Z_MATERIAL_STOCK_CALC.txt')).rules;
    expect(rules.map((r) => r.label)).toEqual([
      "CASE gs_stock-mtart: 'ROH'", "CASE gs_stock-mtart: 'HALB'", "CASE gs_stock-mtart: 'FERT'",
      // 3.9.0: which stock the program reads at all, numbered after the arms.
      'm~matnr IN s_matnr AND c~werks IN s_werks AND d~labst > 0',
    ]);
    expect(rules[0].sentences[0].text)
      .toBe("In CALCULATE_VALUATIONS, CASE gs_stock-mtart has 4 branches; this one is for 'ROH'.");
    expect(rules.map((r) => r.sentences[0].anchors.map((a) => a.lineStart))).toEqual([[57, 58], [57, 60], [57, 62], [39]]);
  });

  test('a CASE with two arms is one rule per arm from 3.9.1, one rule before', () => {
    const source = program([
      '  CASE lv_kind.', "    WHEN 'A'.", "      lv_x = 'X'.", "    WHEN 'B'.", "      lv_x = 'Y'.", '  ENDCASE.',
    ].join('\n'));
    const labels = (engine?: string) => deriveBusinessRules(source, engine).rules.map((r) => r.label);
    // Two values, two outcomes: two decisions, as with three arms.
    expect(labels()).toEqual(["CASE lv_kind: 'A'", "CASE lv_kind: 'B'"]);
    expect(labels('3.9.0')).toEqual(["CASE lv_kind: 'A', 'B'"]);
  });

  test('a constant and the two conditions that read it are one rule — two thresholds stay two', () => {
    const set = deriveBusinessRules(read(LEGACY));
    const critical = ruleAt(set, 22);
    expect(critical?.parameters.map((p) => p.lineStart)).toEqual([22, 388, 424]);
    expect(critical?.sentences.map((s) => s.key)).toEqual(['declaration', 'condition-if', 'branch-body', 'repeated']);
    expect(critical?.sentences[0].text).toBe('c_critical_score is declared as a constant of type i with the value 80.');
    expect(critical?.sentences[3].text).toBe('The same test stands in 2 places, in CALCULATE_RISK_SCORES and DECIDE_ACTIONS.');
    // Engine 3.1.0 (87415241): the arm of L424 only sets `<fs_order>-action`, which the CASE of L437 reads, so it is
    // a step of that decision (L425) and an element of the rule. A run signed before 3.1.0 keeps the two gateways.
    expect(critical?.processElements.map((e) => `${e.kind} L${e.lineStart}`)).toEqual(['gateway L388', 'gateway L424', 'task L425']);
    expect(ruleAt(deriveBusinessRules(read(LEGACY), '3.0.23'), 22)?.processElements.map((e) => `${e.kind} L${e.lineStart}`))
      .toEqual(['gateway L388', 'gateway L424']);

    const medium = ruleAt(set, 23);
    expect(medium?.id, 'GE c_medium_score is a second number somebody decided').not.toBe(critical?.id);
    expect(medium?.parameters.map((p) => p.lineStart)).toEqual([23, 390, 427]);
  });

  test('fourteen copied routines state four rules, not ninety-eight', () => {
    const set = deriveBusinessRules(read(LEGACY));
    const inCopies = set.rules.filter((r) => r.parameters.some((p) => p.lineStart >= 691 && p.lineStart <= 990));
    expect(inCopies.map((r) => `${r.label} ${r.parameters.length}`)).toEqual([
      "is_order-auart = 'ZOR' AND is_order-vkorg = c_default_vkorg 29",
      "lv_amount GT 100000 AND is_order-waerk <> 'EUR' 28",
      "is_order-bstnk CP 'TEST*' OR is_order-bstnk CP 'DUMMY*' 28",
      "sy-subrc = 0 AND lv_ernam_001 = 'DDIC' 14",
    ]);

    // `lv_ernam_001` … `lv_ernam_014`: renumbered with the routine, one rule.
    const renamed = inCopies[3];
    const copies = renamed.sentences.find((s) => s.key === 'repeated-copies');
    expect(copies?.anchors).toHaveLength(14);
    expect(copies?.text).toMatch(/^The same test, with renamed variables, stands in 14 places, in routines the process skeleton reads as copies of one another: LEGACY_BUSINESS_RULE_001, /);
    expect(renamed.withoutProcessElement?.reason).toBe('unreached');

    // The amount keeps its caveat once, anchored at all fourteen places.
    const amount = inCopies[1].sentences.find((s) => s.key === 'currency-not-stated');
    expect(amount?.text).toBe('The code does not state the currency of the amount 100000.');
    expect(amount?.anchors).toHaveLength(14);
  });

  test('a copy with another threshold is another rule', () => {
    const copies = (second: number) => [
      'REPORT ztest.', 'START-OF-SELECTION.', '  PERFORM rule_001.', '  PERFORM rule_002.', '',
      'FORM rule_001.', '  IF lv_x_001 GT 100.', "    gs_out-flag_001 = 'A'.", '  ENDIF.', 'ENDFORM.', '',
      'FORM rule_002.', `  IF lv_x_002 GT ${second}.`, "    gs_out-flag_002 = 'A'.", '  ENDIF.', 'ENDFORM.',
    ].join('\n');

    // The skeleton reads the two routines as copies either way — digits are its
    // wildcard — so what is tested is what this step does with that.
    for (const second of [100, 200]) {
      expect(buildProcessSkeleton(copies(second)).notDrawn.clones.map((c) => c.names))
        .toEqual([['RULE_001', 'RULE_002']]);
    }

    const same = deriveBusinessRules(copies(100));
    expect(same.rules.map((r) => r.label)).toEqual(['lv_x_001 GT 100']);
    expect(same.rules[0].sentences.find((s) => s.key === 'repeated-copies')?.text).toBe(
      'The same test, with renamed variables, stands in 2 places, in routines the process skeleton reads as copies of one another: RULE_001 and RULE_002.',
    );

    const different = deriveBusinessRules(copies(200));
    expect(different.rules.map((r) => r.label)).toEqual(['lv_x_001 GT 100', 'lv_x_002 GT 200']);
  });
});

/* ================================================================== *
 * Rule or control
 * ================================================================== */

test.describe('rule or control is read off the code, not off a name', () => {
  const CASES: Array<[string, string, 'rule' | 'control', string, number]> = [
    ['an error message in the branch', "  IF gs_x-werks = '1000'.\n    MESSAGE e001(zz).\n  ENDIF.", 'control', 'ends-flow', 7],
    ['a status message in the branch', "  IF gs_x-werks = '1000'.\n    MESSAGE s001(zz).\n  ENDIF.", 'rule', 'flow-continues', 6],
    ['RETURN in the ELSE of a plain IF', "  IF gs_x-werks = '1000'.\n    gv_ok = abap_true.\n  ELSE.\n    RETURN.\n  ENDIF.", 'control', 'else-ends-flow', 9],
    ['RETURN only in a nested IF', "  IF gs_x-werks = '1000'.\n    IF gs_x-lgort IS INITIAL.\n      RETURN.\n    ENDIF.\n  ENDIF.", 'rule', 'flow-continues', 6],
    ['CHECK outside a loop', "  CHECK gs_x-werks = '1000'.\n  gv_ok = abap_true.", 'control', 'check-leaves', 6],
    ['CHECK inside a loop', "  LOOP AT gt_x INTO gs_x.\n    CHECK gs_x-werks = '1000'.\n  ENDLOOP.", 'rule', 'skips-iteration', 7],
    ['EXIT inside a loop leaves the loop, not the flow', "  LOOP AT gt_x INTO gs_x.\n    IF gs_x-werks = '1000'.\n      EXIT.\n    ENDIF.\n  ENDLOOP.", 'rule', 'flow-continues', 7],
    ['a routine called reject that ends nothing', "  IF gs_x-werks = '1000'.\n    PERFORM reject.\n  ENDIF.", 'rule', 'flow-continues', 6],
  ];

  for (const [name, body, type, basis, line] of CASES) {
    test(`${name} → ${type}`, () => {
      const set = deriveBusinessRules(program(body));
      // 3.9.0: the nested test names no fixed number and is a rule of its own, the control its RETURN makes it.
      expect(set.rules.slice(1).map((r) => [r.label, r.type, r.typeBasis.map((b) => b.basis).join()]))
        .toEqual(name === 'RETURN only in a nested IF' ? [['gs_x-lgort IS INITIAL', 'control', 'ends-flow']] : []);
      expect(deriveBusinessRules(program(body), '3.8.0').rules).toHaveLength(1);
      const [rule] = set.rules;
      expect(rule.type).toBe(type);
      expect(rule.typeBasis.map((b) => b.basis)).toEqual([basis]);
      expect(rule.typeBasis[0].anchors[0].lineStart, 'the basis points at the statement that decides').toBe(line);
    });
  }

  test('an ending branch says so in a sentence anchored at the ending statement', () => {
    const [rule] = deriveBusinessRules(program("  IF gs_x-menge > 500.\n    MESSAGE e001(zz).\n  ENDIF.")).rules;
    expect(rule.sentences.map((s) => [s.key, s.text, s.anchors[0].quote])).toEqual([
      ['condition-if', 'In CHECK_IT, the code tests gs_x-menge > 500.', 'IF gs_x-menge > 500.'],
      ['branch-body', 'If it holds, the code of this branch runs.', 'MESSAGE e001(zz).'],
      ['ends-flow', 'If the test holds, the code sends an error message here.', 'MESSAGE e001(zz).'],
      ['unit-not-stated', 'The code does not state the unit of the quantity 500.', 'IF gs_x-menge > 500.'],
    ]);
  });
});

/* ================================================================== *
 * What the code does not say
 * ================================================================== */

test.describe('what the code does not say stays unsaid', () => {
  test(`${PO}:422 — the amount keeps no currency, although the program converts to EUR`, () => {
    const rule = ruleAt(deriveBusinessRules(read(PO)), 422);
    expect(rule?.label).toBe("gv_emergency = abap_true AND gv_amount <= '50000.00'");
    expect(rule?.parameters.map((p) => p.caveat)).toEqual(['the currency of the amount']);
    const caveat = rule?.sentences.find((s) => s.key === 'currency-not-stated');
    expect(caveat?.text).toBe("The code does not state the currency of the amount '50000.00'.");
    expect(caveat?.anchors.map((a) => a.lineStart)).toEqual([422]);
  });

  test('a value compared with an expression says the field is not named', () => {
    const [rule] = deriveBusinessRules(program('  IF lo_order->amount( ) > 2500.\n    gv_ok = abap_true.\n  ENDIF.')).rules;
    expect(rule.parameters[0].subject).toBeNull();
    const sentence = rule.sentences.find((s) => s.key === 'subject-not-named');
    expect(sentence?.text).toBe('The code compares 2500 with an expression, not with a named field.');
    expect(sentence?.anchors[0].lineStart).toBe(6);
  });
});

/* ================================================================== *
 * Rules without a process element
 * ================================================================== */

test.describe('a rule tied to no process element says why', () => {
  test(`${PO}: the routines nobody reaches, and until 3.8.0 three constants nobody tests`, () => {
    // BR-001 … BR-011 keep the numbers they had before 3.0.7; the CASE arm the
    // split adds is numbered after them (`numbered` in business-rule-set.ts).
    const set = deriveBusinessRules(read(PO));
    const withoutOf = (s: BusinessRuleSet) => s.rules
      .filter((r) => r.withoutProcessElement)
      .map((r) => `${r.id} ${r.withoutProcessElement?.reason} ${r.label}`);
    // 3.9.0: the constants stand in a WHERE, so BR-002 and BR-003 have an element. The one filter that reads
    // `c_doc_type` stands in a routine nothing performs, so BR-001 is not reached.
    const since390 = [
      'BR-001 unreached k~lifnr = @gs_eban-flief AND k~bsart = @c_doc_type AND p~elikz = @space',
      "BR-007 unreached CASE gs_eban-knttp: 'K'",
      "BR-008 unreached lv_mmsta = '01' OR lv_mmsta = 'Z9'",
      "BR-012 unreached CASE gs_eban-knttp: 'F'",
      'BR-015 not-in-skeleton p_file IS NOT INITIAL',
      "BR-016 unreached kokrs = '1000' AND kostl = gs_eban-kostl AND datbi >= sy-datum",
      'BR-017 unreached gs_eban-aufnr IS INITIAL',
      'BR-018 unreached cv_date < gs_eban-lfdat',
      "BR-019 unreached k~lifnr = @gs_eban-flief AND k~bstyp = 'K' AND k~kdatb <= @sy-datum AND k~kdate >= @sy-datum AND p~matnr = @gs_eban-matnr",
      'BR-020 unreached lv_used + gv_amount > lv_budget',
      'BR-021 unreached gs_eban-waers IS INITIAL',
      'BR-022 unreached gs_eban-peinh = 0',
    ];
    expect(withoutOf(deriveBusinessRules(read(PO), '3.9.0'))).toEqual(since390);
    // 3.9.1: a mark or a missing entry in front of a fixed value (2 days, 50 points, 'PURCH_LEAD') is a rule too.
    const since391 = [
      ...since390,
      'BR-027 unreached gv_emergency = abap_true',
      'BR-028 unreached sy-subrc = 0',
      'BR-030 not-in-skeleton sy-subrc <> 0',
    ];
    expect(withoutOf(deriveBusinessRules(read(PO), '3.9.1'))).toEqual(since391);
    // 3.9.2: on the block list, no budget kept, no notification set up — answers of the company's own tables.
    expect(withoutOf(set)).toEqual([
      ...since391,
      'BR-031 not-in-skeleton sy-subrc = 0',
      'BR-032 unreached sy-subrc <> 0',
      'BR-033 not-in-skeleton sy-subrc = 0',
    ]);
    expect(withoutOf(deriveBusinessRules(read(PO), '3.8.0'))).toEqual([
      "BR-001 declaration-only c_doc_type VALUE 'NB'",
      "BR-002 declaration-only c_release_group VALUE 'ZE'",
      "BR-003 declaration-only c_purch_org VALUE '1000'",
      "BR-007 unreached CASE gs_eban-knttp: 'K'",
      "BR-008 unreached lv_mmsta = '01' OR lv_mmsta = 'Z9'",
      "BR-012 unreached CASE gs_eban-knttp: 'F'",
    ]);
    expect(ruleAt(set, 314)?.withoutProcessElement?.detail)
      .toBe('CHECK_MATERIAL_STATUS is not reached from any event block in this source, so the process skeleton does not draw it.');
  });

  test(`${LEGACY}:638 — a log level in a technical helper`, () => {
    const at = (line: number, engine?: string) => ruleAt(deriveBusinessRules(read(LEGACY), engine), line);
    // 3.9.1: each level is a rule of its own; both stand in the helper.
    for (const [line, level] of [[638, 'WARN'], [640, 'ERROR']] as const) {
      expect(at(line)?.withoutProcessElement?.reason).toBe('technical-helper');
      expect(at(line)?.parameters.map((p) => p.values[0])).toEqual([level]);
    }
    expect(at(638, '3.9.0')?.withoutProcessElement?.reason).toBe('technical-helper');
    expect(at(638, '3.9.0')?.parameters.map((p) => p.values[0])).toEqual(['WARN', 'ERROR']);
  });

  test('Z_ORDER_INTEGRITY_CHECK.txt:48 — a method, which the skeleton does not draw', () => {
    // 3.9.0 says why: nothing in the report creates an object of the local class, so no run comes to the method.
    expect(deriveBusinessRules(read('Z_ORDER_INTEGRITY_CHECK.txt'), '3.8.0').rules[0].withoutProcessElement?.reason).toBe('not-in-skeleton');
    const [rule] = deriveBusinessRules(read('Z_ORDER_INTEGRITY_CHECK.txt')).rules;
    expect(rule.withoutProcessElement?.reason).toBe('unreached');
    expect(rule.sources).toEqual([{
      program: 'Z_ORDER_INTEGRITY_CHECK',
      include: null,
      routine: 'CALCULATE_TAX',
      routineKind: 'method',
      className: 'LCL_CREDIT_NOTE_DOCUMENT',
    }]);
  });
});

test('a WHEN arm naming a constant reads the constant, which is then not declaration-only (QA full review b64e0d3ad7c1)', () => {
  const source = [
    'REPORT z.',
    "CONSTANTS c_approved TYPE c VALUE 'A'.",
    'DATA status TYPE c.',
    'START-OF-SELECTION.',
    '  CASE status.',
    '    WHEN c_approved.',
    "      WRITE 'ok'.",
    '    WHEN OTHERS.',
    "      WRITE 'no'.",
    '  ENDCASE.',
  ].join('\n');
  const when = readBusinessRules(source).candidates.filter((c) => c.origin === 'when');
  expect(when.map((c) => [c.subject, c.values, c.viaConstant?.name])).toEqual([['status', ['A'], 'c_approved']]);
  const set = deriveBusinessRules(source);
  expect(set.rules.map((rule) => rule.withoutProcessElement?.reason ?? null)).not.toContain('declaration-only');
  expect(set.rules.some((rule) => rule.processElements.length > 0)).toBe(true);
});
