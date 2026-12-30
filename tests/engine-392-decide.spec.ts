import { test, expect } from '@playwright/test';
import { buildAbapEvidence, type AbapEvidenceReport } from '@/lib/abap/evidence-model';
import { routeExtensibility } from '@/lib/abap/extensibility-router';
import { deriveBusinessRules, type BusinessRule } from '@/lib/abap/business-rule-set';
import { explainBusinessRules } from '@/lib/abap/business-rule-set-explain';
import { constantUsesOf, onlyPassedOn } from '@/lib/abap/constant-uses';
import { readBusinessRulesFrom } from '@/lib/abap/business-rules';
import { readControlFlowFrom } from '@/lib/abap/control-flow';
import { readBlocks } from '@/lib/abap/block-structure';
import { readDecisionTable } from '@/lib/abap/decision-table';
import { readStatements } from '@/lib/abap/statement-reader';
import { gapsOfRun } from '@/lib/abap/gaps-of-run';
import { readKeyUserCandidates } from '@/lib/abap/key-user-candidates';
import { buildProcessFactsFor } from '@/lib/abap/process-facts';

/**
 * Engine 3.9.2, the readings behind a decision: what a finding marks, which places SAP calls, and which conditions the
 * register names. Each reading has the case it changes, a case that stays, and 3.9.1 as it was.
 */
const NEW = '3.9.2';
const OLD = '3.9.1';
const read = (code: string, version = NEW, file = 'ZT.abap'): AbapEvidenceReport => buildAbapEvidence(code, file, 'private', undefined, version);
const report = (body: string, top = '') => `REPORT zt.\n${top}START-OF-SELECTION.\n${body}`;
const titles = (code: string, version = NEW, file?: string) => read(code, version, file).findings.map((f) => f.title);
const has = (code: string, part: string, version = NEW) => titles(code, version).some((t) => t.includes(part));
const rules = (code: string, version = NEW): BusinessRule[] => deriveBusinessRules(code, version).rules;
const labels = (code: string, version = NEW) => rules(code, version).map((r) => r.label);

test.describe('what a finding marks', () => {
  const CALL = report("  CALL FUNCTION 'BAPI_PO_CREATE1'\n    EXPORTING\n      poheader = ls_head\n    TABLES\n      return = lt_return.\n");
  const range = (code: string, version: string) => read(code, version).findings.filter((f) => /BAPI_PO_CREATE1/.test(`${f.title} ${f.objectName} ${f.snippet}`)).map((f) => [f.lineStart, f.lineEnd ?? f.lineStart]);

  test('a finding of one statement covers the statement to its last line', () => {
    expect(range(CALL, NEW)).toContainEqual([3, 7]);
  });
  test('a statement on one line stays one line, and 3.9.1 keeps its line', () => {
    expect(range(report("  CALL FUNCTION 'BAPI_PO_CREATE1' TABLES return = lt_return.\n"), NEW).every(([a, b]) => a === b)).toBe(true);
    expect(range(CALL, OLD).every(([a, b]) => a === b)).toBe(true);
  });
});

test.describe('places SAP calls', () => {
  const FIELD = "FUNCTION field_exit_matnr.\n  IF input = 'X'.\n    output = 'Y'.\n  ENDIF.\nENDFUNCTION.\n";
  const IDOC = "FUNCTION z_idoc_input_ord.\n  LOOP AT idoc_contrl.\n    READ TABLE idoc_data INDEX 1.\n    idoc_status-status = '53'.\n    APPEND idoc_status.\n  ENDLOOP.\nENDFUNCTION.\n";
  const HEADER = "*&---------------------------------------------------------------------*\n*&  Include           ZXQQMU20\n*&---------------------------------------------------------------------*\nIF i_viqmel-qmart = 'Q1'.\n  e_viqmel-priok = '1'.\nENDIF.\n";
  const OUTPUT = 'REPORT zt.\nFORM entry USING return_code us_screen.\n  return_code = 0.\nENDFORM.\n';

  for (const [name, code, title] of [
    ['a field exit', FIELD, 'Field exit'],
    ['the inbound function of an IDoc', IDOC, 'IDoc inbound function'],
    ['an include its header comment names', HEADER, 'ZXQQMU20'],
    ['the processing routine of output control', OUTPUT, 'Processing routine of output control (ENTRY)'],
  ] as const) {
    test(`${name} is a finding from 3.9.2`, () => {
      expect(has(code, title)).toBe(true);
      expect(has(code, title, OLD)).toBe(false);
    });
  }

  test('a function that only reads the control record, a plain function, another include and another FORM stay quiet', () => {
    const quiet = ["FUNCTION z_a.\n  LOOP AT idoc_contrl.\n  ENDLOOP.\nENDFUNCTION.\n", "FUNCTION z_field.\n  output = 'Y'.\nENDFUNCTION.\n", HEADER.replace('ZXQQMU20', 'ZQM_F01'), 'REPORT zt.\nFORM entry USING pv_matnr pv_werks.\nENDFORM.\n'];
    for (const code of quiet) expect(titles(code).filter((t) => /Field exit|IDoc inbound|output control|ZXQQ|Customer exit/i.test(t)), code).toEqual([]);
  });

  test('the route names an enhancement beside a write to a custom table', () => {
    const code = "ENHANCEMENT 1 zsd_fill.\n  UPDATE zpo_log SET done = 'X' WHERE ebeln = lv_ebeln.\nENDENHANCEMENT.\n";
    const say = (version: string) => { const r = read(code, version); return routeExtensibility(r, 'private', version).rationale; };
    expect(read(code).findings.map((f) => f.kind)).toEqual(expect.arrayContaining(['enhancement']));
    expect(say(NEW)).toContain('is moved to a released BAdI or API');
    expect(say(OLD)).not.toContain('is moved to a released BAdI or API');
  });
});

test.describe('names chosen while the program runs', () => {
  const cases: Array<[string, string, string, string]> = [
    ['a routine', '  PERFORM (lv_form) IN PROGRAM zt.\n', '  PERFORM calc.\n', 'Subroutine chosen at run time'],
    ['a field', '  ASSIGN (lv_name) TO <fs>.\n', '  ASSIGN ls_a-matnr TO <fs>.\n', 'Field chosen at run time'],
    ['a table to change', '  MODIFY (p_tab) FROM TABLE lt_a.\n', '  MODIFY zt_a FROM TABLE lt_a.\n', 'Database table to change is chosen at run time'],
    ['a printed list', '  NEW-PAGE PRINT ON NO DIALOG.\n', '  NEW-PAGE.\n', 'List printed to the spool'],
    ['a lock on an own object', "  CALL FUNCTION 'ENQUEUE_EZORDER' EXPORTING vbeln = lv_a.\n", "  CALL FUNCTION 'Z_ORDER_LOCK' EXPORTING vbeln = lv_a.\n", 'Lock request through function module ENQUEUE_EZORDER'],
  ];
  const TOP = 'PARAMETERS p_tab TYPE tabname.\nPARAMETERS lv_form TYPE char30.\n';
  for (const [name, changes, stays, title] of cases) {
    test(`${name}`, () => {
      expect(has(report(changes, TOP), title)).toBe(true);
      expect(has(report(stays, TOP), title)).toBe(false);
      expect(has(report(changes, TOP), title, OLD)).toBe(false);
    });
  }
  test('the page counts the answered lock as the engine does', () => {
    const lock = report("  CALL FUNCTION 'ENQUEUE_EZORDER' EXPORTING vbeln = lv_a.\n");
    const open = (version: string) => gapsOfRun(lock, version).unassessed.length;
    expect(open(NEW)).toBe(read(lock).coverage.unassessed.length);
    expect(open(NEW)).toBe(open(OLD) - 1);
  });
  test('a table the source fixes is no table chosen at run time', () => {
    expect(has(report('  MODIFY (gc_tab) FROM TABLE lt_a.\n', "CONSTANTS gc_tab TYPE tabname VALUE 'ZORDER'.\n"), 'chosen at run time')).toBe(false);
  });
});

test.describe('the record a program asks for', () => {
  const ask = (select: string, test_: string) => report(`  ${select}\n  ${test_}\n`, 'DATA ls TYPE zsd_stop.\nDATA lv_kunnr TYPE kunnr.\n');
  const own = 'SELECT SINGLE * FROM zsd_stop INTO ls WHERE kunnr = lv_kunnr.';
  const sap = 'SELECT SINGLE * FROM kna1 INTO ls WHERE kunnr = lv_kunnr.';
  const asked = (code: string, version = NEW) => labels(code, version).some((l) => /sy-subrc/i.test(l));

  test('CHECK after a SELECT SINGLE, and IF on an own table, are rules', () => {
    expect(asked(ask(sap, "CHECK sy-subrc = 0.\n  WRITE ls."))).toBe(true);
    expect(asked(ask(own, "IF sy-subrc = 0.\n    MESSAGE e001(zsd).\n  ENDIF."))).toBe(true);
  });
  test('an input check on an SAP table, the way to the next record, a call and a guarded division are none', () => {
    expect(asked(ask(sap, "IF sy-subrc <> 0.\n    MESSAGE e001(zsd).\n  ENDIF."))).toBe(false);
    expect(asked(ask(sap, "CHECK sy-subrc = 0.\n  SELECT SINGLE * FROM knb1 INTO ls WHERE kunnr = lv_kunnr."))).toBe(false);
    expect(asked(ask("CALL FUNCTION 'Z_A'.", "CHECK sy-subrc = 0.\n  WRITE ls."))).toBe(false);
    expect(asked(ask(own, "IF sy-subrc = 0 AND ls-peinh <> 0.\n    lv_p = lv_a / ls-peinh.\n  ENDIF."))).toBe(false);
  });
  test('3.9.1 stays as it was', () => {
    expect(asked(ask(sap, "CHECK sy-subrc = 0.\n  WRITE ls."), OLD)).toBe(false);
  });

  test('a setting of an own table that counts from a day to a day is a rule', () => {
    const valid = (table: string) => report(`  SELECT SINGLE rate FROM ${table} INTO lv_rate WHERE werks = lv_werks AND datab <= sy-datum AND datbi >= sy-datum.\n`);
    expect(labels(valid('zrate')).join()).toMatch(/datab/i);
    expect(labels(valid('a004')).join()).not.toMatch(/datab/i);
    expect(labels(valid('zrate'), OLD).join()).not.toMatch(/datab/i);
  });

  test('a rule 3.9.1 found keeps its number', () => {
    const code = report(`  ${own}\n  IF sy-subrc = 0.\n    MESSAGE e001(zsd).\n  ENDIF.\n  IF ls-days > 30.\n    MESSAGE e002(zsd).\n  ENDIF.\n`, 'DATA ls TYPE zsd_stop.\nDATA lv_kunnr TYPE kunnr.\n');
    const before = rules(code, OLD);
    const now = new Map(rules(code).map((r) => [r.id, r.label]));
    expect(before.length).toBeGreaterThan(0);
    for (const r of before) expect(now.get(r.id)).toBe(r.label);
    expect(now.size).toBe(before.length + 1);
  });
});

test.describe('constants', () => {
  const show = report('  lv_box = gc_box.\n  WRITE lv_box.\n', "CONSTANTS gc_box TYPE char2 VALUE 'A7'.\n");
  test('a constant that only reaches a list through a field is no rule; one it writes, calculates with or never uses stays', () => {
    expect(labels(show)).toEqual([]);
    expect(labels(show, OLD)).toHaveLength(1);
    const kept = [
      report('  zorder-art = gc_art.\n  INSERT zorder.\n', "TABLES zorder.\nCONSTANTS gc_art TYPE char4 VALUE 'ZA01'.\n"),
      report('  lv_net = lv_gross * gc_part.\n  WRITE lv_net.\n', "CONSTANTS gc_part TYPE p VALUE '28'.\n"),
      report('  WRITE sy-datum.\n', "CONSTANTS gc_old TYPE char4 VALUE 'ZA02'.\n"),
    ];
    for (const code of kept) expect(labels(code), code).toHaveLength(1);
  });

  test('a statement on the line of the declaration is a use of its own', () => {
    const list = readStatements("CONSTANTS gc_a TYPE char2 VALUE 'A1'. LOOP AT lt_a WHERE art = gc_a. ENDLOOP.\n");
    const run = { reached: () => true, changes: new Set<number>() };
    expect(constantUsesOf(list, 'gc_a', 1, { ...run, reads392: true })).toHaveLength(1);
    expect(constantUsesOf(list, 'gc_a', 1, run)).toHaveLength(0);
    expect(onlyPassedOn(list, 'gc_a', 1, { ...run, reads392: true })).toBe(false);
  });
});

test.describe('lists, ranges and tables', () => {
  const candidate = (condition: string, version: string, top = '') => {
    const statements = readStatements(report(`  IF ${condition}.\n    lv_x = 1.\n  ENDIF.\n`, top));
    const structure = readBlocks(statements);
    return readBusinessRulesFrom(statements, structure, readControlFlowFrom(statements, structure), version).candidates.filter((c) => c.origin === 'if');
  };
  test('an excluded list is an exception list and an excluded range a tolerance', () => {
    expect(candidate("ls-art NOT IN ( 'A1', 'B1' )", NEW)[0].ruleClass).toBe('ausnahmeliste');
    expect(candidate('ls-wert NOT BETWEEN 10 AND 20', NEW)[0].ruleClass).toBe('toleranz');
    expect(candidate("ls-art NOT IN ( 'A1', 'B1' )", OLD)[0].ruleClass).toBe('sonstiges');
  });
  test('a list keeps the constant a member names, and one with a member of unknown value states no list', () => {
    const top = "CONSTANTS gc_a TYPE char2 VALUE 'A1'.\n";
    expect(candidate("ls-art IN ( gc_a, 'B1' )", NEW, top)[0].viaConstant?.name).toBe('gc_a');
    expect(candidate("ls-art IN ( gc_a, 'B1' )", OLD, top)[0].viaConstant).toBeUndefined();
    const open = (version: string) => candidate("ls-art IN ( 'B1', lv_other )", version).filter((c) => c.operator === 'IN');
    expect(open(NEW)).toEqual([]);
    expect(open(OLD)).toHaveLength(1);
  });
  test('the last arm of a CASE without ENDCASE keeps its last statement', () => {
    const table = (source: string, reads392: boolean) => {
      const statements = readStatements(source);
      return readDecisionTable(readControlFlowFrom(statements, readBlocks(statements)).branches[0], statements, reads392);
    };
    const open = "CASE lv_a.\n  WHEN 'A'.\n    lv_b = '1'.\n  WHEN 'B'.\n    lv_b = '2'.\n    lv_b = '3'.\n";
    expect(table(open, true)?.rows.map((r) => r.value)).toEqual(["'1'", "'3'"]);
    expect(table(open, false)?.rows.map((r) => r.value)).toEqual(["'1'", "'2'"]);
    expect(table(`${open}ENDCASE.\n`, true)).toEqual(table(`${open}ENDCASE.\n`, false));
  });
});

test.describe('what the register says', () => {
  const text = (code: string, version: string) => { return JSON.stringify(explainBusinessRules(code, deriveBusinessRules(code, version), buildProcessFactsFor(code, version), version).rules); };

  test('a number of more digits than a computer number holds keeps every digit', () => {
    const code = report("  IF ls-amount > '12345678901234567.89'.\n    MESSAGE e001(zsd).\n  ENDIF.\n");
    expect(text(code, NEW)).toContain('12,345,678,901,234,567.89');
    expect(text(code, NEW)).toContain('12,345,678,901,234,567.90');
    expect(text(code, OLD)).not.toContain('12,345,678,901,234,567.90');
    const small = report("  IF ls-amount > '50000.00'.\n    MESSAGE e001(zsd).\n  ENDIF.\n");
    for (const v of [NEW, OLD]) expect(text(small, v)).toContain('50,000.01');
  });
});

test('an exit that hands its logic to a class of the same source is no candidate for custom logic', () => {
  const code = `CLASS zcl_calc DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run CHANGING cs TYPE vbak.
ENDCLASS.
CLASS zcl_calc IMPLEMENTATION.
  METHOD run.
    cs-vkbur = '0001'.
  ENDMETHOD.
ENDCLASS.
FORM userexit_move_field_to_vbak.
  zcl_calc=>run( CHANGING cs = vbak ).
ENDFORM.
`;
  const blockers = (version: string, source = code) => {
    const r = read(source, version);
    return JSON.stringify(readKeyUserCandidates({ code: source, fileName: 'ZT.abap', findings: r.findings, coverageGaps: [] }, version).rejected);
  };
  expect(blockers(NEW)).toContain('calls the class ZCL_CALC');
  expect(blockers(OLD)).not.toContain('calls the class ZCL_CALC');
  expect(blockers(NEW, code.replace('zcl_calc=>run( CHANGING cs = vbak )', "vbak-vkbur = '0001'"))).not.toContain('calls the class');
});
