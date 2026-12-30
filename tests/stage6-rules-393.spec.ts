import { test, expect } from '@playwright/test';
import { readBusinessView } from '../lib/analyze-business-view';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { deriveBusinessRules, type BusinessRule } from '../lib/abap/business-rule-set';
import { deriveEngineCasesFor } from '../lib/engine-case-provenance';
import { deliveryFactsOf, ruleFactsFromSource, scoreFactsOf } from '../lib/delivery-facts';
import { finishDeliveryPackage } from '../lib/delivery-package';
import { behaviourTested, ruleRegisterFromSource } from '../lib/rule-register';
import { unchargedFindings, unchargedRows } from '../lib/run-readings';
import { readEngineFacts, planUnits } from '../lib/transformation/unit-plan';
import { buildRapScaffold } from '../lib/transformation';
import { traceMarkdown, traceOf } from '../lib/transformation/trace';
import type { HandoverProject } from '../lib/handover';

/**
 * Release 3.9.3: decisions that stand in an expression, an ASSERT or a table expression are rules with a computed case,
 * each decision is a rule of its own, every rule names the unit that carries its lines, and the decision record lists each
 * finding that costs no points. A run of 3.9.2 keeps the reading it was signed with. Server-free.
 */

const OLD = '3.9.2';
const NEW = '3.9.3';

const SHIP = `REPORT z_ship.
CONSTANTS: gc_limit TYPE p DECIMALS 2 VALUE '25.00',
           gc_factor TYPE p DECIMALS 2 VALUE '1.25'.
TYPES: BEGIN OF ty_ship,
         vkorg  TYPE vkorg,
         vbeln  TYPE vbeln,
         weight TYPE p LENGTH 8 DECIMALS 2,
         mode   TYPE c LENGTH 2,
         score  TYPE p LENGTH 8 DECIMALS 2,
         state  TYPE c LENGTH 1,
         zone   TYPE c LENGTH 2,
       END OF ty_ship.
DATA gt_ship TYPE STANDARD TABLE OF ty_ship.
DATA gs_ship TYPE ty_ship.
PARAMETERS p_vbeln TYPE vbeln.
PARAMETERS p_wmax TYPE p LENGTH 8 DECIMALS 2.

AT SELECTION-SCREEN.
  IF p_wmax > 500.
    MESSAGE 'Too heavy' TYPE 'E'.
  ENDIF.

START-OF-SELECTION.
  DATA(lv_ok) = COND abap_bool( WHEN p_wmax <= gc_limit THEN abap_true ELSE abap_false ).
  PERFORM read_ships.
  PERFORM rate_ships.
  PERFORM pick_one.

FORM read_ships.
  SELECT vkorg vbeln FROM likp INTO CORRESPONDING FIELDS OF TABLE gt_ship WHERE vbeln = p_vbeln.
  LOOP AT gt_ship INTO gs_ship.
    gs_ship = VALUE #( BASE gs_ship
      score = COND #( WHEN gs_ship-mode = 'AI' THEN gc_factor
                      WHEN gs_ship-mode = 'SE' THEN '0.80'
                      ELSE 1 )
      zone  = SWITCH #( gs_ship-vkorg WHEN '1000' THEN 'EU' ELSE 'XX' ) ).
    MODIFY gt_ship FROM gs_ship.
  ENDLOOP.
ENDFORM.

FORM rate_ships.
  LOOP AT gt_ship INTO gs_ship.
    ASSERT gs_ship-score > 0.
    ASSERT ID zship CONDITION gs_ship-weight < 9000.
    CALL METHOD zcl_log=>write( iv_flag = xsdbool( gs_ship-weight > 2000 ) ).
  ENDLOOP.
ENDFORM.

FORM pick_one.
  ASSIGN gt_ship[ vkorg = '1000' vbeln = p_vbeln ] TO FIELD-SYMBOL(<ls>).
  DATA(ls_two) = VALUE #( gt_ship[ zone = 'EU' ] OPTIONAL ).
  DATA(ls_three) = gt_ship[ state = 'E' ].
  DATA(ls_four) = gt_ship[ vbeln = p_vbeln ].
ENDFORM.
`;

/** Two decisions ask the same question about different things; a third has arms on different fields. */
const SAME_TEST = `REPORT z_same.
CONSTANTS gc_tol TYPE p DECIMALS 2 VALUE '5.00'.
CONSTANTS gc_usd TYPE p DECIMALS 2 VALUE '0.92'.
DATA: BEGIN OF gs_i, waers TYPE waers, rate TYPE p DECIMALS 5, tol TYPE p DECIMALS 2, END OF gs_i.
START-OF-SELECTION.
  gs_i-tol = COND #( WHEN gs_i-waers = 'EUR' THEN gc_tol ELSE 0 ).
  gs_i-rate = COND #( WHEN gs_i-waers = 'EUR' THEN 1 WHEN gs_i-waers = 'USD' THEN gc_usd ELSE '0.50' ).
  gs_i-tol = COND #( WHEN gs_i-rate > 3 THEN 7 WHEN gs_i-waers = 'CHF' THEN 2 ELSE 1 ).
  WRITE gs_i-tol.
`;

const lineOf = (source: string, text: string) => source.split('\n').findIndex((l) => l.includes(text)) + 1;
const rulesAt = (source: string, line: number, version = NEW): BusinessRule[] =>
  deriveBusinessRules(source, version).rules.filter((r) => r.parameters.some((p) => p.lineStart === line && p.origin !== 'constant'));
const derive = (source: string, version = NEW) => deriveEngineCasesFor(source, deriveBusinessRules(source, version).rules, version)!;
/** What the cases of one rule say, as "input => expected". */
const examplesOf = (source: string, ruleId: string) =>
  derive(source).cases.filter((c) => c.engineCase.trace.ruleId === ruleId).flatMap((c) => c.engineCase.examples.map((e) => `${e.input} => ${e.expected}`));

test.describe('conditions in expressions have a case', () => {
  test('3.9.2 gave them none, 3.9.3 leaves no rule without one', () => {
    expect(derive(SHIP, OLD).rulesWithoutCase!.some((r) => /inside an expression/.test(r.reason))).toBe(true);
    expect(derive(SHIP).rulesWithoutCase).toEqual([]);
    expect(derive(SAME_TEST).rulesWithoutCase).toEqual([]);
  });

  test('COND: every arm at its boundary, the ELSE in the last one', () => {
    const [rule] = rulesAt(SHIP, lineOf(SHIP, "gs_ship-mode = 'AI'"));
    expect(rule.text).toContain('If none of the conditions of the expression holds, gs_ship-score is 1.');
    const said = examplesOf(SHIP, rule.id);
    expect(said.join('\n')).toContain('GS_SHIP-SCORE is gc_factor (1.25)');
    expect(said.join('\n')).toContain('the expression goes on to its next condition');
    expect(said.join('\n')).toMatch(/does not hold: GS_SHIP-SCORE is 1$/m);
  });

  test('COND against a constant: below, at and above the limit', () => {
    const [rule] = rulesAt(SHIP, lineOf(SHIP, 'lv_ok'));
    expect(examplesOf(SHIP, rule.id)).toEqual([
      expect.stringMatching(/^P_WMAX = 24\.99 .*LV_OK is abap_true$/),
      expect.stringMatching(/^P_WMAX = 25\.00 .*LV_OK is abap_true$/),
      expect.stringMatching(/^P_WMAX = 25\.01 .*LV_OK is abap_false$/),
    ]);
  });

  test('SWITCH in a VALUE constructor and xsdbool as a method argument', () => {
    const [zone] = rulesAt(SHIP, lineOf(SHIP, 'SWITCH #('));
    expect(examplesOf(SHIP, zone.id).join('\n')).toMatch(/GS_SHIP-VKORG = '1000' .*GS_SHIP-ZONE is 'EU'[\s\S]*GS_SHIP-ZONE is 'XX'/);
    const [flag] = rulesAt(SHIP, lineOf(SHIP, 'xsdbool('));
    const said = examplesOf(SHIP, flag.id);
    expect(said).toHaveLength(3);
    expect(said[2]).toMatch(/GS_SHIP-WEIGHT = 2000\.01 .*the value of the expression is true/);
  });

  test('ASSERT is a control; a checkpoint group is not said to stop every run', () => {
    const at = lineOf(SHIP, 'ASSERT gs_ship-score');
    expect(rulesAt(SHIP, at, OLD)).toEqual([]);
    const [rule] = rulesAt(SHIP, at);
    expect(rule.type).toBe('control');
    expect(rule.text).toContain('the program ends with a runtime error');
    expect(examplesOf(SHIP, rule.id).filter((e) => /ASSERTION_FAILED/.test(e))).toHaveLength(2);
    const [group] = rulesAt(SHIP, at + 1);
    expect(group.type).toBe('rule');
    expect(group.text).toContain('only while the checkpoint group zship is switched on');
  });

  test('an ASSERT on sy-subrc stays technical', () => {
    const source = "REPORT z.\nDATA ls TYPE mara.\nSELECT SINGLE * FROM mara INTO ls WHERE matnr = '1'.\nASSERT sy-subrc = 0.\nWRITE ls-matnr.\n";
    expect(rulesAt(source, 4)).toEqual([]);
  });
});

test.describe('a limit held by a constant in an arm: at the limit, one step above, and its currency', () => {
  const status = (limit: string, decimals: number, first = `iv_open > ${limit}`) => `REPORT z_status.
CONSTANTS ${limit} TYPE p LENGTH 13 DECIMALS ${decimals} VALUE '10000.${'0'.repeat(decimals)}'.
CONSTANTS gc_eur TYPE waers VALUE 'EUR'.
CLASS lcl_status DEFINITION.
  PUBLIC SECTION.
    METHODS determine IMPORTING iv_open TYPE p iv_waers TYPE waers RETURNING VALUE(rv_status) TYPE char1.
ENDCLASS.
CLASS lcl_status IMPLEMENTATION.
  METHOD determine.
    rv_status = COND #( WHEN ${first} THEN 'B' WHEN iv_waers = gc_eur THEN 'R' ELSE 'P' ).
  ENDMETHOD.
ENDCLASS.
PARAMETERS p_open TYPE p LENGTH 13 DECIMALS ${decimals}.
PARAMETERS p_waers TYPE waers.
START-OF-SELECTION.
  DATA(lo) = NEW lcl_status( ).
  WRITE lo->determine( iv_open = p_open iv_waers = p_waers ).
`;
  const caseAt = (source: string, index: number) => {
    const rule = rulesAt(source, 10)[index];
    return { rule, case: derive(source).cases.find((c) => c.engineCase.trace.ruleId === rule.id)! };
  };

  test('the amount: 10000.00 does not give B, 10000.01 does; the step follows the declared decimals', () => {
    const source = status('gc_limit_eur', 2);
    expect(derive(source, OLD).rulesWithoutCase!.length).toBeGreaterThan(0);
    const { rule } = caseAt(source, 0);
    const said = examplesOf(source, rule.id);
    expect(said).toHaveLength(3);
    expect(said[1]).toMatch(/^IV_OPEN = 10000\.00 => .*does not hold: the expression goes on to its next condition$/);
    expect(said[2]).toMatch(/^IV_OPEN = 10000\.01 => .*holds: RV_STATUS is 'B'$/);
    const three = status('gc_limit_eur', 3);
    expect(examplesOf(three, caseAt(three, 0).rule.id)[2]).toMatch(/^IV_OPEN = 10000\.001 => .*RV_STATUS is 'B'$/);
  });

  test('the currency arm: EUR gives R, another one P, with the amount at its limit', () => {
    const source = status('gc_limit_eur', 2);
    const said = examplesOf(source, caseAt(source, 1).rule.id);
    expect(said[0]).toMatch(/^IV_WAERS = 'EUR', IV_OPEN = 10000\.00 => .*RV_STATUS is 'R'$/);
    expect(said[1]).toMatch(/^IV_WAERS = 'XXX', IV_OPEN = 10000\.00 => .*RV_STATUS is 'P'$/);
  });

  test('the currency: by the name, by the same condition, or not stated', () => {
    const named = caseAt(status('gc_limit_eur', 2), 0);
    expect(named.case.name).toContain('(currency: EUR)');
    expect(named.case.description).toContain('Currency: EUR, said only by the name gc_limit_eur.');
    expect(named.rule.text).toContain("Only the name gc_limit_eur says that the amount '10000.00' is in EUR.");
    const asked = caseAt(status('gc_limit', 2, 'iv_open > gc_limit AND iv_waers = gc_eur'), 0);
    expect(asked.case.name).toContain('(currency: EUR)');
    expect(asked.rule.text).not.toContain('does not state the currency');
    // EUR of a later arm says nothing about the limit; neither does an OR.
    for (const source of [status('gc_limit', 2), status('gc_limit', 2, 'iv_open > gc_limit OR iv_waers = gc_eur')]) {
      const open = caseAt(source, 0);
      expect(open.case.name).toContain('(currency not stated in the code)');
      expect(open.rule.text).toContain("The code does not state the currency of the amount '10000.00'.");
    }
  });

  test('it stands in the register, in the limits of the Business view and in the ABAP Unit class', () => {
    const source = status('gc_limit_eur', 2);
    const { rule, case: made } = caseAt(source, 0);
    const register = ruleRegisterFromSource(source, undefined, NEW);
    if (register.state !== 'read') throw new Error(register.state);
    expect(register.rows.map((r) => r.id)).toContain(rule.id);
    expect(readBusinessView({ source, engineVersion: OLD }).limits).toEqual([]);
    expect(readBusinessView({ source, engineVersion: NEW }).limits).toEqual([expect.objectContaining({ value: '10,000', lines: [10, 10] })]);
    const facts = readEngineFacts(source, NEW);
    const unit = buildRapScaffold(planUnits(source, { engineVersion: NEW }, facts), facts).files.find((f) => f.path.endsWith('_logic.clas.testclasses.abap'))!.content;
    const method = unit.slice(unit.indexOf(`METHOD ${made.id.toLowerCase()}.`)).split('ENDMETHOD')[0];
    expect(method).toContain('(currency: EUR)');
    expect(method).toContain('IV_OPEN = 10000.00');
    expect(method).toContain('IV_OPEN = 10000.01');
  });
});

test.describe('a table expression that selects by a fixed value is a rule', () => {
  test('ASSIGN, VALUE OPTIONAL and a plain read; a read by the input alone is not', () => {
    const missing = (text: string) => {
      const line = lineOf(SHIP, text);
      expect(rulesAt(SHIP, line, OLD), text).toEqual([]);
      const [rule] = rulesAt(SHIP, line);
      expect(rule.text).toContain('the code picks the row of gt_ship for which');
      return examplesOf(SHIP, rule.id).filter((e) => /no row that fits/.test(e)).join('\n');
    };
    expect(missing('ASSIGN gt_ship[')).toContain('sets sy-subrc to 4');
    expect(missing('OPTIONAL )')).toContain('initial value (OPTIONAL)');
    expect(missing('ls_three')).toContain('CX_SY_ITAB_LINE_NOT_FOUND');
    expect(rulesAt(SHIP, lineOf(SHIP, 'ls_four'))).toEqual([]);
  });
});

test.describe('one decision, one rule', () => {
  test('two expressions with the same first test are two rules, arms on different fields too', () => {
    const lines = [6, 7, 8];
    expect(new Set([6, 7].flatMap((l) => rulesAt(SAME_TEST, l, OLD).map((r) => r.id))).size).toBe(1);
    const [tol, rate, mixed] = lines.map((l) => rulesAt(SAME_TEST, l));
    expect(tol).toHaveLength(1);
    expect(rate).toHaveLength(1);
    expect(mixed).toHaveLength(2);
    expect(new Set([...tol, ...rate, ...mixed].map((r) => r.id)).size).toBe(4);
    // The constant an arm gives belongs to that arm's rule and to no other.
    const constants = (r: BusinessRule) => r.parameters.filter((p) => p.origin === 'constant').map((p) => p.subject);
    expect(constants(tol[0])).toEqual(['gc_tol']);
    expect(constants(rate[0])).toEqual(['gc_usd']);
  });
});

test.describe('every rule names the unit that carries its lines', () => {
  const planAt = (source: string, version: string) => {
    const facts = readEngineFacts(source, version);
    return { facts, plan: planUnits(source, { engineVersion: version }, facts) };
  };

  test('a rule that reads a constant and one of the selection screen', () => {
    const old = planAt(SHIP, OLD).plan;
    expect(old.rules.filter((r) => r.unitId === null).length).toBeGreaterThan(0);
    const { plan } = planAt(SHIP, NEW);
    expect(plan.rules.filter((r) => r.unitId === null)).toEqual([]);
    const unitAt = (text: string) => plan.rules.find((r) => r.id === rulesAt(SHIP, lineOf(SHIP, text))[0].id)!.unitId;
    expect(unitAt('p_wmax > 500')).toBe('U00');
    expect(unitAt('lv_ok')).toBe('U00');
    expect(unitAt("gs_ship-mode = 'AI'")).toBe(plan.units.find((u) => u.abap.some((a) => a.routine === 'READ_SHIPS'))!.id);
    for (const rule of plan.rules) expect(plan.units.find((u) => u.id === rule.unitId)!.rules, rule.id).toContain(rule.id);
  });

  test('a small routine folded into its caller keeps its name and its rule', () => {
    const source = `REPORT z_fold.
TYPES: BEGIN OF ty, bukrs TYPE bukrs, belnr TYPE belnr_d, END OF ty.
DATA gt TYPE STANDARD TABLE OF ty.
DATA gv_name TYPE string.
PARAMETERS p_belnr TYPE belnr_d.
START-OF-SELECTION.
  SELECT bukrs belnr FROM bsik INTO TABLE gt WHERE belnr = p_belnr.
  PERFORM call_by_name.
  PERFORM table_access.
FORM call_by_name.
  gv_name = 'WRITE_LOG'.
  CALL METHOD zcl_log=>(gv_name).
ENDFORM.
FORM table_access.
  ASSIGN gt[ bukrs = 'DE01' belnr = p_belnr ] TO FIELD-SYMBOL(<ls>).
  IF sy-subrc = 0.
    WRITE / <ls>-belnr.
  ENDIF.
ENDFORM.
`;
    expect(planAt(source, OLD).plan.units.flatMap((u) => u.rules)).toEqual([]);
    const { plan, facts } = planAt(source, NEW);
    const [rule] = rulesAt(source, lineOf(source, 'ASSIGN gt['));
    const carrier = plan.units.find((u) => u.abap.some((a) => a.routine === 'TABLE_ACCESS'))!;
    expect(carrier.rules).toContain(rule.id);
    const host = plan.units.find((u) => u.folded.includes('CALL_BY_NAME'))!;
    expect(host.abap.map((a) => a.routine)).toContain('CALL_BY_NAME');
    expect(traceMarkdown(traceOf(plan, buildRapScaffold(plan, facts), []))).toContain('L10–L13 (CALL_BY_NAME)');
  });
});

test.describe('the findings without points, one by one', () => {
  const SOURCE = "REPORT zr.\nDATA gt TYPE TABLE OF lfa1.\nREAD TABLE gt INTO DATA(ls) INDEX 1.\nSELECT * FROM lfa1 INTO TABLE gt.\nUPDATE lfa1 SET name1 = 'X' WHERE lifnr = '1'.\nWRITE ls-name1.\n";
  const findings = buildAbapEvidence(SOURCE, 'ZR.abap').findings;

  test('the rows add up to the number said above them', () => {
    const total = unchargedFindings(findings, 'custom-writes-charged').total;
    const rows = unchargedRows(findings, 'custom-writes-charged');
    expect(total).toBeGreaterThan(0);
    expect(rows.reduce((n, r) => n + r.lines.length, 0)).toBe(total);
    for (const r of rows) {
      expect(r.what).toBeTruthy();
      expect(r.why).toBeTruthy();
      expect(r.lines.every((l) => l > 0)).toBe(true);
    }
  });

  test('decision.md lists them for a run of 3.9.3 and not for an older one', () => {
    const project = { id: 'p', name: 'ZR', legacyCode: SOURCE, activeRunId: 'run', cleanCoreScore: 80 } as unknown as HandoverProject;
    const score = scoreFactsOf(project, { findings, coverage: null } as unknown as Parameters<typeof scoreFactsOf>[1]);
    const decision = (engineVersion: string) => {
      const facts = deliveryFactsOf(project, {
        phases: [], rules: ruleFactsFromSource(SOURCE), score: { ...score, signed: 80, engineVersion },
        generatedAt: '2026-12-30T00:00:00Z', appVersion: engineVersion, referenceSection: '', documentationFromEngine: true,
      });
      const files = finishDeliveryPackage({ entries: [], facts: { ...facts, route: 'abap-cloud' }, layout: 'package' }).files;
      return files.find((f) => f.path === 'docs/decision.md')!.content;
    };
    const head = '| Finding | Object | Severity | Lines | Why it costs no points |';
    expect(decision('v3.9.2')).not.toContain(head);
    const now = decision('v3.9.3');
    const table = now.slice(now.indexOf(head)).split('\n\n')[0].split('\n').slice(2);
    expect(table).toHaveLength(score.unchargedRows!.length);
    for (const row of table) expect(row).toMatch(/\| (?:Critical|High|Medium|Low|Info) \| .*\d.* \| \S.* \|$/);
  });
});

test('a rule counts as behaviour-tested only after a run brought a passed result back', () => {
  const { cases } = derive(SHIP);
  const rowsWith = (verdicts: Record<string, string> | null) => {
    const register = ruleRegisterFromSource(SHIP, { cases: cases as unknown as Array<Record<string, unknown>>, verdicts, viaContract: [], withoutCase: {} } as Parameters<typeof ruleRegisterFromSource>[1], NEW);
    if (register.state !== 'read') throw new Error(register.state);
    return register.rows;
  };
  expect(rowsWith(null).filter(behaviourTested)).toEqual([]);
  expect(rowsWith(null).filter((r) => r.notTested !== 'no run covers the current code and cases').map((r) => [r.id, r.notTested, r.tests.length])).toEqual([]);
  const [rule] = rulesAt(SHIP, lineOf(SHIP, 'lv_ok'));
  const own = cases.find((c) => c.engineCase.trace.ruleId === rule.id)!;
  expect(rowsWith({ [own.id]: 'Passed' }).filter(behaviourTested).map((r) => r.id)).toEqual([rule.id]);
});
