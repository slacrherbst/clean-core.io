import { expect, test } from '@playwright/test';
import { talkingPoints, type TalkingPoint } from '../lib/abap/talking-points';
import { nounOf, some } from '../lib/abap/talking-points/nouns';
import { inOrder } from '../lib/abap/talking-points/order';
import { polished } from '../lib/abap/talking-points/wording';

/**
 * The practice readings of 3.9.2: what the daily work meets and nobody reads in the code. Each reading is shown on the
 * smallest program that proves it, and on the same program with the one difference that must keep it silent. A run of
 * 3.9.1 keeps the points it was signed with.
 */

const NOW = 'v3.9.2';
const points = (source: string, version: string | null = NOW): TalkingPoint[] => talkingPoints(source, { engineVersion: version });
const of = (source: string, kind: string): TalkingPoint[] => points(source).filter((p) => p.kind === kind);

const run = (loop: string, more = '', data = ''): string => `REPORT zt.
TABLES: vbak, ekko, lfa1.
PARAMETERS: p_test AS CHECKBOX.
DATA: gs_o TYPE vbak, gt_o TYPE TABLE OF vbak WITH HEADER LINE, gv_prio(1) TYPE c, gv_n TYPE i, gv_total TYPE p, gv_reason(40) TYPE c.
${data}
START-OF-SELECTION.
  SELECT * FROM vbak INTO TABLE gt_o.
  LOOP AT gt_o INTO gs_o.
${loop}
    WRITE: / gs_o-vbeln, gv_prio, gv_reason.
  ENDLOOP.
  WRITE: / gv_n, gv_total.
${more}`;

const fm = (body: string): string => `FUNCTION z_t.
*"  IMPORTING
*"     VALUE(I_MARA) TYPE MARA
*"  EXPORTING
*"     VALUE(E_OK) TYPE C
*"  EXCEPTIONS
*"      WRONG
  DATA: ls_set TYPE zt_set, lv_limit TYPE p.
${body}
ENDFUNCTION.`;

/** kind, the program that proves it, the same without the proof, a word the title has to carry. */
const CASES: Array<{ kind: string; yes: string; no: string; says: RegExp }> = [
  {
    kind: 'kind-without-treatment', says: /order type ZR/i,
    yes: run("    CASE gs_o-auart.\n      WHEN 'OR'. ADD 1 TO gv_n.\n      WHEN 'RE'. ADD 2 TO gv_n.\n      WHEN 'ZR'.\n      WHEN OTHERS. ADD 3 TO gv_n.\n    ENDCASE."),
    no: run("    CASE gs_o-auart.\n      WHEN 'OR'. ADD 1 TO gv_n.\n      WHEN 'RE'. ADD 2 TO gv_n.\n      WHEN 'ZR'. ADD 4 TO gv_n.\n      WHEN OTHERS. ADD 3 TO gv_n.\n    ENDCASE."),
  },
  {
    kind: 'left-out-without-a-note', says: /^Records with order type ZR are skipped, and nobody is told$/,
    yes: run("    CHECK gs_o-auart <> 'ZR'."),
    no: run("    IF gs_o-auart = 'ZR'.\n      WRITE: / gs_o-vbeln, 'left out'.\n      CONTINUE.\n    ENDIF."),
  },
  {
    kind: 'ends-before-the-checks', says: /^Later checks are left out for cases with material type VERP$/,
    yes: fm("  IF i_mara-mtart = 'VERP'.\n    RETURN.\n  ENDIF.\n  IF i_mara-matkl IS INITIAL.\n    MESSAGE e001(zt) RAISING wrong.\n  ENDIF."),
    no: fm("  IF i_mara-matkl IS INITIAL.\n    MESSAGE e001(zt) RAISING wrong.\n  ENDIF.\n  IF i_mara-mtart = 'VERP'.\n    RETURN.\n  ENDIF."),
  },
  {
    kind: 'check-skipped-when-missing', says: /^Without an? /,
    yes: fm("  IF NOT i_mara-ean11 IS INITIAL.\n    SELECT SINGLE * FROM zt_set INTO ls_set WHERE ean11 = i_mara-ean11.\n    IF sy-subrc = 0.\n      MESSAGE e001(zt) RAISING wrong.\n    ENDIF.\n  ENDIF."),
    no: fm("  IF NOT i_mara-ean11 IS INITIAL.\n    SELECT SINGLE * FROM zt_set INTO ls_set WHERE ean11 = i_mara-ean11.\n    IF sy-subrc = 0.\n      MESSAGE e001(zt) RAISING wrong.\n    ENDIF.\n  ELSE.\n    MESSAGE e002(zt) RAISING wrong.\n  ENDIF."),
  },
  {
    kind: 'first-problem-only', says: /only the first finding/,
    yes: run('    PERFORM look.', "FORM look.\n  IF gs_o-kunnr IS INITIAL.\n    gv_reason = 'customer missing'.\n    EXIT.\n  ENDIF.\n  IF gs_o-netwr = 0.\n    gv_reason = 'no value given'.\n    EXIT.\n  ENDIF.\nENDFORM."),
    no: run('    PERFORM look.', "FORM look.\n  IF gs_o-kunnr IS INITIAL.\n    gv_reason = 'customer missing'.\n  ENDIF.\n  IF gs_o-netwr = 0.\n    gv_reason = 'no value given'.\n  ENDIF.\nENDFORM."),
  },
  {
    kind: 'default-when-not-found', says: /goes on with 500 for the limit/,
    yes: fm("  SELECT SINGLE amount FROM zt_set INTO lv_limit WHERE matkl = i_mara-matkl.\n  IF sy-subrc <> 0.\n    lv_limit = 500.\n  ENDIF.\n  IF i_mara-brgew > lv_limit.\n    e_ok = 'N'.\n  ENDIF."),
    no: fm("  SELECT SINGLE amount FROM zt_set INTO lv_limit WHERE matkl = i_mara-matkl.\n  IF sy-subrc <> 0.\n    MESSAGE e001(zt) RAISING wrong.\n  ENDIF.\n  IF i_mara-brgew > lv_limit.\n    e_ok = 'N'.\n  ENDIF."),
  },
  {
    kind: 'fixed-organization', says: /plant 1500/,
    yes: run("    SELECT SINGLE * FROM ekko WHERE ebeln = gs_o-vbeln.\n    SELECT COUNT( * ) FROM mard INTO gv_n WHERE matnr = gs_o-vbeln AND werks = '1500'."),
    no: run("    SELECT SINGLE * FROM ekko WHERE ebeln = gs_o-vbeln.\n    SELECT COUNT( * ) FROM mard INTO gv_n WHERE matnr = gs_o-vbeln AND werks = gs_o-vkbur."),
  },
  {
    kind: 'kept-for-the-session', says: /kept in memory/,
    yes: fm("  STATICS st_set TYPE TABLE OF zt_set.\n  IF st_set[] IS INITIAL.\n    SELECT * FROM zt_set INTO TABLE st_set.\n  ENDIF.\n  READ TABLE st_set INTO ls_set WITH KEY matkl = i_mara-matkl."),
    no: fm("  DATA st_set TYPE TABLE OF zt_set.\n  IF st_set[] IS INITIAL.\n    SELECT * FROM zt_set INTO TABLE st_set.\n  ENDIF.\n  READ TABLE st_set INTO ls_set WITH KEY matkl = i_mara-matkl."),
  },
  {
    kind: 'only-open-ended', says: /without an end date/,
    yes: run("    SELECT COUNT( * ) FROM csks INTO gv_n WHERE kostl = gs_o-kostl AND datbi = '99991231'."),
    no: run("    SELECT COUNT( * ) FROM csks INTO gv_n WHERE kostl = gs_o-kostl AND datbi >= sy-datum."),
  },
  {
    kind: 'later-rule-wins', says: /priority once more/,
    yes: run("    IF gs_o-netwr > 1000.\n      gv_prio = '1'.\n    ELSE.\n      gv_prio = '3'.\n    ENDIF.\n    IF gs_o-auart = 'ZR'.\n      gv_prio = '4'.\n    ENDIF."),
    no: run("    IF gs_o-auart = 'OR'.\n      gv_prio = '1'.\n    ENDIF.\n    IF gs_o-auart = 'ZR'.\n      gv_prio = '4'.\n    ENDIF."),
  },
  {
    kind: 'recognised-by-a-word', says: /URGENT/,
    yes: run("    IF gs_o-bstnk CS 'URGENT'.\n      gv_prio = '1'.\n    ENDIF."),
    no: run("    IF gs_o-bstnk = 'URGENT'.\n      gv_prio = '1'.\n    ENDIF."),
  },
  {
    kind: 'recognised-by-number-part', says: /“ZZ” in the order type/,
    yes: run("    IF gs_o-auart(2) = 'ZZ'.\n      gv_prio = '1'.\n    ENDIF."),
    no: run("    IF gs_o-erdat+4(2) = '12'.\n      gv_prio = '1'.\n    ENDIF."),
  },
  {
    kind: 'only-a-warning', says: /only shown/,
    yes: fm("  IF i_mara-brgew > 1000.\n    MESSAGE w001(zt).\n  ENDIF.\n  e_ok = 'X'."),
    no: fm("  IF i_mara-brgew > 1000.\n    MESSAGE w001(zt).\n    EXIT.\n  ENDIF.\n  e_ok = 'X'."),
  },
  {
    kind: 'first-entry-counts', says: /Only the first/,
    yes: run('', "  LOOP AT gt_o WHERE netwr > 0.\n    gv_reason = gt_o-kunnr.\n    EXIT.\n  ENDLOOP.\n  WRITE: / gv_reason."),
    no: run('', "  LOOP AT gt_o WHERE netwr > 0.\n    gv_reason = gt_o-kunnr.\n  ENDLOOP.\n  WRITE: / gv_reason."),
  },
  {
    kind: 'stops-at-a-number', says: /After 100 cases/,
    yes: run('    ADD 1 TO gv_n.\n    IF gv_n >= 100.\n      EXIT.\n    ENDIF.'),
    no: run("    ADD 1 TO gv_n.\n    IF gv_n >= 100.\n      WRITE: / 'many'.\n    ENDIF."),
  },
  {
    kind: 'permission-for-a-part', says: /does not look at the plant/,
    yes: run("    AUTHORITY-CHECK OBJECT 'M_BANF_WRK' ID 'ACTVT' FIELD '02' ID 'WERKS' DUMMY."),
    no: run("    AUTHORITY-CHECK OBJECT 'M_BANF_WRK' ID 'ACTVT' FIELD '02' ID 'WERKS' FIELD gs_o-vkbur."),
  },
  {
    kind: 'reversals-left-out', says: /cancelled or returned still count/,
    yes: run("    SELECT SUM( menge ) FROM mseg INTO gv_total WHERE aufnr = gs_o-vbeln AND bwart = '261'."),
    no: run("    SELECT SUM( menge ) FROM mseg INTO gv_total WHERE aufnr = gs_o-vbeln AND ( bwart = '261' OR bwart = '262' )."),
  },
  {
    kind: 'stock-of-all-locations', says: /all storage locations/,
    yes: run('    SELECT SUM( labst ) FROM mard INTO gv_total WHERE matnr = gs_o-vbeln AND werks = gs_o-vkbur.'),
    no: run('    SELECT SUM( labst ) FROM mard INTO gv_total WHERE matnr = gs_o-vbeln AND werks = gs_o-vkbur AND lgort = gs_o-vkgrp.'),
  },
  {
    kind: 'only-normal-documents', says: /normally posted/,
    yes: run('    SELECT COUNT( * ) FROM bkpf INTO gv_n WHERE bukrs = gs_o-bukrs_vf AND bstat = space.'),
    no: run('    SELECT COUNT( * ) FROM bkpf INTO gv_n WHERE bukrs = gs_o-bukrs_vf.'),
  },
  {
    kind: 'calendar-days-counted', says: /weekend or a holiday/,
    yes: run('    gs_o-vdatu = sy-datum + 2.\n    MODIFY gt_o FROM gs_o.'),
    no: run("    gs_o-vdatu = sy-datum + 2.\n    CALL FUNCTION 'DATE_CONVERT_TO_FACTORYDATE' EXPORTING date = gs_o-vdatu.\n    MODIFY gt_o FROM gs_o."),
  },
  {
    kind: 'only-whole-units', says: /the rest is dropped/,
    yes: run('    gv_n = gs_o-netwr DIV 40.'),
    no: run('    gv_n = gs_o-netwr DIV 40.\n    gv_total = gs_o-netwr MOD 40.'),
  },
  {
    kind: 'added-before-the-check', says: /already in the total/,
    yes: run("    ADD gs_o-netwr TO gv_total.\n    IF gs_o-kunnr IS INITIAL.\n      WRITE: / gs_o-vbeln, 'refused'.\n      CONTINUE.\n    ENDIF."),
    no: run("    IF gs_o-kunnr IS INITIAL.\n      WRITE: / gs_o-vbeln, 'refused'.\n      CONTINUE.\n    ENDIF.\n    ADD gs_o-netwr TO gv_total."),
  },
  {
    kind: 'step-is-empty', says: /does nothing/,
    yes: run('    PERFORM extra.', 'FORM extra.\nENDFORM.'),
    no: run('    PERFORM extra.', 'FORM extra.\n  ADD 1 TO gv_n.\nENDFORM.'),
  },
  {
    kind: 'left-to-the-caller', says: /does not save for good/,
    yes: fm("  UPDATE zt_set SET done = 'X' WHERE matnr = i_mara-matnr.\n  e_ok = 'X'."),
    no: fm("  UPDATE zt_set SET done = 'X' WHERE matnr = i_mara-matnr.\n  COMMIT WORK.\n  e_ok = 'X'."),
  },
  {
    kind: 'saved-inside-the-call', says: /saves? at once|saved at once/,
    yes: run("    CALL FUNCTION 'L_TO_CREATE_DN' EXPORTING i_vbeln = gs_o-vbeln i_commit_work = 'X' EXCEPTIONS OTHERS = 1.\n    UPDATE zt_wave SET done = 'X' WHERE vbeln = gs_o-vbeln."),
    no: run("    CALL FUNCTION 'L_TO_CREATE_DN' EXPORTING i_vbeln = gs_o-vbeln nocommit = 'X' EXCEPTIONS OTHERS = 1.\n    UPDATE zt_wave SET done = 'X' WHERE vbeln = gs_o-vbeln."),
  },
  {
    kind: 'test-counts-as-done', says: /without posting/,
    yes: run("    ADD 1 TO gv_n.\n    CHECK p_test IS INITIAL.\n    UPDATE vbak SET lifsk = '01' WHERE vbeln = gs_o-vbeln."),
    no: run("    CHECK p_test IS INITIAL.\n    ADD 1 TO gv_n.\n    UPDATE vbak SET lifsk = '01' WHERE vbeln = gs_o-vbeln."),
  },
  {
    kind: 'file-before-marked', says: /file is written before/,
    yes: run('', "  DATA: gv_file(60) TYPE c VALUE '/tmp/a', gv_line(80) TYPE c.\n  OPEN DATASET gv_file FOR OUTPUT IN TEXT MODE ENCODING DEFAULT.\n  LOOP AT gt_o.\n    gv_line = gt_o-vbeln.\n    TRANSFER gv_line TO gv_file.\n  ENDLOOP.\n  CLOSE DATASET gv_file.\n  UPDATE zt_sent SET done = 'X' WHERE erdat = sy-datum.\n  COMMIT WORK."),
    no: run('', "  DATA: gv_file(60) TYPE c VALUE '/tmp/a', gv_line(80) TYPE c.\n  UPDATE zt_sent SET done = 'X' WHERE erdat = sy-datum.\n  COMMIT WORK.\n  OPEN DATASET gv_file FOR OUTPUT IN TEXT MODE ENCODING DEFAULT.\n  LOOP AT gt_o.\n    gv_line = gt_o-vbeln.\n    TRANSFER gv_line TO gv_file.\n  ENDLOOP.\n  CLOSE DATASET gv_file."),
  },
  {
    kind: 'one-item-stops-all', says: /whole goods movement/,
    yes: run('', "  DATA: ls_item TYPE bapi2017_gm_item_create, lt_item TYPE TABLE OF bapi2017_gm_item_create, lt_ret TYPE TABLE OF bapiret2.\n  LOOP AT gt_o.\n    ls_item-material = gt_o-vbeln.\n    APPEND ls_item TO lt_item.\n  ENDLOOP.\n  CALL FUNCTION 'BAPI_GOODSMVT_CREATE' TABLES goodsmvt_item = lt_item return = lt_ret."),
    no: run('', "  DATA: ls_item TYPE bapi2017_gm_item_create, lt_item TYPE TABLE OF bapi2017_gm_item_create, lt_ret TYPE TABLE OF bapiret2.\n  LOOP AT gt_o.\n    REFRESH lt_item.\n    ls_item-material = gt_o-vbeln.\n    APPEND ls_item TO lt_item.\n    CALL FUNCTION 'BAPI_GOODSMVT_CREATE' TABLES goodsmvt_item = lt_item return = lt_ret.\n  ENDLOOP."),
  },
  {
    kind: 'success-by-one-message', says: /certain message/,
    yes: run("    CALL TRANSACTION 'VA02' USING gt_bdc MODE 'N' MESSAGES INTO gt_msg.\n    READ TABLE gt_msg WITH KEY msgid = 'V1' msgnr = '311'.\n    IF sy-subrc = 0.\n      gv_prio = '1'.\n    ENDIF.", '', 'DATA: gt_bdc TYPE TABLE OF bdcdata, gt_msg TYPE TABLE OF bdcmsgcoll WITH HEADER LINE.'),
    no: run("    CALL TRANSACTION 'VA02' USING gt_bdc MODE 'N' MESSAGES INTO gt_msg.\n    READ TABLE gt_msg WITH KEY msgtyp = 'E'.\n    IF sy-subrc = 0.\n      gv_prio = '1'.\n    ENDIF.", '', 'DATA: gt_bdc TYPE TABLE OF bdcdata, gt_msg TYPE TABLE OF bdcmsgcoll WITH HEADER LINE.'),
  },
  {
    kind: 'one-decides-for-all', says: /One single record/,
    yes: run('', "  DATA lv_hold TYPE c.\n  LOOP AT gt_o.\n    IF gt_o-auart = 'ZR'.\n      lv_hold = 'X'.\n    ENDIF.\n  ENDLOOP.\n  IF lv_hold = 'X'.\n    WRITE: / 'hold'.\n  ENDIF."),
    no: run('', "  DATA lv_hold TYPE c.\n  LOOP AT gt_o.\n    CLEAR lv_hold.\n    IF gt_o-auart = 'ZR'.\n      lv_hold = 'X'.\n    ENDIF.\n    IF lv_hold = 'X'.\n      WRITE: / 'hold'.\n    ENDIF.\n  ENDLOOP."),
  },
  {
    kind: 'last-record-for-all', says: /of the last record is used for all/,
    yes: run('', '  LOOP AT gt_o INTO gs_o.\n    ADD gs_o-netwr TO gv_total.\n  ENDLOOP.\n  SELECT SINGLE * FROM kna1 INTO gs_k WHERE kunnr = gs_o-kunnr.\n  WRITE: / gs_k-name1.', 'DATA gs_k TYPE kna1.'),
    no: run('', '  LOOP AT gt_o INTO gs_o.\n    ADD gs_o-netwr TO gv_total.\n  ENDLOOP.\n  READ TABLE gt_o INTO gs_o INDEX 1.\n  SELECT SINGLE * FROM kna1 INTO gs_k WHERE kunnr = gs_o-kunnr.\n  WRITE: / gs_k-name1.', 'DATA gs_k TYPE kna1.'),
  },
  {
    kind: 'on-one-day-only', says: /one exact day/,
    yes: run("    gv_days = sy-datum - gs_o-erdat.\n    IF gv_days = 14.\n      PERFORM remind.\n    ENDIF.", "FORM remind.\n  WRITE: / gs_o-kunnr.\nENDFORM.", 'DATA gv_days TYPE i.'),
    no: run("    gv_days = sy-datum - gs_o-erdat.\n    IF gv_days >= 14.\n      PERFORM remind.\n    ENDIF.", "FORM remind.\n  WRITE: / gs_o-kunnr.\nENDFORM.", 'DATA gv_days TYPE i.'),
  },
  {
    kind: 'stored-before-the-step', says: /before the main step is saved/,
    yes: "METHOD if_ex_workorder_update~at_release.\n  DATA ls_log TYPE zt_log.\n  ls_log-aufnr = is_header_dialog-aufnr.\n  INSERT zt_log FROM ls_log.\nENDMETHOD.",
    no: "METHOD if_ex_workorder_update~in_update.\n  DATA ls_log TYPE zt_log.\n  ls_log-aufnr = is_header_dialog-aufnr.\n  INSERT zt_log FROM ls_log.\nENDMETHOD.",
  },
];

for (const c of CASES) {
  test(`${c.kind}: said where the code proves it, silent where it does not, and not in a run of 3.9.1`, () => {
    const found = of(c.yes, c.kind);
    expect(found.length, points(c.yes).map((p) => `${p.kind}: ${p.title}`).join('\n')).toBeGreaterThan(0);
    expect(found[0].title).toMatch(c.says);
    expect(of(c.no, c.kind).map((p) => p.title).filter((t) => c.says.test(t))).toEqual([]);
    for (const version of ['v3.9.1', 'v3.9.0', null]) expect(points(c.yes, version).filter((p) => p.kind === c.kind && c.says.test(p.title))).toEqual([]);
  });
}

test('more lines of proof: a test run that writes a file names the lines it writes, a run of 3.9.1 only the file', () => {
  const source = `REPORT zt.
PARAMETERS p_test AS CHECKBOX.
DATA: gv_file(60) TYPE c VALUE '/tmp/a', gv_line(80) TYPE c.
START-OF-SELECTION.
  OPEN DATASET gv_file FOR OUTPUT IN TEXT MODE ENCODING DEFAULT.
  gv_line = 'a'.
  TRANSFER gv_line TO gv_file.
  CLOSE DATASET gv_file.
  IF p_test IS INITIAL.
    UPDATE vbak SET lifsk = '01' WHERE vbeln = '1'.
  ENDIF.`;
  const at = (version: string) => points(source, version).find((p) => p.kind === 'test-run-leaves-traces')?.proof;
  expect(at(NOW)).toContain(7);
  expect(at('v3.9.1')).not.toContain(7);
});

test('order: harm to stored records first, remarks last', () => {
  const kinds = points(run("    CHECK gs_o-auart <> 'ZR'.\n    UPDATE vbak SET lifsk = '01' WHERE vbeln = gs_o-vbeln.")).map((p) => p.kind);
  expect(kinds[0]).toBe('past-the-standard');
  expect(kinds[kinds.length - 1]).toBe('left-out-without-a-note');
});

test('doubles: two points that say the same of the same lines become one, two different facts stay', () => {
  const at = (kind: string, lineStart: number, proof: number[]): TalkingPoint => ({ kind, title: kind, detail: '', question: '?', weight: 2, lineStart, lineEnd: lineStart, proof });
  const kinds = (list: TalkingPoint[]) => inOrder(list).map((p) => p.kind);
  expect(kinds([at('previous-record-used-again', 10, [10, 14]), at('value-of-previous-record', 14, [10, 14])])).toHaveLength(1);
  expect(kinds([at('previous-record-used-again', 10, [10, 14]), at('value-of-previous-record', 40, [40, 44])])).toHaveLength(2);
  expect(kinds([at('listed-without-answer', 12, [12]), at('kind-without-treatment', 9, [9, 12])])).toHaveLength(1);
  expect(kinds([at('left-out-without-a-note', 12, [12]), at('past-the-standard', 12, [12])])).toEqual(['past-the-standard', 'left-out-without-a-note']);
});

test('one remark at most on how the program reports, and behind everything else', () => {
  const at = (kind: string, weight: 1 | 2 | 3): TalkingPoint => ({ kind, title: kind, detail: '', question: '?', weight, lineStart: weight * 10, lineEnd: weight * 10, proof: [weight * 10] });
  const kinds = inOrder([at('only-a-warning', 3), at('first-problem-only', 1), at('left-out-without-a-note', 1), at('past-the-standard', 2)]).map((p) => p.kind);
  expect(kinds).toEqual(['past-the-standard', 'left-out-without-a-note', 'only-a-warning']);
});

test('an empty step is one point, not two', () => {
  const found = points(run('    PERFORM send_mail.', 'FORM send_mail.\nENDFORM.')).filter((p) => /^step-(?:is-empty|does-nothing)$/.test(p.kind));
  expect(found).toHaveLength(1);
});

test('nouns: a field name that only describes something is no noun, and the article fits the word', () => {
  for (const [said, noun] of [['frozen', null], ['external', null], ['released', null], ['per limit', null], ['valid from', 'start date'], ['postal code from', 'postal code'], ['payment planned', 'planned payment'], ['material', 'material'], ['approval', 'approval'], ['family', 'family'], ['expiry date', 'expiry date']] as const) expect(nounOf(said), said).toBe(noun);
  for (const [noun, said] of [['organizational assignment', 'an organizational assignment'], ['hour', 'an hour'], ['hours', 'hours'], ['material plant data', 'material plant data'], ['status', 'a status'], ['unit', 'a unit'], ['unknown unit', 'an unknown unit'], ['SAP order', 'an SAP order'], ['EDI tolerance', 'an EDI tolerance'], ['GTIN', 'a GTIN'], ['IDoc', 'an IDoc']] as const) expect(some(noun), noun).toBe(said);
});

test('wording: every sentence is set right for the nouns of the program, and a word that is none is left alone', () => {
  const say = (title: string, ...nouns: string[]): string => polished([{ kind: 'k', title, detail: '', question: '?', weight: 1, lineStart: 1, lineEnd: 1, proof: [1] }], new Set(nouns))[0].title;
  expect(say('Only a organizational assignment counts.')).toBe('Only an organizational assignment counts');
  expect(say('Without a hours, the check is skipped', 'hours')).toBe('Without hours, the check is skipped');
  expect(say('What of a record without a plant data', 'plant data')).toBe('What of a record without plant data');
  expect(say('A record goes on', 'records')).toBe('A record goes on');
  expect(say('Deadline below 3 cannot be chosen', 'deadline')).toBe('A deadline below 3 cannot be chosen');
  expect(say('Sets it only when price list found and price above 0')).toBe('Sets it only when a price list is found and the price is above 0');
});

test('a word without a noun: the sentence says value, a state is said as a state, and 3.9.1 keeps its text', () => {
  const skip = points(run("    CHECK gs_o-released = 'X'.", '', '')).concat(points(run("    CHECK gs_x-released = 'X'.", '', 'DATA: BEGIN OF gs_x, released(1) TYPE c, END OF gs_x.')));
  expect(skip.filter((p) => p.kind === 'left-out-without-a-note').map((p) => p.title)).toContain('Records not marked as released are skipped, and nobody is told');
});

test('the texts are plain: no dash, no code, and always a question', () => {
  for (const c of CASES) for (const p of points(c.yes)) {
    expect(`${p.title} ${p.detail} ${p.question}`).not.toMatch(/[\u2013\u2014]|sy-subrc|undefined|null/i);
    expect(p.question).toMatch(/\?$/);
    expect(p.proof.length).toBeGreaterThan(0);
  }
});
