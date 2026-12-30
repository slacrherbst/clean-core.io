import { readFileSync } from 'fs';
import path from 'path';
import { expect, test } from '@playwright/test';
import { talkingPoints } from '@/lib/abap/talking-points';

/**
 * What is changed, kept, lost or left unsaid at the end of a run (`lib/abap/talking-points/outcome`). Every detector
 * has the smallest program that proves its point, and the same program with the one difference that must silence it.
 */
const kinds = (source: string, engineVersion = 'v3.9.1') => talkingPoints(source, { engineVersion }).map((p) => p.kind);

const POST = `
  CALL FUNCTION 'BAPI_GOODSMVT_CREATE'
    EXPORTING goodsmvt_header = gs_head
    TABLES goodsmvt_item = gt_item return = gt_ret.`;
const COMMIT = `CALL FUNCTION 'BAPI_TRANSACTION_COMMIT'.`;
const ROLLBACK = `CALL FUNCTION 'BAPI_TRANSACTION_ROLLBACK'.`;
const HEAD = `REPORT zpoints.
DATA: gt_ret TYPE TABLE OF bapiret2, gs_ret TYPE bapiret2, gs_head TYPE bapi2017_gm_head_01,
      gt_item TYPE TABLE OF bapi2017_gm_item_create, gt_open TYPE TABLE OF zopen, gs_open TYPE zopen,
      gv_file TYPE string, gv_line TYPE string, gv_cnt TYPE i, gs_run TYPE zrun, gs_doc TYPE zdoc,
      gv_price TYPE p DECIMALS 2, gv_sum TYPE p DECIMALS 2, gt_doc TYPE TABLE OF sodocchgi1,
      gt_bdc TYPE TABLE OF bdcdata, gt_err TYPE TABLE OF bapiret2, gv_rejected TYPE c.
`;
const FAILED = `READ TABLE gt_ret INTO gs_ret WITH KEY type = 'E'.`;
const MAIL = (check = '') => `
  CALL FUNCTION 'SO_NEW_DOCUMENT_SEND_API1'
    EXPORTING document_data = gs_doc
    TABLES object_content = gt_doc receivers = gt_doc
    EXCEPTIONS OTHERS = 1.
  ${check}`;
const LOCK = (leave: string) => `FUNCTION z_reserve.
  DATA lv_budget TYPE p.
  CALL FUNCTION 'ENQUEUE_EZRES' EXPORTING matnr = i_matnr EXCEPTIONS foreign_lock = 1 OTHERS = 2.
  IF sy-subrc <> 0.
    RAISE locked.
  ENDIF.
  SELECT SINGLE budget FROM zbudget INTO lv_budget WHERE matnr = i_matnr.
  IF lv_budget IS INITIAL.
    ${leave}
    EXIT.
  ENDIF.
  UPDATE zbudget SET used = 'X' WHERE matnr = i_matnr.
  CALL FUNCTION 'DEQUEUE_EZRES' EXPORTING matnr = i_matnr.
ENDFUNCTION.`;

/** kind, the program that proves it, the program that must stay silent about it. */
const CASES: Array<[string, string, string]> = [
  ['test-run-leaves-traces',
    `${HEAD}PARAMETERS p_test AS CHECKBOX.\nSTART-OF-SELECTION.\n  UPDATE zopen SET status = 'D' WHERE status = 'N'.\n  IF p_test IS INITIAL.\n    ${POST}\n    ${COMMIT}\n  ENDIF.`,
    `${HEAD}PARAMETERS p_test AS CHECKBOX.\nSTART-OF-SELECTION.\n  IF p_test IS INITIAL.\n    UPDATE zopen SET status = 'D' WHERE status = 'N'.\n    ${POST}\n    ${COMMIT}\n  ENDIF.`],
  ['test-run-leaves-traces',
    `${HEAD}PARAMETERS p_test AS CHECKBOX.\nSTART-OF-SELECTION.\n  INSERT zrun FROM gs_run.\n  IF p_test IS INITIAL.\n    ${POST}\n    ${COMMIT}\n  ENDIF.`,
    // The same change, but a test run takes it back.
    `${HEAD}PARAMETERS p_test AS CHECKBOX.\nSTART-OF-SELECTION.\n  INSERT zrun FROM gs_run.\n  IF p_test IS INITIAL.\n    ${POST}\n    ${COMMIT}\n  ELSE.\n    ROLLBACK WORK.\n  ENDIF.`],
  ['approval-not-awaited',
    `${HEAD}DATA gv_ok TYPE c.\nPARAMETERS p_fast AS CHECKBOX.\nSTART-OF-SELECTION.\n  CALL FUNCTION 'SAP_WAPI_CREATE_EVENT' EXPORTING event = 'ZAPPROVE'.\n  IF p_fast = 'X'.\n    gv_ok = 'X'.\n  ENDIF.\n  IF gv_ok = 'X'.\n    ${POST}\n    ${COMMIT}\n  ENDIF.`,
    `${HEAD}DATA gv_ok TYPE c.\nSTART-OF-SELECTION.\n  CALL FUNCTION 'SAP_WAPI_CREATE_EVENT' EXPORTING event = 'ZAPPROVE'.\n  SELECT SINGLE ok FROM zapproval INTO gv_ok WHERE id = '1'.\n  IF gv_ok = 'X'.\n    ${POST}\n    ${COMMIT}\n  ENDIF.`],
  ['file-before-booking',
    `${HEAD}START-OF-SELECTION.\n  OPEN DATASET gv_file FOR OUTPUT IN TEXT MODE ENCODING UTF-8.\n  TRANSFER gv_line TO gv_file.\n  CLOSE DATASET gv_file.\n  ${POST}\n  ${FAILED}\n  IF sy-subrc = 0.\n    ${ROLLBACK}\n  ELSE.\n    ${COMMIT}\n  ENDIF.`,
    `${HEAD}START-OF-SELECTION.\n  OPEN DATASET gv_file FOR OUTPUT IN TEXT MODE ENCODING UTF-8.\n  TRANSFER gv_line TO gv_file.\n  CLOSE DATASET gv_file.\n  ${POST}\n  ${FAILED}\n  IF sy-subrc = 0.\n    ${ROLLBACK}\n    DELETE DATASET gv_file.\n  ELSE.\n    ${COMMIT}\n  ENDIF.`],
  ['saved-before-next-step',
    `${HEAD}START-OF-SELECTION.\n  UPDATE zopen SET status = 'D' WHERE status = 'N'.\n  COMMIT WORK.\n  ${POST}\n  ${FAILED}\n  IF sy-subrc = 0.\n    ${ROLLBACK}\n  ELSE.\n    ${COMMIT}\n  ENDIF.`,
    `${HEAD}START-OF-SELECTION.\n  UPDATE zopen SET status = 'D' WHERE status = 'N'.\n  ${POST}\n  ${FAILED}\n  IF sy-subrc = 0.\n    ${ROLLBACK}\n  ELSE.\n    ${COMMIT}\n  ENDIF.`],
  ['input-deleted-first',
    `${HEAD}START-OF-SELECTION.\n  OPEN DATASET gv_file FOR INPUT IN TEXT MODE ENCODING UTF-8.\n  READ DATASET gv_file INTO gv_line.\n  CLOSE DATASET gv_file.\n  DELETE DATASET gv_file.\n  INSERT zopen FROM gs_open.`,
    `${HEAD}START-OF-SELECTION.\n  OPEN DATASET gv_file FOR INPUT IN TEXT MODE ENCODING UTF-8.\n  READ DATASET gv_file INTO gv_line.\n  CLOSE DATASET gv_file.\n  INSERT zopen FROM gs_open.\n  DELETE DATASET gv_file.`],
  ['rollback-takes-earlier-work',
    `${HEAD}START-OF-SELECTION.\n  LOOP AT gt_open INTO gs_open.\n    ${POST}\n    ${FAILED}\n    IF sy-subrc = 0.\n      ${ROLLBACK}\n      CONTINUE.\n    ENDIF.\n    ADD 1 TO gv_cnt.\n  ENDLOOP.\n  ${COMMIT}`,
    `${HEAD}START-OF-SELECTION.\n  LOOP AT gt_open INTO gs_open.\n    ${POST}\n    ${FAILED}\n    IF sy-subrc = 0.\n      ${ROLLBACK}\n      CONTINUE.\n    ENDIF.\n    ${COMMIT}\n  ENDLOOP.`],
  ['never-saved',
    `${HEAD}START-OF-SELECTION.\n  ${POST}\n  ${FAILED}\n  IF sy-subrc = 0.\n    WRITE gs_ret-message.\n  ELSE.\n    WRITE 'done'.\n  ENDIF.`,
    `${HEAD}START-OF-SELECTION.\n  ${POST}\n  ${FAILED}\n  IF sy-subrc = 0.\n    WRITE gs_ret-message.\n  ELSE.\n    ${COMMIT}\n  ENDIF.`],
  ['marked-done-although-failed',
    `${HEAD}START-OF-SELECTION.\n  LOOP AT gt_open INTO gs_open.\n    ${POST}\n    ${FAILED}\n    IF sy-subrc = 0.\n      WRITE gs_ret-message.\n    ENDIF.\n    UPDATE zopen SET status = 'D' WHERE id = gs_open-id.\n    COMMIT WORK.\n  ENDLOOP.`,
    `${HEAD}START-OF-SELECTION.\n  LOOP AT gt_open INTO gs_open.\n    gs_open-status = 'D'.\n    ${POST}\n    ${FAILED}\n    IF sy-subrc = 0.\n      gs_open-status = 'E'.\n    ENDIF.\n    UPDATE zopen FROM gs_open.\n    COMMIT WORK.\n  ENDLOOP.`],
  ['count-includes-failures',
    `${HEAD}START-OF-SELECTION.\n  LOOP AT gt_open INTO gs_open.\n    ${POST}\n    ${FAILED}\n    IF sy-subrc = 0.\n      ${ROLLBACK}\n    ELSE.\n      ${COMMIT}\n    ENDIF.\n    ADD 1 TO gv_cnt.\n  ENDLOOP.\n  WRITE: / 'Posted:', gv_cnt.`,
    `${HEAD}START-OF-SELECTION.\n  LOOP AT gt_open INTO gs_open.\n    ${POST}\n    ${FAILED}\n    IF sy-subrc = 0.\n      ${ROLLBACK}\n    ELSE.\n      ${COMMIT}\n      ADD 1 TO gv_cnt.\n    ENDIF.\n  ENDLOOP.\n  WRITE: / 'Posted:', gv_cnt.`],
  ['result-never-checked',
    `${HEAD}START-OF-SELECTION.\n  ${POST}\n  ${COMMIT}`,
    `${HEAD}START-OF-SELECTION.\n  ${POST}\n  LOOP AT gt_ret INTO gs_ret.\n    WRITE gs_ret-message.\n  ENDLOOP.\n  ${COMMIT}`],
  ['problems-never-shown',
    `${HEAD}START-OF-SELECTION.\n  ${POST}\n  LOOP AT gt_ret INTO gs_ret WHERE type = 'E'.\n    APPEND gs_ret TO gt_err.\n  ENDLOOP.\n  ${COMMIT}`,
    `${HEAD}START-OF-SELECTION.\n  ${POST}\n  LOOP AT gt_ret INTO gs_ret WHERE type = 'E'.\n    APPEND gs_ret TO gt_err.\n  ENDLOOP.\n  ${COMMIT}\n  LOOP AT gt_err INTO gs_ret.\n    WRITE / gs_ret-message.\n  ENDLOOP.`],
  ['count-never-shown',
    `${HEAD}DATA gv_errors TYPE i.\nSTART-OF-SELECTION.\n  ${POST}\n  ${FAILED}\n  IF sy-subrc = 0.\n    ADD 1 TO gv_errors.\n  ENDIF.\n  ${COMMIT}`,
    `${HEAD}DATA gv_errors TYPE i.\nSTART-OF-SELECTION.\n  ${POST}\n  ${FAILED}\n  IF sy-subrc = 0.\n    ADD 1 TO gv_errors.\n  ENDIF.\n  ${COMMIT}\n  WRITE gv_errors.`],
  ['value-of-previous-record',
    `${HEAD}START-OF-SELECTION.\n  LOOP AT gt_open INTO gs_open.\n    SELECT SINGLE price FROM zprice INTO gv_price WHERE matnr = gs_open-matnr.\n    gv_sum = gs_open-menge * gv_price.\n    UPDATE zopen SET value = gv_sum WHERE id = gs_open-id.\n  ENDLOOP.`,
    `${HEAD}START-OF-SELECTION.\n  LOOP AT gt_open INTO gs_open.\n    CLEAR gv_price.\n    SELECT SINGLE price FROM zprice INTO gv_price WHERE matnr = gs_open-matnr.\n    gv_sum = gs_open-menge * gv_price.\n    UPDATE zopen SET value = gv_sum WHERE id = gs_open-id.\n  ENDLOOP.`],
  ['value-of-previous-record',
    `${HEAD}START-OF-SELECTION.\n  LOOP AT gt_open INTO gs_open.\n    CASE gs_open-class.\n      WHEN 'A'. gv_price = 50.\n      WHEN 'B'. gv_price = 3.\n    ENDCASE.\n    gv_sum = gs_open-menge * gv_price.\n    UPDATE zopen SET value = gv_sum WHERE id = gs_open-id.\n  ENDLOOP.`,
    // Read once per group of records, on purpose.
    `${HEAD}START-OF-SELECTION.\n  LOOP AT gt_open INTO gs_open.\n    AT NEW class.\n      SELECT SINGLE price FROM zprice INTO gv_price WHERE class = gs_open-class.\n    ENDAT.\n    gv_sum = gs_open-menge * gv_price.\n    UPDATE zopen SET value = gv_sum WHERE id = gs_open-id.\n  ENDLOOP.`],
  ['ends-untold',
    `${HEAD}START-OF-SELECTION.\n  PERFORM check_it.\n  CHECK gv_rejected = space.\n  WRITE / 'Result'.\nFORM check_it.\n  IF gs_open-matnr IS INITIAL.\n    gv_rejected = 'X'.\n  ENDIF.\nENDFORM.`,
    `${HEAD}START-OF-SELECTION.\n  PERFORM check_it.\n  CHECK gv_rejected = space.\n  WRITE / 'Result'.\nFORM check_it.\n  IF gs_open-matnr IS INITIAL.\n    gv_rejected = 'X'.\n    WRITE / 'Rejected: no material'.\n  ENDIF.\nENDFORM.`],
  ['message-never-appears',
    `${HEAD}START-OF-SELECTION.\n  IF gt_open IS INITIAL.\n    WRITE / 'Nothing to do'.\n    LEAVE PROGRAM.\n  ENDIF.`,
    `${HEAD}START-OF-SELECTION.\n  IF gt_open IS INITIAL.\n    WRITE / 'Nothing to do'.\n    STOP.\n  ENDIF.`],
  ['folder-only',
    `${HEAD}START-OF-SELECTION.\n  CALL FUNCTION 'BDC_INSERT' EXPORTING tcode = 'XK02' TABLES dynprotab = gt_bdc.`,
    `${HEAD}START-OF-SELECTION.\n  CALL FUNCTION 'BDC_INSERT' EXPORTING tcode = 'XK02' TABLES dynprotab = gt_bdc.\n  SUBMIT rsbdcsub AND RETURN.`],
  ['closed-before-entered',
    `${HEAD}START-OF-SELECTION.\n  CALL FUNCTION 'BDC_INSERT' EXPORTING tcode = 'XK02' TABLES dynprotab = gt_bdc.\n  UPDATE zopen SET status = 'D' WHERE id = gs_open-id.`,
    `${HEAD}START-OF-SELECTION.\n  CALL FUNCTION 'BDC_INSERT' EXPORTING tcode = 'XK02' TABLES dynprotab = gt_bdc.`],
  ['lock-kept', LOCK(''), LOCK(`CALL FUNCTION 'DEQUEUE_EZRES' EXPORTING matnr = i_matnr.`)],
  ['past-the-standard',
    `${HEAD}START-OF-SELECTION.\n  UPDATE knb1 SET zterm = '0001' WHERE bukrs = '1000'.`,
    `${HEAD}START-OF-SELECTION.\n  UPDATE knb1 SET zzscore = '1' WHERE bukrs = '1000'.`],
  ['named-person',
    `${HEAD}START-OF-SELECTION.\n  IF sy-uname <> 'MILLER'.\n    WRITE / 'Not for you'.\n  ENDIF.`,
    `${HEAD}START-OF-SELECTION.\n  IF sy-uname <> gs_open-owner.\n    WRITE / 'Not for you'.\n  ENDIF.`],
  ['fixed-recipient',
    `${HEAD}START-OF-SELECTION.\n  gv_line = 'store@example.com'.\n  ${MAIL('IF sy-subrc <> 0. WRITE / sy-subrc. ENDIF.')}`,
    `${HEAD}START-OF-SELECTION.\n  SELECT SINGLE mail FROM zmail INTO gv_line WHERE id = '1'.\n  ${MAIL('IF sy-subrc <> 0. WRITE / sy-subrc. ENDIF.')}`],
];

for (const [n, [kind, proven, silent]] of CASES.entries()) {
  test(`${n + 1} ${kind}: proven, and silent where the code settles it`, () => {
    expect(kinds(proven)).toContain(kind);
    expect(kinds(silent)).not.toContain(kind);
  });
}

test('3.9.0 has no talking points', () => {
  for (const [, proven] of CASES) expect(kinds(proven, 'v3.9.0')).toEqual([]);
});

test('the purchase approval example gives the three points a person read in it', () => {
  const source = readFileSync(path.join(process.cwd(), 'public/starter-examples/Z_MM_PO_APPROVAL.abap'), 'utf8');
  const points = talkingPoints(source, { engineVersion: 'v3.9.1' });
  const at = (kind: string) => points.find((p) => p.kind === kind)?.proof ?? [];
  // Emergency orders go out before the answer; a test run creates the order; rejected and held requests end silently.
  expect(at('approval-not-awaited')).toContain(433);
  expect(at('test-run-leaves-traces')).toContain(475);
  expect(at('ends-untold')).toEqual(expect.arrayContaining([49, 52]));
  // The sign that holds a request back is known behind the save, and the log says what happened.
  expect(at('saved-before-next-step')).toEqual([]);
  expect(at('marked-done-although-failed')).toEqual([]);
});

test('the texts are for a reader without SAP or IT knowledge: no names from the code, no accusation', () => {
  for (const [, proven] of CASES) {
    for (const p of talkingPoints(proven, { engineVersion: 'v3.9.1' })) {
      const text = `${p.title} ${p.detail} ${p.question}`;
      expect(text).not.toMatch(/\b(?:[GL][VST]_\w+|Z[A-Z_]{3,}|SY-\w+|BAPI\w*|COMMIT|ROLLBACK|undefined|null)\b/);
      expect(p.question).toMatch(/\?$/);
      expect(p.proof).toContain(p.lineStart);
    }
  }
});
