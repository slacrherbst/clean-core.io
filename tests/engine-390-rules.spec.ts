import { expect, test } from '@playwright/test';
import { deriveBusinessRulesFrom, type BusinessRule } from '../lib/abap/business-rule-set';
import { explainBusinessRules } from '../lib/abap/business-rule-set-explain';
import { deriveCounterCheckScenariosFrom } from '../lib/abap/counter-check';
import { ENGINE_READS_390_FROM } from '../lib/abap/engine-reads-390-gate';
import { buildProcessFactsFor } from '../lib/abap/process-facts';
import { buildProcessSkeletonFrom } from '../lib/abap/process-skeleton';
import { buildRequirementSet } from '../lib/functional-requirements';

/** The rule register of engine 3.9.0 (ADR-151): a rule is a condition with its consequence, whether it names a number or not. */
const NEW = ENGINE_READS_390_FROM;
const OLD = '3.8.0';

function read(source: string, engine = NEW) {
  const facts = buildProcessFactsFor(source, engine);
  const set = deriveBusinessRulesFrom(source, facts, buildProcessSkeletonFrom(facts, { engineVersion: engine }), engine);
  return { set, explained: explainBusinessRules(source, set, facts, engine) };
}
const labels = (source: string, engine = NEW) => read(source, engine).set.rules.map((r) => r.label);
const ruleOf = (rules: readonly BusinessRule[], label: string | RegExp) => {
  const found = rules.find((r) => (typeof label === 'string' ? r.label === label : label.test(r.label)));
  expect(found, `${label} in ${rules.map((r) => r.label).join(' | ')}`).toBeTruthy();
  return found!;
};

/** A program around `body`, with the names the bodies use. */
const program = (body: string, constants = '') => `REPORT z.
TABLES: ekko, lfa1.
${constants}
PARAMETERS: p_post AS CHECKBOX.
DATA: gt_ekpo TYPE STANDARD TABLE OF ekpo, gs_ekpo TYPE ekpo, gs_ekbe TYPE ekbe, gs_ekes TYPE ekes, gs_lfa1 TYPE lfa1.
DATA: gv_limit TYPE p DECIMALS 2, gv_qty TYPE p DECIMALS 3, gv_done TYPE c, gv_prio TYPE c, gv_ok TYPE sy-ucomm, gv_lines TYPE i, gr_ref TYPE REF TO object.
START-OF-SELECTION.
${body}
`;

test.describe('a condition without a fixed number is a rule', () => {
  const cases: Array<[string, string]> = [
    ['two fields of the case', 'gs_ekbe-menge > gs_ekpo-menge'],
    ['a date against today', 'gs_ekes-eindt < sy-datum'],
    ['a mark on the record', 'gs_lfa1-sperr IS NOT INITIAL'],
    ['the user\'s choice', "p_post = 'X'"],
  ];
  for (const [name, condition] of cases) {
    test(name, () => {
      const source = program(`IF ${condition}.\n  PERFORM hold.\nENDIF.\nFORM hold.\n  WRITE 'x'.\nENDFORM.`);
      expect(labels(source)).toEqual([condition]);
      expect(labels(source, OLD)).toEqual([]);
    });
  }

  const technical: Array<[string, string]> = [
    ['a return code', 'sy-subrc = 0'],
    ['whether a table is filled', 'gt_ekpo IS INITIAL'],
    ['whether a reference is there', 'gr_ref IS BOUND'],
    ['a counter', 'gv_lines > 1'],
    ['a counter by its system field', 'sy-tabix = 1'],
    ['an on/off variable of the program', "gv_done = 'X'"],
    ['a button', "gv_ok = 'SAVE'"],
  ];
  for (const [name, condition] of technical) {
    test(`stays out: ${name}`, () => {
      expect(labels(program(`IF ${condition}.\n  PERFORM hold.\nENDIF.\nFORM hold.\n  WRITE 'x'.\nENDFORM.`))).toEqual([]);
    });
  }

  test('stays out: a switch that is a constant; the same test on the user\'s choice is a rule', () => {
    const body = (name: string) => program(`IF ${name} <> 'X'.\n  PERFORM hold.\nENDIF.\nFORM hold.\n  WRITE 'x'.\nENDFORM.`,
      'CONSTANTS gc_live TYPE c VALUE space.');
    expect(labels(body('gc_live'))).toEqual([]);
    expect(labels(body('p_post'))).toEqual(["p_post <> 'X'"]);
  });

  test('a zero in front of the division it protects stays out, the same test without a division is a rule', () => {
    expect(labels(program('IF gs_ekpo-menge <> 0.\n  gv_qty = gs_ekbe-menge / gs_ekpo-menge.\nENDIF.'))).toEqual([]);
    expect(labels(program('IF gs_ekpo-menge <> 0.\n  PERFORM hold.\nENDIF.\nFORM hold.\nENDFORM.'))).toEqual(['gs_ekpo-menge <> 0']);
  });

  test('a factor of a calculation is not the limit the field is compared with', () => {
    const { set } = read(program("gv_prio = COND #( WHEN gs_ekbe-menge > 3 * gs_ekpo-menge THEN '1' )."));
    expect(ruleOf(set.rules, /3 \*/).parameters.flatMap((p) => p.values)).toEqual([]);
  });
});

test.describe('a WHERE decides where it names a value, a limit or the date', () => {
  test('a fixed value and a date are rules, a key and the user\'s selection are not', () => {
    const { set } = read(program([
      "SELECT * FROM ekpo INTO TABLE gt_ekpo WHERE ebeln = ekko-ebeln AND pstyp IN ('0','3').",
      'SELECT SINGLE * FROM lfa1 WHERE lifnr = ekko-lifnr.',
      'DELETE gt_ekpo WHERE aedat < sy-datum.',
    ].join('\n')));
    expect(set.rules.map((r) => r.parameters.map((p) => p.subject))).toEqual([['pstyp', 'pstyp'], ['aedat']]);
    expect(ruleOf(set.rules, /pstyp/).text).toContain('the code reads only the records for which');
    expect(ruleOf(set.rules, /aedat/).text).toContain('the code deletes only the records for which');
  });

  test('the record valid on a day, a blank mark and the type of a message are not', () => {
    expect(labels(program([
      'SELECT SINGLE * FROM ekko WHERE kdatb <= sy-datum AND kdate >= sy-datum.',
      "SELECT * FROM ekpo INTO TABLE gt_ekpo WHERE ebeln = ekko-ebeln AND loekz = ' '.",
      "LOOP AT gt_ekpo INTO gs_ekpo WHERE type = 'E'.\nENDLOOP.",
    ].join('\n')))).toEqual([]);
  });
});

test('the arms of a COND are one rule, each arm with what it gives', () => {
  const { set, explained } = read(program("gv_prio = COND #( WHEN gs_ekpo-netwr > 5000 THEN '1' WHEN gs_ekpo-netwr > 1000 THEN '2' ELSE '3' )."));
  expect(set.rules).toHaveLength(1);
  expect(set.rules[0].parameters.map((p) => p.gives)).toEqual([{ target: 'gv_prio', value: "'1'" }, { target: 'gv_prio', value: "'2'" }]);
  expect(set.rules[0].text).toContain("gv_prio is '1' where gs_ekpo-netwr > 5000 holds.");
  expect(explained.rules[0].sides?.holds.text).toMatch(/sets the .* to 1\.$/);
});

test.describe('a constant belongs to the rule its value reaches', () => {
  const constants = "CONSTANTS: gc_limit TYPE p DECIMALS 2 VALUE '500.00', gc_prio TYPE c VALUE 'H', gc_old TYPE i VALUE 7.";
  const source = program([
    'gv_limit = gc_limit.',
    'IF gs_ekpo-netwr > gv_limit.',
    '  gv_prio = gc_prio.',
    'ENDIF.',
    "IF gs_ekpo-werks = '1000'.",
    '  WRITE gv_prio.',
    'ENDIF.',
  ].join('\n'), constants);

  test('through the field it is put into, or as the consequence of the condition it stands under', () => {
    const { set } = read(source);
    const limit = ruleOf(set.rules, 'gs_ekpo-netwr > gv_limit');
    expect(limit.text).toContain("gv_limit takes its value from gc_limit ('500.00').");
    expect(limit.text).toContain("gv_prio takes its value from gc_prio ('H').");
    expect(set.rules.map((r) => r.label).sort()).toEqual(['gc_old VALUE 7', 'gs_ekpo-netwr > gv_limit', "gs_ekpo-werks = '1000'"].sort());
  });

  test('one nothing reads keeps its short entry', () => {
    expect(ruleOf(read(source).set.rules, /gc_old/).typeBasis.map((t) => t.basis)).toEqual(['declaration-only']);
  });

  test('a rule an older engine found keeps its number, the new ones come after', () => {
    const numbers = (engine: string) => new Map(read(source, engine).set.rules.map((r) => [r.label, r.id]));
    const [before, after] = [numbers(OLD), numbers(NEW)];
    for (const label of ["gs_ekpo-werks = '1000'", 'gc_old VALUE 7']) expect(after.get(label)).toBe(before.get(label));
    expect(before.size).toBe(4);
    expect(after.get('gs_ekpo-netwr > gv_limit')).toBe('BR-005');
  });

  test('3.8.0 reads as before: an entry per constant, no rule for the limit', () => {
    expect(labels(source, OLD).sort()).toEqual(["gc_limit VALUE '500.00'", 'gc_old VALUE 7', "gc_prio VALUE 'H'", "gs_ekpo-werks = '1000'"]);
  });

  test('a component of a constant structure is read with its value', () => {
    const { set } = read(program('IF gs_ekbe-menge > gc_tol-high OR gs_ekbe-menge > gs_ekpo-menge.\n  PERFORM hold.\nENDIF.\nFORM hold.\nENDFORM.',
      'CONSTANTS: BEGIN OF gc_tol, low TYPE i VALUE 5, high TYPE i VALUE 20, END OF gc_tol.'));
    expect(ruleOf(set.rules, /gc_tol-high/).parameters.map((p) => p.literal)).toContain('20');
  });
});

test.describe('what the readers of the register say', () => {
  const source = program([
    "SELECT * FROM ekpo INTO TABLE gt_ekpo WHERE ebeln = ekko-ebeln AND werks = '1000'.",
    'LOOP AT gt_ekpo INTO gs_ekpo.',
    '  IF gs_ekpo-matnr IS INITIAL.\n    CONTINUE.\n  ENDIF.',
    '  IF gs_ekbe-menge > gs_ekpo-menge.\n    PERFORM hold.\n  ENDIF.',
    '  IF gs_ekbe-menge < gs_ekpo-ktmng.\n    PERFORM hold.\n  ENDIF.',
    'ENDLOOP.',
    'FORM hold.\nENDFORM.',
  ].join('\n'));

  test('comparisons of one topic are one question, a missing entry is a plausibility check, a filter names its records', () => {
    const { set, explained } = read(source);
    const basket = (label: string | RegExp) => explained.rules.find((r) => r.id === ruleOf(set.rules, label).id)!.basket.kind;
    expect(basket('gs_ekpo-matnr IS INITIAL')).toBe('technical');
    expect(basket('gs_ekbe-menge > gs_ekpo-menge')).toBe('business');
    const texts = explained.questions.map((q) => q.statement.text);
    expect(texts).toHaveLength(2);
    expect(texts.find((t) => t.includes('without a fixed value'))).toMatch(/: .+; .+\.$/);
    expect(texts.find((t) => t.startsWith('The program reads only records where'))).toBe('The program reads only records where the plant is 1000.');
    expect(explained.questions.flatMap((q) => q.ruleIds).sort()).toEqual([...explained.baskets.business].sort());
  });

  test('the values of a list are one comparison: they hide no unread one, and no record has to hold them all', () => {
    const scenariosOf = (where: string) => deriveCounterCheckScenariosFrom(
      read(program(`SELECT * FROM ekpo INTO TABLE gt_ekpo WHERE ${where}.`)).set).scenarios.map((s) => [s.combination, s.blocked?.reason ?? null]);
    expect(scenariosOf("pstyp IN ('0','3') AND werks = '1000'")).toEqual([['as-written', null], ['as-written', null]]);
    expect(scenariosOf("pstyp IN ('0','3')")).toEqual([['any', null], ['all', null]]);
    expect(scenariosOf("ebeln = ekko-ebeln AND pstyp IN ('0','3')")).toEqual([['as-written', 'condition-partly-read'], ['as-written', 'condition-partly-read']]);
    // The counter-example: two fields with one value each still have to hold together.
    expect(scenariosOf("pstyp = '3' AND werks = '1000'")).toEqual([['all', null], ['any', null]]);
  });

  test('a scenario without a value names the condition, a filter becomes a requirement on the records', () => {
    const { set } = read(source);
    const id = ruleOf(set.rules, 'gs_ekbe-menge > gs_ekpo-menge').id;
    const scenarios = deriveCounterCheckScenariosFrom(set).scenarios.filter((s) => s.ruleId === id);
    expect(scenarios.map((s) => [s.combination, s.data[0].requirement])).toEqual([
      ['as-written', 'such that gs_ekbe-menge > gs_ekpo-menge holds'],
      ['as-written', 'such that gs_ekbe-menge > gs_ekpo-menge does not hold'],
    ]);
    const statements = buildRequirementSet({ source, engineVersion: NEW }).requirements.map((r) => r.statement);
    expect(statements.some((s) => s.startsWith('The system shall process only the records where'))).toBe(true);
  });
});

test.describe('a requirement claims only what its own arm does for certain', () => {
  const source = [
    'REPORT zreq.',
    'PARAMETERS: p_upd TYPE c, p_file TYPE string.',
    'DATA gs_order TYPE vbak.',
    'START-OF-SELECTION.',
    '  PERFORM read_order.',
    '  PERFORM check_update.',
    '  PERFORM upload.',
    'FORM read_order.',
    "  SELECT SINGLE * FROM vbak INTO gs_order WHERE vbeln = '1' AND vkorg = '1000'.",
    'ENDFORM.',
    'FORM check_update.',
    "  IF p_upd = 'X'.",
    "    AUTHORITY-CHECK OBJECT 'V_VBAK_VKO' ID 'ACTVT' FIELD '02'.",
    '    IF sy-subrc <> 0.',
    '      MESSAGE e001(zz).',
    '    ENDIF.',
    "    UPDATE vbak SET lifsk = '01' WHERE vbeln = gs_order-vbeln.",
    '  ELSE.',
    '    INSERT zlog FROM gs_order.',
    '    IF gs_order-netwr > 100.',
    '      DELETE FROM zold.',
    '    ENDIF.',
    '  ENDIF.',
    'ENDFORM.',
    'FORM upload.',
    '  CHECK p_file IS NOT INITIAL.',
    '  UPDATE zfile SET name = p_file.',
    'ENDFORM.',
    'FORM never_called.',
    '  IF gs_order-lifsk IS INITIAL.',
    '    DELETE FROM zlog.',
    '  ENDIF.',
    "  IF gs_order-auart = 'ZOR'.",
    '    DELETE FROM zlog2.',
    '  ENDIF.',
    'ENDFORM.',''].join('\n');
  const setOf = (engineVersion: string) => buildRequirementSet({ source, engineVersion });
  const said = (engineVersion: string) => setOf(engineVersion).requirements.map((r) => `${r.basis.ref ?? r.basis.kind} ${r.statement}`);

  test('the inner decision ends the run, not the outer one; the other arm keeps the effect it has', () => {
    // `IF p_upd = 'X'. … IF sy-subrc <> 0. MESSAGE e001.` — selecting the update does not stop the run by itself, and
    // "otherwise" ends before `IF netwr > 100`, which decides about the deletion on its own.
    expect(said('3.9.0')).toContain('BR-004 The system shall run “Block the sales order for delivery” when update selected; otherwise it shall run “Create log”.');
    expect(said('3.9.0')).toContain('CHECK_UPDATE The system shall create the log (ZLOG).');
    expect(said('3.9.0').filter((s) => /stop the process/.test(s))).toEqual([expect.stringContaining('The system shall stop the process when not authorized for sales area.')]);
  });

  test('a CHECK ends the step where it does NOT hold', () => {
    const check = setOf('3.9.0').requirements.find((r) => r.basis.ref === 'BR-005')!;
    expect(check.statement).toBe('The system shall end “Upload” unless file given.');
    expect(check.acceptance.map((a) => `${a.given}: ${a.then}`)).toEqual([
      'File given: the system goes on with “Upload”', 'the condition does not hold: the system ends “Upload”',
    ]);
  });

  test('a filter says the values it asks for, a routine nothing calls is one question', () => {
    expect(said('3.9.0')).toContain('BR-003 The system shall process only the records where document number 1 and sales organization 1000 in “Read order”.');
    // `gs_order-lifsk IS INITIAL` names no value: it is asked with its routine, not once more by itself.
    const open = setOf('3.9.0').open.filter((o) => o.topic.startsWith('unreached'));
    expect(open.map((o) => o.question)).toEqual([
      "Is BR-002 (gs_order-auart = 'ZOR') still a requirement?",
      expect.stringContaining('NEVER_CALLED — never performed'),
    ]);
  });

  test('a run of 3.8.0 keeps its requirements', () => {
    expect(said('3.8.0').filter((s) => /^(?:BR|CHECK|UPLOAD)/.test(s))).toEqual([
      'CHECK_UPDATE The system shall update the sales order (VBAK) and create the log (ZLOG).',
      'BR-001 The system shall run “Delete old (ZOLD)” when net value above 100 (only inside the branch where update not selected, L18).',
      'UPLOAD The system shall update the file (ZFILE).',
    ]);
  });
});
