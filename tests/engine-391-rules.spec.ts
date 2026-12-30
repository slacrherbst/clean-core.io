import { expect, test } from '@playwright/test';
import { deriveBusinessRulesFrom } from '../lib/abap/business-rule-set';
import { explainBusinessRules, explanationSentences } from '../lib/abap/business-rule-set-explain';
import { ENGINE_READS_391_FROM } from '../lib/abap/engine-reads-391-gate';
import { buildProcessFactsFor } from '../lib/abap/process-facts';
import { buildProcessSkeletonFrom } from '../lib/abap/process-skeleton';

/** The rule register and the map of engine 3.9.1: defaults, marks, one wording per condition, grading routines. */
const NEW = ENGINE_READS_391_FROM;
const OLD = '3.9.0';

function read(source: string, engine = NEW) {
  const facts = buildProcessFactsFor(source, engine);
  const map = buildProcessSkeletonFrom(facts, { engineVersion: engine });
  const set = deriveBusinessRulesFrom(source, facts, map, engine);
  const said = (id: string) => explanationSentences(explainBusinessRules(source, set, facts, engine).rules.find((r) => r.id === id)!).map((s) => s.text).join(' ');
  return { map, rules: set.rules, labels: set.rules.map((r) => r.label), said };
}

const program = (body: string, constants = '') => `REPORT z.
TABLES: ekko, lfa1.
${constants}
PARAMETERS: p_test AS CHECKBOX.
DATA: gs_lfa1 TYPE lfa1, gs_ekpo TYPE ekpo, gt_ekpo TYPE STANDARD TABLE OF ekpo, gs_cond TYPE zcond.
DATA: gv_limit TYPE p DECIMALS 2, gv_sum TYPE p DECIMALS 2, gv_rate TYPE p DECIMALS 2, gv_level TYPE c, gv_rc TYPE i.
START-OF-SELECTION.
${body}
`;

test.describe('the test in front of a fixed value decides it', () => {
  const cases: Array<[string, string, string]> = [
    ['no record found', 'SELECT SINGLE * FROM zcond INTO gs_cond WHERE lifnr = gs_lfa1-lifnr.\nIF sy-subrc <> 0.\n  gv_limit = 150.\nENDIF.', 'sy-subrc <> 0'],
    ['nothing given', "IF gv_level IS INITIAL.\n  gv_level = 'B'.\nENDIF.", 'gv_level IS INITIAL'],
    ['the value stands in the ELSE', 'SELECT SINGLE * FROM zcond INTO gs_cond WHERE lifnr = gs_lfa1-lifnr.\nIF sy-subrc = 0.\n  gv_limit = gs_cond-wert.\nELSE.\n  gv_limit = 150.\nENDIF.', 'sy-subrc = 0'],
    ['an amount asked for zero', "IF gv_sum <> 0.\n  MESSAGE 'Debit and credit differ' TYPE 'E'.\nENDIF.", 'gv_sum <> 0'],
  ];
  for (const [name, body, label] of cases) {
    test(name, () => {
      expect(read(program(body)).labels).toContain(label);
      expect(read(program(body), OLD).labels).not.toContain(label);
    });
  }

  const technical: Array<[string, string]> = [
    ['the result of a call', "CALL FUNCTION 'Z_X' EXCEPTIONS OTHERS = 1.\nIF sy-subrc <> 0.\n  gv_limit = 150.\nENDIF."],
    ['a return code handed on', 'SELECT SINGLE * FROM zcond INTO gs_cond WHERE lifnr = gs_lfa1-lifnr.\nIF sy-subrc <> 0.\n  gv_rc = 4.\nENDIF.'],
    ['a value worked out, not fixed', 'IF gv_level IS INITIAL.\n  gv_limit = gv_sum.\nENDIF.'],
    ['a guard of a division', 'IF gv_rate = 0.\n  gv_rate = 1.\nENDIF.\ngv_sum = gv_sum / gv_rate.'],
    ['a guard that leaves before a division', 'PERFORM f.\nFORM f.\n  IF gv_rate = 0.\n    RETURN.\n  ENDIF.\n  gv_sum = gv_sum / gv_rate.\nENDFORM.'],
  ];
  for (const [name, body] of technical) test(`stays out: ${name}`, () => expect(read(program(body)).labels).toEqual([]));

  test('a record that is not there is a business fact, not a system field', () => {
    const { rules, said } = read(program(cases[0][1]));
    expect(said(rules[0].id)).not.toContain('system field');
    expect(said(rules[0].id)).not.toContain('It fixes no value');
  });

  test('a fact of the case names the rule before an own amount asked for zero', () => {
    const body = "DATA lv_done TYPE p DECIMALS 2.\nIF lv_done = 0 AND gs_ekpo-menge > 0.\n  gv_level = 'O'.\nENDIF.";
    expect(read(program(body)).rules.map((r) => r.parameters[0].subject)).toEqual(['gs_ekpo-menge']);
  });

  test('the same words after two reads are two rules', () => {
    const twice = "SELECT SINGLE * FROM zcond INTO gs_cond WHERE lifnr = gs_lfa1-lifnr.\nIF sy-subrc <> 0.\n  gv_limit = 150.\nENDIF.\nSELECT SINGLE * FROM lfa1 INTO gs_lfa1 WHERE lifnr = gs_cond-lifnr.\nIF sy-subrc <> 0.\n  gv_level = 'Z'.\nENDIF.";
    expect(read(program(twice)).labels).toEqual(['sy-subrc <> 0', 'sy-subrc <> 0']);
  });
});

test.describe('a mark in a read that collects records', () => {
  const where = 'ebeln = ekko-ebeln AND loekz = space';
  test('says which records are processed', () => {
    const body = `SELECT * FROM ekpo INTO TABLE gt_ekpo WHERE ${where}.`;
    const { labels, rules, said } = read(program(body));
    expect(labels).toEqual([where]);
    expect(said(rules[0].id)).toContain('not set; any other record is left out');
    expect(said(rules[0].id)).not.toContain('known only when the program runs');
    expect(read(program(body), OLD).labels).toEqual([]);
  });
  const lookups: Array<[string, string]> = [
    ['a single record', `SELECT SINGLE * FROM ekpo INTO gs_ekpo WHERE ${where}.`],
    ['one row', `SELECT * FROM ekpo INTO TABLE gt_ekpo UP TO 1 ROWS WHERE ${where}.`],
    ['a fallback entry', 'SELECT * FROM zcond INTO TABLE gt_cond WHERE land1 = gs_lfa1-land1 OR land1 = space.'],
  ];
  for (const [name, body] of lookups) test(`stays out: ${name}`, () => expect(read(program(body)).labels).toEqual([]));
});

test.describe('what only shows is no rule', () => {
  test('an on/off mark that only writes to the list', () => {
    const body = "IF gs_lfa1-sperr = 'X'.\n  WRITE / 'blocked'.\nENDIF.";
    expect(read(program(body), OLD).labels).toEqual(["gs_lfa1-sperr = 'X'"]);
    expect(read(program(body)).labels).toEqual([]);
  });
  test('a jump to a display', () => {
    const body = "IF gs_lfa1-ktokk = 'KRED'.\n  SET PARAMETER ID 'LIF' FIELD gs_lfa1-lifnr.\n  CALL TRANSACTION 'FK03' AND SKIP FIRST SCREEN.\nENDIF.";
    expect(read(program(body), OLD).labels).toHaveLength(1);
    expect(read(program(body)).labels).toEqual([]);
  });
  test('stays: a limit that writes, and a mark that also acts', () => {
    expect(read(program("IF gs_ekpo-netwr > 5000.\n  WRITE / 'second signature'.\nENDIF.")).labels).toEqual(['gs_ekpo-netwr > 5000']);
    expect(read(program("IF gs_lfa1-sperr = 'X'.\n  WRITE / 'blocked'.\n  PERFORM hold.\nENDIF.\nFORM hold.\n  DELETE FROM zcond WHERE lifnr = lfa1-lifnr.\nENDFORM.")).labels).toContain("gs_lfa1-sperr = 'X'");
  });
});

test.describe('one condition, one rule', () => {
  const both = (a: string, b: string) => program(`IF ${a}.\n  PERFORM f.\nENDIF.\nIF ${b}.\n  PERFORM g.\nENDIF.\nFORM f.\n  DELETE FROM zcond WHERE lifnr = lfa1-lifnr.\nENDFORM.\nFORM g.\n  INSERT zcond FROM gs_cond.\nENDFORM.`);
  const same: Array<[string, string]> = [
    ['p_test IS INITIAL', 'p_test = space'],
    ['NOT p_test IS INITIAL', 'p_test IS NOT INITIAL'],
    ["gs_lfa1-land1 = 'DE'", "'DE' EQ gs_lfa1-land1"],
    ['gs_ekpo-menge > gs_ekpo-ktmng', 'gs_ekpo-ktmng < gs_ekpo-menge'],
  ];
  for (const [a, b] of same) {
    test(`${a} and ${b}`, () => {
      expect(read(both(a, b)).rules).toHaveLength(1);
      expect(read(both(a, b), OLD).rules).toHaveLength(2);
    });
  }
  const apart: Array<[string, string]> = [
    ["gs_lfa1-land1 = 'DE'", "gs_lfa1-land1 = 'AT'"],
    ["gs_lfa1-land1 = 'DE'", "gs_lfa1-land1 <> 'DE'"],
    ['gs_ekpo-menge > gs_ekpo-ktmng', 'gs_ekpo-menge >= gs_ekpo-ktmng'],
    ["gs_lfa1-land1 = 'DE' AND ( p_test = 'X' OR gs_lfa1-sperr = 'X' )", "( gs_lfa1-land1 = 'DE' AND p_test = 'X' ) OR gs_lfa1-sperr = 'X'"],
  ];
  for (const [a, b] of apart) test(`apart: ${a} and ${b}`, () => expect(read(both(a, b)).rules).toHaveLength(2));

  test('the WHEN with one value and the IF on it', () => {
    const body = "CASE gs_lfa1-ktokk.\n  WHEN 'A'. gv_limit = 10.\n  WHEN 'B'. gv_limit = 20.\n  WHEN 'C'. gv_limit = 30.\nENDCASE.\nIF gs_lfa1-ktokk = 'B'.\n  gv_level = '2'.\nENDIF.";
    expect(read(program(body)).rules).toHaveLength(3);
    expect(read(program(body), OLD).rules).toHaveLength(4);
  });
});

test('every rule of 3.9.0 keeps its number, new ones are numbered after the last', () => {
  const source = program("SELECT SINGLE * FROM zcond INTO gs_cond WHERE lifnr = gs_lfa1-lifnr.\nIF sy-subrc <> 0.\n  gv_limit = 150.\nENDIF.\nIF gs_ekpo-menge > gs_ekpo-ktmng.\n  MESSAGE 'Too much' TYPE 'E'.\nENDIF.\nIF gs_ekpo-netwr > gv_limit.\n  MESSAGE 'Too expensive' TYPE 'E'.\nENDIF.");
  const rows = (engine: string) => read(source, engine).rules.map((r) => `${r.id} ${r.label}`);
  expect(rows(OLD)).toHaveLength(2);
  expect(rows(NEW)).toEqual([...rows(OLD), 'BR-003 sy-subrc <> 0']);
});

test('a constant of a class belongs to the condition that names it', () => {
  const source = `REPORT z.
CLASS lcl_check DEFINITION.
  PUBLIC SECTION.
    CONSTANTS gc_max TYPE i VALUE 60.
ENDCLASS.
PARAMETERS p_days TYPE i.
START-OF-SELECTION.
  IF p_days > lcl_check=>gc_max.
    MESSAGE 'Too many days' TYPE 'E'.
  ENDIF.`;
  expect(read(source, OLD).labels).toContain('gc_max VALUE 60');
  const { rules } = read(source);
  expect(rules.map((r) => r.label)).toEqual(['p_days > lcl_check=>gc_max']);
  expect(rules[0].parameters.some((p) => p.values.includes('60'))).toBe(true);
});

test.describe('the map', () => {
  const at = (source: string, line: number, engine = NEW) => read(source, engine).map.nodes.filter((n) => n.anchor?.lineStart === line).map((n) => n.kind);
  const grading = program('PERFORM grade.\nUPDATE zcond SET stufe = gv_level WHERE lifnr = lfa1-lifnr.\nFORM grade.\n  IF gv_sum > 1200.\n    gv_level = 2.\n  ENDIF.\nENDFORM.');
  const line = (source: string, text: string) => source.split('\n').findIndex((l) => l.includes(text)) + 1;

  test('a routine that grades by a limit is drawn', () => {
    expect(at(grading, line(grading, 'IF gv_sum'))).toEqual(['gateway']);
    expect(at(grading, line(grading, 'IF gv_sum'), OLD)).toEqual([]);
  });
  for (const [name, condition] of [['only counts its run', 'sy-tabix > 1200'], ['asks whether there is any', 'gv_sum  > 0']]) {
    test(`a routine that ${name} stays folded`, () => {
      const other = grading.replace('gv_sum > 1200', condition);
      expect(at(other, line(other, `IF ${condition}`))).toEqual([]);
    });
  }
  test('a read of one row in SELECT … ENDSELECT is a read', () => {
    const source = program("SELECT * FROM zcond INTO gs_cond UP TO 1 ROWS WHERE lifnr = lfa1-lifnr.\nENDSELECT.\nIF sy-subrc <> 0.\n  MESSAGE 'No condition' TYPE 'E'.\nENDIF.");
    expect(at(source, line(source, 'SELECT *'))).toEqual(['read']);
    expect(at(source, line(source, 'SELECT *'), OLD)).toEqual([]);
  });
});
