import { test, expect } from '@playwright/test';
import { buildBusinessStatements } from '../lib/abap/business-statement';
import { extractCodeInventory, extractDataCoupling, recommendArchitecture } from '../lib/abap/code-assessment';
import { deriveCounterCheckScenarios, scenarioDemonstrations } from '../lib/abap/counter-check';
import { readDemoSwitches } from '../lib/abap/demo-switches';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { readLuwStates } from '../lib/abap/luw-states';
import { splitSentences } from '../lib/abap/narrative-anchors';
import { buildProcessFactsFor } from '../lib/abap/process-facts';
import { buildProcessSkeleton } from '../lib/abap/process-skeleton';
import { readReachability } from '../lib/abap/reachability';
import { reachableWrites } from '../lib/abap/reachable-writes';
import { deriveReviewTasks } from '../lib/abap/review-tasks';
import { callsOfRun, tablesOfRun } from '../lib/abap/run-reading';
import { readStateMachine } from '../lib/abap/state-machine';

/**
 * Release 3.9.1, from the full review of 3.9.0: the engine says what the program shows. Every reading is checked with
 * the case it changes, a case that has to stay, and engine 3.9.0, which keeps what it signed.
 */

const abap = (...lines: string[]) => lines.join('\n');

test.describe('a pool runs nothing by itself, so its routines are called from outside', () => {
  const routine = ['FORM foo.', '  UPDATE zt SET a = 1 WHERE b = 2.', 'ENDFORM.'];
  const method = [
    'CLASS zcl_a DEFINITION PUBLIC.', '  PUBLIC SECTION.', '    METHODS run.', 'ENDCLASS.',
    'CLASS zcl_a IMPLEMENTATION.', '  METHOD run.', '    UPDATE zt SET a = 1 WHERE b = 2.', '  ENDMETHOD.', 'ENDCLASS.',
  ];
  const pools: Array<[string, string[]]> = [
    ['FUNCTION-POOL zfg MESSAGE-ID zz.', routine], ['TYPE-POOL zpool.', routine], ['PROGRAM zpool.', routine], ['REPORT zpool.', routine],
    ['CLASS-POOL MESSAGE-ID zz.', method], ['INTERFACE-POOL.', method],
  ];
  for (const [header, body] of pools) {
    test(header, () => {
      const source = abap(header, ...body);
      expect(readReachability(source).routines).toEqual([]);
      expect(buildProcessSkeleton(source).entries).toHaveLength(1);
    });
  }

  test('a program that runs by itself and never performs the FORM still leaves it unreached', () => {
    const source = abap('REPORT z.', 'START-OF-SELECTION.', '  WRITE 1.', ...routine);
    expect(readReachability(source).routines.map((r) => r.name)).toEqual(['FOO']);
  });
});

/* ------------------------------------------------------- readings from 3.9.1 */

type Reader = (engineVersion: string) => unknown;
const V390 = '3.9.0';
const V391 = '3.9.1';

/** `changed` reads differently from 3.9.1; `same` is the neighbouring case that must not move. */
function readsFrom391(title: string, changed: { read: Reader; before: unknown; now: unknown }, same: Array<{ read: Reader; is: unknown }> = []) {
  test(title, () => {
    expect(changed.read(V390), '3.9.0 keeps its reading').toEqual(changed.before);
    expect(changed.read(V391), '3.9.1').toEqual(changed.now);
    for (const { read, is } of same) {
      expect(read(V391)).toEqual(is);
      expect(read(V390)).toEqual(is);
    }
  });
}

const run = (...lines: string[]) => abap('REPORT z.', 'START-OF-SELECTION.', ...lines);

test.describe('what the program says step by step', () => {
  const texts = (source: string, line?: number): Reader => (v) =>
    buildBusinessStatements(source, { engineVersion: v }).filter((s) => line === undefined || s.anchors[0]?.lineStart === line).map((s) => s.text);
  const twoMethods = (second: string) => abap(
    'CLASS a DEFINITION PUBLIC.', 'PUBLIC SECTION.', 'METHODS: m1, m2.', 'ENDCLASS.', 'CLASS a IMPLEMENTATION.',
    'METHOD m1.', "CONSTANTS c_fm TYPE string VALUE 'BAPI_SALESORDER_CREATEFROMDAT2'.", 'CALL FUNCTION c_fm.', 'ENDMETHOD.',
    'METHOD m2.', `CONSTANTS ${second} TYPE string VALUE 'BAPI_PO_CREATE1'.`, `CALL FUNCTION ${second}.`, 'ENDMETHOD.', 'ENDCLASS.');
  const both = ['The step "Create sales order" runs.', 'The step "Create purchase order" runs.'];
  readsFrom391('a constant of one method does not name the call of another',
    { read: texts(twoMethods('c_fm')), before: [both[0], both[0]], now: both },
    [{ read: texts(twoMethods('c_other')), is: both }]);

  const macro = abap('REPORT z.', 'DEFINE say_done.', "  WRITE 'done'.", 'END-OF-DEFINITION.', 'START-OF-SELECTION.', '  COMMIT WORK.');
  readsFrom391('the body of a macro nobody calls is no step',
    { read: (v) => (texts(macro)(v) as string[]).length, before: 2, now: 1 });

  const empty = run('DATA lt_items TYPE TABLE OF mara.', "IF sy-batch = 'X'.", ' SELECT * FROM mara INTO TABLE lt_items.', 'ENDIF.', 'IF lt_items IS INITIAL.', " WRITE 'nothing'.", 'ENDIF.');
  readsFrom391('an empty table after a conditional read is not called a read without a hit',
    { read: texts(empty, 7), before: ['Without a hit, "nothing" is shown.'], now: ['If there are no materials, "nothing" is shown.'] });

  const update = run("IF sy-batch = 'X'.", " UPDATE vbak SET lifsk = 'X' WHERE vbeln = '1'.", 'ENDIF.');
  readsFrom391('a change by condition is said of the matching entry only',
    { read: texts(update, 3), before: ['If the background run is set, an entry is changed.'], now: ['If the background run is set, a matching entry is changed.'] });

  const output = run('DATA lv_sum TYPE i.', "WRITE: / 'Total:', lv_sum.");
  readsFrom391('an output in one chain is one statement',
    { read: (v) => (texts(output)(v) as string[]).length, before: 2, now: 1 });

  const listed = (...lines: string[]) => run("DATA lv_m TYPE matnr.", "IF sy-batch = 'X'.", " WRITE 'A'.", ...lines);
  const conditional = 'If the background run is set, A is shown.';
  readsFrom391('an output behind the ENDIF is not said together with the one inside',
    { read: texts(listed('ENDIF.', 'WRITE lv_m.')), before: [conditional, 'A and the material are shown.', 'A is shown. The output only proves that this point in the code was reached.'], now: [conditional, 'A is shown. The output only proves that this point in the code was reached.', 'The material is shown.'] });
  const together = 'If the background run is set, A is shown and the material is shown.';
  readsFrom391('two outputs inside one block stay one sentence with its condition',
    { read: texts(listed(' WRITE lv_m.', 'ENDIF.')), before: [together, 'A is shown. The output only proves that this point in the code was reached.'], now: [together] });
});

test.describe('which routine is called back, and what a call is', () => {
  const callbacks = (...lines: string[]): Reader => (v) => callsOfRun(abap(
    'REPORT z.', 'DATA gv_repid TYPE sy-repid.', 'START-OF-SELECTION.', 'gv_repid = sy-repid.', ...lines,
    "CALL FUNCTION 'REUSE_ALV_GRID_DISPLAY' EXPORTING i_callback_program = gv_repid i_callback_user_command = 'UC'.",
    'FORM uc USING a b.', ' UPDATE zt SET a = 1.', 'ENDFORM.'), v).callbacks.map((c) => c.to);
  const overwritten = { read: callbacks("gv_repid = 'OTHER'."), is: [] };
  readsFrom391('a value written only in a macro body does not decide the program',
    { read: callbacks('DEFINE m.', " gv_repid = 'OTHER'.", 'END-OF-DEFINITION.'), before: [], now: ['UC'] }, [overwritten]);
  readsFrom391('a value written on one way only does not rule the callback out',
    { read: callbacks("IF sy-batch = 'X'.", " gv_repid = 'OTHER'.", 'ENDIF.'), before: [], now: ['UC'] }, [overwritten]);

  const tasks = (...lines: string[]): Reader => (v) => deriveReviewTasks(run(...lines), { engineVersion: v }).tasks.map((t) => t.task.replace(/ at run time.*/, ''));
  readsFrom391('two kinds of call on one line are two questions',
    { read: tasks('CALL FUNCTION lv_target. CALL TRANSACTION lv_target.'), before: ['Name the function modules lv_target takes'], now: ['Name the function modules lv_target takes', 'Name the transactions lv_target takes'] },
    [{ read: tasks('CALL FUNCTION lv_target.'), is: ['Name the function modules lv_target takes'] }]);
  readsFrom391('CALL METHOD (class)->method asks for the class',
    { read: tasks('CALL METHOD (lv_class)->run( ).'), before: ['Name the methods lv_class takes'], now: ['Name the classes lv_class takes'] });
});

test.describe('the recommended architecture', () => {
  const recommend = (source: string) => (v: string) => recommendArchitecture(source, extractCodeInventory(source, v), extractDataCoupling(source, v), undefined, v);
  const target = (source: string): Reader => (v) => recommend(source)(v).architecture;
  readsFrom391('a call inside a text is no integration',
    { read: target(run("DATA(text) = |CALL FUNCTION 'RFC_READ_TABLE'|.")), before: 'integration', now: 'rap' },
    [{ read: target(run("CALL FUNCTION 'RFC_READ_TABLE' DESTINATION 'X'.")), is: 'integration' }]);
  readsFrom391('code that decides on its data is not called code without logic',
    { read: target(abap('FORM f.', 'SELECT SINGLE * FROM mara INTO ls.', "IF ls-mtart = 'X'.", ' p = 1.', 'ENDIF.', 'ENDFORM.')), before: 'retire', now: 'rap' });
  test('the default does not claim table access nobody found', () => {
    const plain = abap('REPORT z.', 'DATA a TYPE i.', ...Array(40).fill('a = a + 1.'));
    expect(recommend(plain)(V390).justification).toContain('based on standard table access patterns');
    expect(recommend(plain)(V391).justification).toContain('No table access');
  });
});

test.describe('counter-check scenarios', () => {
  const blocked = (condition: string): Reader => (v) => deriveCounterCheckScenarios(
    abap('REPORT z.', 'DATA lo_order TYPE REF TO zcl_o.', 'START-OF-SELECTION.', `IF ${condition}.`, ' UPDATE zt SET a = 1.', 'ENDIF.'), v)
    .scenarios.map((s) => s.blocked?.reason ?? null);
  const partly = ['condition-partly-read', 'condition-partly-read'];
  readsFrom391('the arrow of a component is no comparison',
    { read: blocked("lo_order->status = 'X'"), before: partly, now: [null, null] },
    [{ read: blocked("lo_order->status = 'X' AND lo_order->a = gv_b"), is: partly }]);

  test('a passed case of a rule without a field says why it is no evidence', () => {
    const [scenario] = deriveCounterCheckScenarios(run("IF lo_order->status = 'X'.", ' UPDATE zt SET a = 1.', 'ENDIF.'), V391).scenarios;
    const receipt = { verdicts: [{ id: 'T1', status: 'Passed' }] } as unknown as Parameters<typeof scenarioDemonstrations>[2];
    const { refused } = scenarioDemonstrations([{ ...scenario, blocked: null, capabilityKey: null }], [{ scenarioId: scenario.id, caseId: 'T1', source: 'test' }], receipt);
    expect(refused.map((r) => [r.reason, r.verdict])).toEqual([['no-capability', 'Passed']]);
    expect(refused[0].detail).not.toContain('cannot be run');
  });
});

test.describe('demo data', () => {
  const cases = (end: string): Reader => (v) => readDemoSwitches(abap(
    'REPORT z.', 'PARAMETERS p TYPE i.', 'START-OF-SELECTION.', 'PERFORM fill.', 'FORM fill.', 'CASE p.',
    ...['A', 'B', 'C', 'D', 'E'].map((c, i) => `WHEN ${i + 1}.\n CLEAR gs. gs-kunnr = '${c}'. APPEND gs TO gt_orders.`), end), v)?.cases.length ?? 0;
  readsFrom391('the last statement of a cut-off CASE is read too',
    { read: cases(' PERFORM post_order.'), before: 1, now: 0 }, [{ read: cases('ENDCASE.\nENDFORM.'), is: 1 }]);
});

test.describe('findings', () => {
  const findings = (source: string, v: string) => buildAbapEvidence(source, 'z.abap', 'private', undefined, v).findings;
  const reviews = (...lines: string[]): Reader => (v) => findings(abap('REPORT z.', ...lines), v).filter((f) => f.kind === 'security-review').map((f) => f.lineStart);

  test('the finding on a write names what can happen, not that it always does', () => {
    const impact = (v: string) => findings(run('UPDATE mara SET a = 1.'), v).find((f) => f.kind === 'standard-table-write')?.cleanCoreImpact;
    expect(impact(V390)).toContain('blocks upgrades completely');
    expect(impact(V391)).toContain('can break when SAP changes the table');
  });
  const classic = (source: string): Reader => (v) => findings(source, v).filter((f) => f.kind === 'classic-api').map((f) => f.snippet);
  readsFrom391('of two statements on a line the one that names the class is quoted',
    { read: classic(run("DATA lx TYPE REF TO cl_http_client. WRITE 'unrelated'.")), before: ["WRITE 'unrelated'"], now: ['DATA lx TYPE REF TO cl_http_client'] },
    [{ read: classic(run('DATA lx TYPE REF TO cl_http_client.')), is: ['DATA lx TYPE REF TO cl_http_client'] }]);

  const start = ['PARAMETERS p TYPE string.', 'PARAMETERS c TYPE c.', 'START-OF-SELECTION.'];
  const check = (name: string) => `CALL FUNCTION 'FILE_VALIDATE_NAME' EXPORTING logical_filename = 'Z' CHANGING physical_filename = ${name}.`;
  const open = (name: string) => `OPEN DATASET ${name} FOR INPUT IN TEXT MODE ENCODING DEFAULT.`;
  const checked = { read: reviews(...start, check('p'), open('p')), is: [] };
  readsFrom391('each of two checks on one line is read with what follows it',
    { read: (v) => (reviews('START-OF-SELECTION.', "AUTHORITY-CHECK OBJECT 'A' ID 'ACTVT' FIELD '01'. AUTHORITY-CHECK OBJECT 'B' ID 'ACTVT' FIELD '01'.", 'IF sy-subrc <> 0.', ' MESSAGE e001(z).', 'ENDIF.')(v) as number[]).length, before: 2, now: 1 });
  readsFrom391('a check covers the field it was given',
    { read: reviews(...start, 's-a = p.', 's-b = p.', check('s-a'), open('s-b')), before: [], now: [8] },
    [checked, { read: reviews(...start, 's-a = p.', check('s-a'), open('s-a')), is: [] }]);
  readsFrom391('a check covers the ways that run through it',
    { read: reviews(...start, "IF c = 'X'.", check('p'), 'ENDIF.', open('p')), before: [], now: [8] },
    [checked, { read: reviews(...start, "IF c = 'X'.", check('p'), open('p'), 'ENDIF.'), is: [] }, { read: reviews(...start, 'TRY.', check('p'), 'CATCH cx_root.', 'ENDTRY.', open('p')), is: [] }]);
  readsFrom391('a field symbol holds what it was assigned',
    { read: reviews(...start, 'ASSIGN p TO <w>.', 'SELECT * FROM kna1 INTO TABLE lt WHERE (<w>).'), before: [], now: [6] },
    [{ read: reviews(...start, "v = 'a = 1'.", 'ASSIGN v TO <w>.', 'SELECT * FROM kna1 INTO TABLE lt WHERE (<w>).'), is: [] }]);

  const writes = (...lines: string[]): Reader => (v) => {
    const source = run(...lines);
    const facts = buildProcessFactsFor(source, v);
    return reachableWrites({ source, statements: facts.statements, graph: facts.calls, engineVersion: v })?.map((w) => w.object);
  };
  readsFrom391('a write that never runs is told from the IF on the same line',
    { read: writes('IF 1 = 2. UPDATE mara SET a = 1. ENDIF.'), before: ['MARA'], now: [] },
    [{ read: writes('IF p = 2. UPDATE mara SET a = 1. ENDIF.'), is: ['MARA'] }]);
});

test.describe('units of work', () => {
  const model = (...lines: string[]) => (v: string) => readLuwStates(buildProcessFactsFor(run(...lines), v), { reads352Fixes: true, reads391: v === V391 });
  const waits = (...lines: string[]): Reader => (v) => model(...lines)(v).events.map((e) => e.andWait);
  const states = (...lines: string[]): Reader => (v) => model("CALL FUNCTION 'Z_U' IN UPDATE TASK.", ...lines)(v).registrations.flatMap((r) => r.outcomes.map((o) => o.state));
  const readsResult = (...lines: string[]): Reader => (v) => model(...lines)(v).events.map((e) => e.subrcRead);

  readsFrom391('WAIT inside a text is no parameter',
    { read: waits("CALL FUNCTION 'BAPI_TRANSACTION_COMMIT' EXPORTING text = 'WAIT = abap_true'."), before: [null], now: [false] },
    [{ read: waits("CALL FUNCTION 'BAPI_TRANSACTION_COMMIT' EXPORTING wait = 'X'."), is: [true] }]);
  readsFrom391('nothing behind an EXIT runs in its round',
    { read: states('LOOP AT lt INTO ls.', ' EXIT.', ' COMMIT WORK.', 'ENDLOOP.'), before: ['dispatched'], now: [] },
    [
      { read: states('LOOP AT lt INTO ls.', ' COMMIT WORK.', 'ENDLOOP.'), is: ['dispatched'] },
      { read: states("LOOP AT lt INTO ls.", " IF ls = 'X'.", '  EXIT.', ' ENDIF.', ' COMMIT WORK.', 'ENDLOOP.'), is: ['dispatched'] },
      { read: states('LOOP AT lt INTO ls.', ' EXIT.', 'ENDLOOP.', 'COMMIT WORK.'), is: ['dispatched'] },
    ]);
  readsFrom391('AND RETURN inside a text does not bring the SUBMIT back',
    { read: states("SUBMIT zrep WITH p_note = 'AND RETURN'.", 'COMMIT WORK.'), before: ['dispatched'], now: [] },
    [{ read: states('SUBMIT zrep AND RETURN.', 'COMMIT WORK.'), is: ['dispatched'] }]);
  readsFrom391('sy-subrc inside a text is not read',
    { read: readsResult('COMMIT WORK AND WAIT.', "WRITE: / 'sy-subrc'."), before: [true], now: [false] },
    [{ read: readsResult('COMMIT WORK AND WAIT.', 'WRITE |{ sy-subrc }|.'), is: [true] }]);
});

test.describe('the map', () => {
  const entries = (definition: string): Reader => (v) => buildProcessSkeleton(abap(
    `CLASS c DEFINITION ${definition}.`, 'PUBLIC SECTION.', 'METHODS run.', 'ENDCLASS.',
    'CLASS c IMPLEMENTATION.', 'METHOD run.', 'UPDATE zt SET a = 1.', 'ENDMETHOD.', 'ENDCLASS.'), { engineVersion: v }).entries.length;
  readsFrom391('CREATE PUBLIC does not make a class global',
    { read: entries('CREATE PUBLIC'), before: 1, now: 0 }, [{ read: entries('PUBLIC CREATE PUBLIC'), is: 1 }, { read: entries('FINAL'), is: 0 }]);

  const joins = (condition: string, body: (task: string) => string): Reader => (v) => buildProcessSkeleton(abap(
    'REPORT z.', 'DATA gv_a TYPE c.', 'DATA gv_b TYPE c.', 'DATA gv_done TYPE i.', 'START-OF-SELECTION.',
    "CALL FUNCTION 'Z_A' STARTING NEW TASK 'A' PERFORMING done_a ON END OF TASK.",
    "CALL FUNCTION 'Z_B' STARTING NEW TASK 'B' PERFORMING done_b ON END OF TASK.",
    `WAIT UNTIL ${condition}.`, 'UPDATE zt SET a = 1.',
    'FORM done_a USING t.', " RECEIVE RESULTS FROM FUNCTION 'Z_A'.", body('a'), 'ENDFORM.',
    'FORM done_b USING t.', " RECEIVE RESULTS FROM FUNCTION 'Z_B'.", body('b'), 'ENDFORM.'), { engineVersion: v })
    .nodes.filter((n) => n.kind === 'parallel-gateway').length;
  const own = (task: string) => ` gv_${task} = 'X'.`;
  const meets = [{ read: joins("gv_a = 'X' AND gv_b = 'X'", own), is: 2 }, { read: joins('gv_done = 2', () => ' gv_done = gv_done + 1.'), is: 2 }];
  readsFrom391('a WAIT that one task fulfils brings no parallel paths together', { read: joins("gv_a = 'X'", own), before: 2, now: 1 }, meets);
  readsFrom391('a WAIT with OR brings no parallel paths together', { read: joins("gv_a = 'X' OR gv_b = 'X'", own), before: 2, now: 1 }, meets);
});

test.describe('states and tables', () => {
  const machine = (first: string, second: string): Reader => (v) => readStateMachine(abap(
    'CLASS zcl DEFINITION PUBLIC.', 'PUBLIC SECTION.', 'METHODS: submit, approve.', 'PRIVATE SECTION.', 'DATA ms_req TYPE zreq.', 'ENDCLASS.', 'CLASS zcl IMPLEMENTATION.',
    ...([['submit', first, 'S', 'N'], ['approve', second, 'A', 'S']].flatMap(([method, name, value, from]) => [
      `METHOD ${method}.`, `CONSTANTS ${name} TYPE c VALUE '${value}'.`, `IF ms_req-status <> '${from}'.`, 'RAISE EXCEPTION TYPE cx_x.', 'ENDIF.',
      `ms_req-status = ${name}.`, 'UPDATE zreq SET status = ms_req-status WHERE id = ms_req-id.', 'ENDMETHOD.'])), 'ENDCLASS.'),
  undefined, { reads391: v === V391 })?.transitions.map((t) => [t.from, t.to]) ?? null;
  const path = [[['N'], 'S'], [['S'], 'A']];
  readsFrom391('two methods may each have a constant of the same name', { read: machine('c_new', 'c_new'), before: null, now: path }, [{ read: machine('c_s', 'c_a'), is: path }]);

  const tables = (source: string): Reader => (v) => {
    const read = tablesOfRun(source, v);
    return [read.dependencies.map((d) => `${d.table} ${d.access}`), read.unresolved.map((u) => u.expression)];
  };
  const macros = (depth: number) => abap('REPORT z.', ...Array.from({ length: depth }, (_, k) => depth - k).flatMap((k) => [
    `DEFINE m${k}.`, k === depth ? ' SELECT * FROM kna1 INTO TABLE lt.' : ` m${k + 1}.`, 'END-OF-DEFINITION.']), 'START-OF-SELECTION.', 'm1.');
  readsFrom391('a macro nested deeper than the reader follows is named, not dropped',
    { read: tables(macros(5)), before: [[], []], now: [[], ['M5']] }, [{ read: tables(macros(2)), is: [['KNA1 read'], []] }]);
  const sql = (text: string) => tables(run('DATA lo TYPE REF TO cl_sql_statement.', `lo->execute_update( '${text}' ).`));
  readsFrom391('MERGE reads the table behind USING',
    { read: sql('MERGE INTO ZCACHE USING KNA1 ON ( a = b ) WHEN MATCHED THEN UPDATE SET x = 1'), before: [['ZCACHE write'], []], now: [['ZCACHE write', 'KNA1 read'], []] },
    [{ read: sql('MERGE INTO ZCACHE USING DUMMY ON ( a = b ) WHEN MATCHED THEN UPDATE SET x = 1'), is: [['ZCACHE write'], []] }]);
});

test('a marker behind the full stop belongs to the sentence before it', () => {
  expect(splitSentences('The program reads customer data. [CC-001] It then checks the limit.').map((s) => (typeof s === 'string' ? s : (s as { text: string }).text).trim()))
    .toEqual(['The program reads customer data. [CC-001]', 'It then checks the limit.']);
});
