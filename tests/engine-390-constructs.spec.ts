import { test, expect } from '@playwright/test';
import { buildAbapEvidence, type AbapEvidenceReport } from '@/lib/abap/evidence-model';
import { routeExtensibility } from '@/lib/abap/extensibility-router';
import { readConstructs } from '@/lib/abap/construct-findings';
import { findingRows, noLevelReason } from '@/lib/findings-view';
import { scoreBreakdown } from '@/lib/clean-core-score';
import { scoreRuleFor } from '@/lib/score-rule';
import { getSapObjectStates } from '@/lib/abap/catalog-service';
import { allKinds } from '@/lib/engine4/statement-kinds';
import { KIND_VERDICTS, SUBJECTS, verdictOf } from '@/lib/engine4/statement-verdicts';
import { RISKS } from '@/lib/engine4/runtime-risks';

/**
 * Engine 3.9.0, the statement inventory (`lib/abap/construct-findings.ts`): every statement of a program is answered —
 * by a finding, a note, a named gap, or as allowed. Each case is minimal ABAP of its own, with the counter-example
 * that has to stay quiet.
 */
const read = (code: string, version = '3.9.0'): AbapEvidenceReport => buildAbapEvidence(code, 'ZT.abap', 'private', undefined, version);
const report = (body: string) => `REPORT zt.\nSTART-OF-SELECTION.\n${body}`;
/** Titles of the findings of a kind, with their lines. */
const titles = (r: AbapEvidenceReport, ...kinds: string[]) => r.findings.filter((f) => kinds.includes(f.kind)).map((f) => `${f.title} @${(f.lines ?? [f.lineStart]).join(',')}`);
const risks = (body: string) => titles(read(report(body)), 'runtime-risk');
const statements = (body: string) => titles(read(report(body)), 'classic-statement');
const gaps = (r: AbapEvidenceReport) => r.coverage.unassessed.map((g) => `${g.gap}@${g.line}`);

test.describe('the table', () => {
  test('every statement kind has exactly one entry, and what an entry says exists', () => {
    expect(Object.keys(KIND_VERDICTS).sort()).toEqual([...allKinds()].sort());
    for (const [kind, entry] of Object.entries(KIND_VERDICTS)) {
      for (const e of [entry, ...(entry.forms ?? [])]) {
        if (e.subject) expect(SUBJECTS[e.subject], kind).toBeTruthy();
        // An entry that is not allowed says why, or names who reports it; only an unknown word does neither (a gap does).
        else if (e.verdict !== 'allowed' && kind !== 'Unknown') expect(e.reportedBy, kind).toBeTruthy();
      }
    }
  });

  test('every subject has its sentence, and a class it calls released is released in SAP\'s file', () => {
    for (const [key, s] of [...Object.entries(SUBJECTS), ...Object.entries(RISKS)]) {
      for (const text of [s.why, s.by]) expect(text, key).toMatch(/^[A-Z].*\.$/);
      for (const name of s.released ?? []) expect(getSapObjectStates(name).releaseState, `${key}: ${name}`).toBe('released');
    }
  });

  test('a statement the table leaves to an older detector is really reported by it', () => {
    const samples: Record<string, string> = {
      dynpro: 'CALL SCREEN 100.', submit: 'SUBMIT zx AND RETURN.', 'commit-work': 'COMMIT WORK.', 'native-sql': 'EXEC SQL.\n  DELETE FROM zx\nENDEXEC.',
      'dataset-io': 'OPEN DATASET lv_f FOR INPUT IN TEXT MODE ENCODING DEFAULT.', 'update-task': "CALL FUNCTION 'Z_X' IN UPDATE TASK.",
      'parallel-processing': "CALL FUNCTION 'Z_X' STARTING NEW TASK 'A'.", 'authority-check': "AUTHORITY-CHECK OBJECT 'S_TCODE' ID 'TCD' FIELD 'VA01'.",
      enhancement: 'GET BADI lo_badi.',
    };
    const named = new Set(Object.values(KIND_VERDICTS).flatMap((e) => [e, ...(e.forms ?? [])]).flatMap((e) => (e.reportedBy ? [e.reportedBy] : [])));
    expect([...named].sort()).toEqual(Object.keys(samples).sort());
    for (const [kind, code] of Object.entries(samples)) expect(read(report(code)).findings.map((f) => f.kind), code).toContain(kind);
  });
});

test.describe('statements ABAP Cloud does not have', () => {
  const CASES: Array<[string, string, string]> = [
    ['list output', "WRITE: / 'a', 'b'.\nULINE.", 'Classic list output (WRITE) @3,4'],
    ['a message to the user', "MESSAGE 'x' TYPE 'S'.", 'Message shown to the user (MESSAGE) @3'],
    ['ABAP memory', "EXPORT lt FROM lt TO MEMORY ID 'A'.\nIMPORT lt TO lt FROM MEMORY ID 'A'.", 'ABAP memory (EXPORT and IMPORT … MEMORY ID) @3,4'],
    ['SAP memory', "SET PARAMETER ID 'AUN' FIELD lv.\nGET PARAMETER ID 'AUN' FIELD lv.", 'SAP memory (SET and GET PARAMETER ID) @3,4'],
    ['a data cluster', "EXPORT lt TO DATABASE indx(zz) ID 'K'.", 'Data cluster (EXPORT and IMPORT … DATABASE, SHARED MEMORY) @3'],
    ['transactional RFC', "CALL FUNCTION 'Z_X' IN BACKGROUND TASK.", 'Transactional RFC (IN BACKGROUND TASK) @3'],
    ['a customer exit', "CALL CUSTOMER-FUNCTION '001'.", 'Customer exit (CALL CUSTOMER-FUNCTION) @3'],
    ['a foreign subroutine', 'PERFORM f IN PROGRAM zother.\nPERFORM g(zother).', 'Subroutine of another program (PERFORM … IN PROGRAM) @3,4'],
    ['a subroutine at the commit', 'PERFORM f ON COMMIT.', 'Subroutine run at the commit (PERFORM … ON COMMIT, ON ROLLBACK) @3'],
    ['foreign program memory', "ASSIGN ('(SAPMV45A)VBAK') TO <fs>.", "Access to the variables of another program (ASSIGN '(PROGRAM)FIELD') @3"],
    ['a kernel call', "CALL 'SYSTEM' ID 'COMMAND' FIELD lv.", "Call of a system function (CALL '…') @3"],
    ['OLE', "CREATE OBJECT lo 'EXCEL.APPLICATION'.", "Office automation on the user's PC (OLE) @3"],
  ];
  for (const [name, code, expected] of CASES) test(name, () => expect(statements(code)).toEqual([expected]));

  test('the forms ABAP Cloud has stay quiet', () => {
    expect(statements([
      "MESSAGE e001(zx) INTO lv.", "MESSAGE e001(zx) RAISING failed.", 'EXPORT lt FROM lt TO DATA BUFFER lv_x.', 'IMPORT lt TO lt FROM DATA BUFFER lv_x.',
      'WRITE lv TO lv_c.', 'PERFORM f.', 'PERFORM f IN PROGRAM (sy-repid).', 'PERFORM f IN PROGRAM zt.', 'ASSIGN lv TO <fs>.', 'CREATE OBJECT lo EXPORTING iv = 1.',
      'LOOP AT lt INTO ls.', 'ENDLOOP.', 'MODIFY lt FROM ls INDEX 1.',
    ].join('\n'))).toEqual([]);
  });

  test('screens are findings of the kind classic screens have, and LEAVE TO TRANSACTION names its transaction', () => {
    const r = read(report("SET SCREEN 0.\nLEAVE SCREEN.\nLEAVE TO TRANSACTION 'FB03'."));
    expect(titles(r, 'dynpro')).toEqual(['Screen control (SET SCREEN, LEAVE SCREEN, GUI status) @3,4', 'SAP GUI navigation to transaction FB03 @5']);
    expect(r.findings.find((f) => f.objectName === 'FB03')?.objectType).toBe('Transaction Code');
  });

  test('every way to end the transaction is a boundary of its own', () => {
    const r = read(report("COMMIT WORK.\nROLLBACK WORK.\nSET UPDATE TASK LOCAL.\nCALL FUNCTION 'BAPI_TRANSACTION_COMMIT'.\nCALL FUNCTION 'BAPI_TRANSACTION_ROLLBACK'.\nCALL FUNCTION 'DB_COMMIT'."));
    expect(r.findings.filter((f) => f.kind === 'commit-work').map((f) => f.lineStart)).toEqual([3, 4, 5, 6, 7, 8]);
    // Each is said once: no second finding calls the module unlisted.
    expect(r.findings.filter((f) => f.kind === 'unreleased-api')).toEqual([]);
    const route = routeExtensibility(r, 'private', '3.9.0');
    expect(JSON.stringify(route)).toContain('the explicit transaction control (COMMIT WORK, ROLLBACK WORK, SET UPDATE TASK LOCAL, BAPI_TRANSACTION_COMMIT');
    expect(JSON.stringify(routeExtensibility(read(report('COMMIT WORK.')), 'private', '3.9.0'))).toContain('the explicit COMMIT WORK (1×)');
  });
});

test.describe('risks at run time', () => {
  test('a read in a loop, here or through the routine the loop calls; not the loop\'s own read', () => {
    expect(risks('LOOP AT lt INTO ls.\n  SELECT SINGLE matnr FROM mara INTO lv WHERE matnr = ls-matnr.\nENDLOOP.')).toEqual(['Database read inside a loop @4']);
    expect(risks('LOOP AT lt INTO ls.\n  PERFORM f.\nENDLOOP.\nFORM f.\n  SELECT SINGLE matnr FROM mara INTO lv WHERE matnr = ls-matnr.\nENDFORM.')).toEqual(['Database read inside a loop @4']);
    expect(risks('SELECT matnr FROM mara INTO lv.\n  lt_n = lt_n + 1.\nENDSELECT.\nLOOP AT lt INTO ls.\n  READ TABLE lt_m INTO lm WITH KEY matnr = ls-matnr.\nENDLOOP.')).toEqual([]);
  });

  const FAE = 'SELECT matnr FROM mara INTO TABLE lt_m FOR ALL ENTRIES IN lt WHERE matnr = lt-matnr.';
  const EMPTY = /^FOR ALL ENTRIES/;
  test('FOR ALL ENTRIES needs a check, and every way to write one counts', () => {
    expect(risks(FAE)).toEqual(['FOR ALL ENTRIES without a check for an empty table @3']);
    // Counting the rows is no check until something reads the count.
    expect(risks(`DESCRIBE TABLE lt LINES lv_n.\n${FAE}`).filter((t) => EMPTY.test(t))).toHaveLength(1);
    for (const guarded of [
      `IF lt IS NOT INITIAL.\n${FAE}\nENDIF.`, `CHECK lt[] IS NOT INITIAL.\n${FAE}`, `IF lines( lt ) > 0.\n${FAE}\nENDIF.`,
      `DESCRIBE TABLE lt LINES lv_n.\nIF lv_n > 0.\n${FAE}\nENDIF.`,
      `SELECT matnr FROM marc INTO TABLE lt.\nIF sy-subrc <> 0.\n  RETURN.\nENDIF.\n${FAE}`,
      `APPEND ls TO lt.\n${FAE}`,
      `LOOP AT lt INTO ls.\n${FAE}\nENDLOOP.`,
    ]) expect(risks(guarded).filter((t) => EMPTY.test(t)), guarded).toEqual([]);
  });

  test('a parameter is checked by its callers, all of them', () => {
    const form = `FORM f USING it TYPE tt.\n  SELECT matnr FROM mara INTO TABLE lt_m FOR ALL ENTRIES IN it WHERE matnr = it-matnr.\nENDFORM.`;
    const checked = 'IF lt IS NOT INITIAL.\n  PERFORM f USING lt.\nENDIF.';
    expect(risks(`${checked}\n${form}`)).toEqual([]);
    expect(risks(`${checked}\nPERFORM f USING lt_other.\n${form}`)).toHaveLength(1);
  });

  test('rows without an order, database locks, waiting', () => {
    expect(risks('SELECT matnr FROM mara INTO TABLE lt UP TO 5 ROWS.')).toEqual(['UP TO n ROWS without ORDER BY @3']);
    expect(risks('SELECT matnr FROM mara INTO TABLE lt UP TO 5 ROWS ORDER BY matnr.\nSELECT COUNT(*) FROM mara UP TO 1 ROWS.')).toEqual([]);
    expect(risks("SELECT SINGLE FOR UPDATE * FROM mara INTO ls WHERE matnr = 'A'.\nWAIT UP TO 2 SECONDS.")).toEqual(['Database lock with SELECT … FOR UPDATE @3', 'Program waits (WAIT) @4']);
  });

  test('a commit while a cursor is open; WITH HOLD keeps it', () => {
    const CURSOR = /cursor is open/;
    const fetch = (open: string) => `OPEN CURSOR ${open} FOR SELECT matnr FROM mara.\nDO.\n  FETCH NEXT CURSOR c1 INTO TABLE lt PACKAGE SIZE 10.\n  IF sy-subrc <> 0.\n    EXIT.\n  ENDIF.\n  CALL FUNCTION 'DB_COMMIT'.\nENDDO.`;
    expect(risks('SELECT matnr FROM mara INTO lv.\n  COMMIT WORK.\nENDSELECT.').some((t) => CURSOR.test(t))).toBe(true);
    expect(risks(fetch('c1')).some((t) => CURSOR.test(t))).toBe(true);
    expect(risks(fetch('WITH HOLD c1')).some((t) => CURSOR.test(t))).toBe(false);
    expect(risks('LOOP AT lt INTO ls.\n  COMMIT WORK.\nENDLOOP.')).toEqual([]);
  });

  test('a table read and changed without a lock; a lock object, or no read, silences it', () => {
    const change = "SELECT SINGLE * FROM mara INTO ls WHERE matnr = lv.\nUPDATE mara SET mtart = 'X' WHERE matnr = lv.";
    const r = read(report(change)).findings.find((f) => f.kind === 'runtime-risk')!;
    expect([r.title, r.severity, r.lineStart]).toEqual(['Table is read and changed without a lock (MARA)', 'High', 4]);
    expect(read(report(change.replaceAll('mara', 'zown'))).findings.find((f) => f.kind === 'runtime-risk')?.severity).toBe('Medium');
    expect(risks(`CALL FUNCTION 'ENQUEUE_EMMARAE'.\n${change}`)).toEqual([]);
    expect(risks("UPDATE mara SET mtart = 'X' WHERE matnr = lv.\nINSERT zlog FROM ls_log.")).toEqual([]);
  });

  test('what runs is chosen at run time, unless the source settles the name', () => {
    expect(risks('CALL FUNCTION iv_fm.\nCREATE OBJECT lo TYPE (iv_class).\nCALL METHOD lo->(iv_method).')).toEqual(['Called function module is chosen at run time @3', 'Class or method is chosen at run time @4,5']);
    expect(risks("DATA lv_fm TYPE funcname.\nlv_fm = 'Z_X'.\nCALL FUNCTION lv_fm.")).toEqual([]);
    expect(risks("CALL FUNCTION 'Z_X' DESTINATION lv_dest.")).toEqual(['System that is called is chosen at run time @3']);
    expect(risks("CALL FUNCTION 'Z_X' DESTINATION 'NONE'.")).toEqual([]);
    expect(risks("CALL FUNCTION 'IDOC_INPUT_ORDERS'.")).toEqual(['IDoc inbound function called directly (IDOC_INPUT_ORDERS) @3']);
  });

  test('two programs in one upload do not answer for each other', () => {
    const one = report("SELECT SINGLE * FROM zown INTO ls.\nUPDATE zown FROM ls.");
    const other = report("CALL FUNCTION 'ENQUEUE_EZOWN'.\nCHECK lt IS NOT INITIAL.").replace('zt', 'zu');
    expect(titles(read(`${one}\n${other}`), 'runtime-risk')).toEqual(titles(read(one), 'runtime-risk'));
  });
});

test.describe('grouping, reachability and macros', () => {
  const lists = report("PERFORM a.\nWRITE 'x'.\nWRITE 'y'.\nFORM a.\n  WRITE 'z'.\nENDFORM.\nFORM dead.\n  WRITE 'w'.\nENDFORM.");
  test('one finding per subject and routine with every line; one row in the list', () => {
    const r = read(lists);
    expect(titles(r, 'classic-statement')).toEqual(['Classic list output (WRITE) @4,5', 'Classic list output (WRITE) @7', 'Classic list output (WRITE) @10']);
    expect(findingRows(r.findings).filter((x) => x.finding.kind === 'classic-statement').map((x) => x.lines)).toEqual([[4, 5, 7, 10]]);
    expect(r.findings.map((f) => f.id)).toEqual(r.findings.map((_, i) => `CC-${String(i + 1).padStart(3, '0')}`));
  });

  test('a construct in a routine nothing calls carries the mark and costs nothing', () => {
    const r = read(lists);
    expect(r.findings.filter((f) => f.uncalled).map((f) => f.lineStart)).toEqual([10]);
    const line = scoreBreakdown(r.findings, 0, scoreRuleFor('private', '3.9.0')).lines.find((l) => l.kind === 'classic-statement');
    expect([line?.count, line?.points]).toEqual([2, 6]);
  });

  test('code behind a constant gate is a group of its own', () => {
    const r = read(`REPORT zt.\nCONSTANTS c_test TYPE c VALUE ' '.\nSTART-OF-SELECTION.\nWRITE 'a'.\nIF c_test = 'X'.\n  WRITE 'b'.\nENDIF.`);
    expect(r.findings.filter((f) => f.kind === 'classic-statement').map((f) => [f.lineStart, !!f.unreachable])).toEqual([[4, false], [6, true]]);
  });

  test('a macro is answered where it is used, and is no gap; one that is not defined here is', () => {
    const macro = "REPORT zt.\nDEFINE m_out.\n  WRITE &1.\nEND-OF-DEFINITION.\nSTART-OF-SELECTION.\nm_out 'a'.\nm_out 'b'.";
    expect(titles(read(macro), 'classic-statement')).toEqual(['Classic list output (WRITE) @6,7']);
    expect(gaps(read(macro))).toEqual([]);
    const missing = read(report('m_other lv_a lv_b.'));
    expect(gaps(missing)).toEqual(['macro@3']);
    expect(missing.coverage.unassessed[0].why).toContain('M_OTHER is no ABAP statement');
    // A macro that calls what it is given does not say what runs.
    expect(gaps(read('REPORT zt.\nDEFINE m_call.\n  CALL FUNCTION &1.\nEND-OF-DEFINITION.\nSTART-OF-SELECTION.\nm_call lv_fm.'))).toContain('macro@6');
  });
});

test.describe('what stays not assessed', () => {
  test('a list, and an SAP module neither file lists, are findings and no gap', () => {
    const r = read(report("WRITE 'x'.\nCALL FUNCTION 'ENQUEUE_EVVBAKE'.\nCALL FUNCTION 'CONVERT_TO_LOCAL_CURRENCY'."));
    expect(r.coverage.complete).toBe(true);
    expect(r.findings.filter((f) => f.kind === 'unreleased-api').map((f) => [f.objectName, f.severity])).toEqual([['ENQUEUE_EVVBAKE', 'Low'], ['CONVERT_TO_LOCAL_CURRENCY', 'Medium']]);
    expect(r.findings.find((f) => f.objectName === 'ENQUEUE_EVVBAKE')?.recommendation).toContain('CL_ABAP_LOCK_OBJECT_FACTORY');
  });

  test('a customer module is open only when its source was not uploaded', () => {
    const own = "FUNCTION z_own.\n  WRITE 'x'.\nENDFUNCTION.\nFUNCTION z_call.\n  CALL FUNCTION 'Z_OWN'.\n  CALL FUNCTION 'Z_ELSEWHERE'.\n  CALL FUNCTION 'Z_UPDATE' IN UPDATE TASK.\nENDFUNCTION.";
    const r = read(own);
    expect(gaps(r)).toEqual(['local-function-call@6', 'local-function-call@7']);
    expect(r.coverage.unassessed[0].why).toContain('The source of function module Z_ELSEWHERE is not part of this upload');
  });

  test('what only ATC can say, old forms and the program\'s shape are notes, never findings', () => {
    const r = read("REPORT zt.\nTABLES mara.\nDATA lo TYPE REF TO cl_abap_typedescr.\nSTART-OF-SELECTION.\nCALL TRANSFORMATION id SOURCE a = b RESULT XML c.\nSELECT matnr FROM mara INTO TABLE lt %_HINTS HDB 'X'.");
    expect(r.notes?.map((n) => [n.kind, n.lines])).toEqual([['program-structure', [1, 4]], ['obsolete-statement', [2]], ['atc-check', [5, 6]], ['type-services', [3]]]);
    expect(r.notes?.find((n) => n.kind === 'atc-check')?.text).toContain('database hint (%_HINTS)');
    expect(titles(r, 'classic-statement', 'runtime-risk')).toEqual([]);
  });
});

test('a finding about a statement has no level and never names another statement', () => {
  const r = read(report("WRITE 'x'.\nROLLBACK WORK.\nLEAVE TO TRANSACTION 'FB03'."));
  const reasons = r.findings.filter((f) => !f.objectName && f.kind !== 'runtime-risk').map((f) => [f.kind, noLevelReason(f)] as const);
  expect(reasons.length).toBeGreaterThanOrEqual(2);
  for (const [, reason] of reasons) {
    expect(reason?.kind).toBe('statement');
    expect(reason?.detail).not.toMatch(/COMMIT WORK|CALL SCREEN/);
  }
  expect(noLevelReason({ kind: 'commit-work', snippet: 'COMMIT WORK AND WAIT.' })?.detail).toContain('statement COMMIT WORK itself');
});

test('a run of 3.8.0 reads as before', () => {
  const code = report("WRITE 'x'.\nROLLBACK WORK.\nWAIT UP TO 1 SECONDS.\nLEAVE TO TRANSACTION 'FB03'.\nCALL FUNCTION 'BAPI_TRANSACTION_COMMIT'.\nCREATE OBJECT lo TYPE (iv_class).");
  const r = read(code, '3.8.0');
  expect(r.findings).toEqual([]);
  expect(r.notes).toBeUndefined();
  expect(gaps(r)).toEqual(['classic-list-output@3', 'local-function-call@7']);
});

test('the reader itself says nothing about a program without such a statement', () => {
  const r = readConstructs('CLASS zcl DEFINITION PUBLIC.\n  PUBLIC SECTION.\n    METHODS m.\nENDCLASS.\nCLASS zcl IMPLEMENTATION.\n  METHOD m.\n    DATA(lv) = 1.\n    SELECT SINGLE a FROM zown INTO @lv WHERE k = 1.\n  ENDMETHOD.\nENDCLASS.');
  expect(r.groups).toEqual([]);
  expect(verdictOf('Message', ['MESSAGE', 'E001', 'INTO', 'LV']).verdict).toBe('allowed');
});
