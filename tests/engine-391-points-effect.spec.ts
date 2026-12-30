import { expect, test } from '@playwright/test';
import { talkingPoints } from '../lib/abap/talking-points';

/**
 * Engine 3.9.1: talking points on values, limits and branches that do not take effect as a reader expects. Every kind
 * has a short program that shows the fact and one that looks alike and must stay silent.
 */
const points = (source: string, engineVersion = '3.9.1') => talkingPoints(source, { engineVersion });
const kinds = (source: string) => points(source).map((p) => p.kind);

const LOOP_HEAD = `DATA: gt_item TYPE TABLE OF vbap, gs_item TYPE vbap.
DATA: gv_price TYPE p DECIMALS 2, gv_value TYPE p DECIMALS 2, gs_marc TYPE marc.
START-OF-SELECTION.
SELECT * FROM vbap INTO TABLE gt_item.
LOOP AT gt_item INTO gs_item.
`;

interface Pair { kind: string; hit: string; silent: string; why: string }

const PAIRS: Pair[] = [
  {
    kind: 'typed-value-replaced', why: 'the typed value is used when the program finds nothing better',
    hit: `REPORT z.
PARAMETERS p_limit TYPE i DEFAULT 100.
START-OF-SELECTION.
  p_limit = 50.
  IF sy-index > p_limit.
    WRITE / 'over'.
  ENDIF.`,
    silent: `REPORT z.
PARAMETERS p_limit TYPE i DEFAULT 100.
START-OF-SELECTION.
  SELECT SINGLE maxv FROM zlimit INTO p_limit WHERE k = 'A'.
  IF sy-index > p_limit.
    WRITE / 'over'.
  ENDIF.`,
  },
  {
    kind: 'step-caught-before', why: 'the higher limit is tested first',
    hit: `FORM f USING pv_days TYPE i CHANGING cv_prio.
  IF pv_days > 0.
    cv_prio = '3'.
  ELSEIF pv_days > 30.
    cv_prio = '1'.
  ENDIF.
ENDFORM.`,
    silent: `FORM f USING pv_days TYPE i CHANGING cv_prio.
  IF pv_days > 30.
    cv_prio = '1'.
  ELSEIF pv_days > 0.
    cv_prio = '3'.
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'two-steps-one-value', why: 'the second range starts behind the first',
    hit: `FORM f USING pv_days TYPE i CHANGING cv_rate TYPE i.
  IF pv_days BETWEEN 0 AND 14.
    cv_rate = 3.
  ELSEIF pv_days BETWEEN 14 AND 30.
    cv_rate = 2.
  ENDIF.
ENDFORM.`,
    silent: `FORM f USING pv_days TYPE i CHANGING cv_rate TYPE i.
  IF pv_days BETWEEN 0 AND 14.
    cv_rate = 3.
  ELSEIF pv_days BETWEEN 15 AND 30.
    cv_rate = 2.
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'limit-read-two-ways', why: 'two routines use one name for two fields of their own',
    hit: `DATA gv_volt TYPE i.
FORM a.
  IF gv_volt > 1000.
    WRITE / 'high'.
  ENDIF.
ENDFORM.
FORM b.
  IF gv_volt >= 1000.
    WRITE / 'high'.
  ENDIF.
ENDFORM.`,
    silent: `FORM a USING pv_x TYPE i.
  DATA lv_days TYPE i.
  lv_days = pv_x.
  IF lv_days < 30.
    WRITE / 'new customer'.
  ENDIF.
ENDFORM.
FORM b USING pv_x TYPE i.
  DATA lv_days TYPE i.
  lv_days = pv_x.
  IF lv_days > 30.
    WRITE / 'late'.
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'previous-record-used-again', why: 'the program asks whether it found anything',
    hit: `REPORT z.
${LOOP_HEAD}  SELECT SINGLE * FROM marc INTO gs_marc WHERE matnr = gs_item-matnr AND werks = gs_item-werks.
  WRITE: / gs_item-matnr, gs_marc-eisbe.
ENDLOOP.`,
    silent: `REPORT z.
${LOOP_HEAD}  SELECT SINGLE * FROM marc INTO gs_marc WHERE matnr = gs_item-matnr AND werks = gs_item-werks.
  IF sy-subrc <> 0.
    CLEAR gs_marc.
  ENDIF.
  WRITE: / gs_item-matnr, gs_marc-eisbe.
ENDLOOP.`,
  },
  {
    kind: 'previous-record-used-again', why: 'the target is a part of the record the loop brings',
    hit: `REPORT z.
${LOOP_HEAD}  SELECT SINGLE eisbe FROM marc INTO gv_value WHERE matnr = gs_item-matnr AND werks = gs_item-werks.
  WRITE: / gs_item-matnr, gv_value.
ENDLOOP.`,
    silent: `REPORT z.
${LOOP_HEAD}  SELECT SINGLE lgort FROM marc INTO gs_item-lgort WHERE matnr = gs_item-matnr AND werks = gs_item-werks.
  WRITE: / gs_item-matnr, gs_item-lgort.
ENDLOOP.`,
  },
  {
    kind: 'value-carried-over', why: 'the value is reset in every pass',
    hit: `REPORT z.
${LOOP_HEAD}  IF gs_item-kwmeng > 0.
    gv_price = gs_item-netwr / gs_item-kwmeng.
  ENDIF.
  gv_value = gv_price * 2.
  WRITE / gv_value.
ENDLOOP.`,
    silent: `REPORT z.
${LOOP_HEAD}  CLEAR gv_price.
  IF gs_item-kwmeng > 0.
    gv_price = gs_item-netwr / gs_item-kwmeng.
  ENDIF.
  gv_value = gv_price * 2.
  WRITE / gv_value.
ENDLOOP.`,
  },
  {
    kind: 'listed-without-answer', why: 'the case is treated elsewhere in the program',
    hit: `FORM f USING pv_class TYPE c CHANGING cv_hours TYPE i.
  CASE pv_class.
    WHEN 'G'. cv_hours = 4.
    WHEN 'S'. cv_hours = 8.
    WHEN 'X'.
    WHEN OTHERS. cv_hours = 48.
  ENDCASE.
ENDFORM.`,
    silent: `FORM f USING pv_class TYPE c CHANGING cv_hours TYPE i.
  CASE pv_class.
    WHEN 'G'. cv_hours = 4.
    WHEN 'S'. cv_hours = 8.
    WHEN 'X'.
    WHEN OTHERS. cv_hours = 48.
  ENDCASE.
  IF pv_class = 'X'.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'everything-when-none', why: 'the program asks whether the first list holds a record',
    hit: `REPORT z.
DATA: gt_item TYPE TABLE OF vbap, gt_mard TYPE TABLE OF mard.
START-OF-SELECTION.
  SELECT * FROM vbap INTO TABLE gt_item WHERE abgru = space.
  SELECT * FROM mard INTO TABLE gt_mard FOR ALL ENTRIES IN gt_item WHERE matnr = gt_item-matnr.`,
    silent: `REPORT z.
DATA: gt_item TYPE TABLE OF vbap, gt_mard TYPE TABLE OF mard.
START-OF-SELECTION.
  SELECT * FROM vbap INTO TABLE gt_item WHERE abgru = space.
  IF gt_item IS NOT INITIAL.
    SELECT * FROM mard INTO TABLE gt_mard FOR ALL ENTRIES IN gt_item WHERE matnr = gt_item-matnr.
  ENDIF.`,
  },
  {
    kind: 'group-in-pieces', why: 'the list is sorted by the group first',
    hit: `REPORT z.
DATA: BEGIN OF gt_pos OCCURS 0, kunnr LIKE kna1-kunnr, vkorg LIKE vbak-vkorg, netwr LIKE vbak-netwr, END OF gt_pos.
START-OF-SELECTION.
  SORT gt_pos BY vkorg kunnr.
  LOOP AT gt_pos.
    AT END OF kunnr.
      SUM.
      WRITE: / gt_pos-kunnr, gt_pos-netwr.
    ENDAT.
  ENDLOOP.`,
    silent: `REPORT z.
DATA: BEGIN OF gt_pos OCCURS 0, kunnr LIKE kna1-kunnr, vkorg LIKE vbak-vkorg, netwr LIKE vbak-netwr, END OF gt_pos.
START-OF-SELECTION.
  SORT gt_pos BY kunnr vkorg.
  LOOP AT gt_pos.
    AT END OF kunnr.
      SUM.
      WRITE: / gt_pos-kunnr, gt_pos-netwr.
    ENDAT.
  ENDLOOP.`,
  },
  {
    kind: 'step-never-runs', why: 'the switch is on',
    hit: `REPORT z.
CONSTANTS gc_mail TYPE c VALUE ' '.
START-OF-SELECTION.
  IF gc_mail = 'X'.
    PERFORM send_mail.
  ENDIF.
FORM send_mail.
  CALL FUNCTION 'Z_SEND_MAIL'.
ENDFORM.`,
    silent: `REPORT z.
CONSTANTS gc_mail TYPE c VALUE 'X'.
START-OF-SELECTION.
  IF gc_mail = 'X'.
    PERFORM send_mail.
  ENDIF.
FORM send_mail.
  CALL FUNCTION 'Z_SEND_MAIL'.
ENDFORM.`,
  },
  {
    kind: 'step-does-nothing', why: 'the step has an instruction',
    hit: `REPORT z.
START-OF-SELECTION.
  PERFORM check_customer.
FORM check_customer.
* removed
ENDFORM.`,
    silent: `REPORT z.
START-OF-SELECTION.
  PERFORM check_customer.
FORM check_customer.
  MESSAGE w001(zz).
ENDFORM.`,
  },
  {
    kind: 'error-became-note', why: 'the disabled line is another message',
    hit: `REPORT z.
START-OF-SELECTION.
  IF sy-subrc = 0.
*   MESSAGE e017(zz).
    MESSAGE w017(zz).
  ENDIF.`,
    silent: `REPORT z.
START-OF-SELECTION.
  IF sy-subrc = 0.
*   MESSAGE e016(zz).
    MESSAGE w017(zz).
  ENDIF.`,
  },
  {
    kind: 'missing-value-replaced', why: 'the number is a mark for "endless", not a result',
    hit: `FORM f USING pv_old TYPE p pv_new TYPE p CHANGING cv_percent TYPE p.
  IF pv_old > 0.
    cv_percent = pv_new * 100 / pv_old.
  ELSE.
    cv_percent = 100.
  ENDIF.
ENDFORM.`,
    silent: `FORM f USING pv_old TYPE p pv_new TYPE p CHANGING cv_percent TYPE p.
  IF pv_old > 0.
    cv_percent = pv_new * 100 / pv_old.
  ELSE.
    cv_percent = '999.99'.
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'check-skipped-when-missing', why: 'the missing value is answered with a message',
    hit: `FORM f USING pv_old TYPE p pv_new TYPE p.
  DATA lv_diff TYPE p.
  IF pv_old > 0.
    lv_diff = ( pv_new - pv_old ) * 100 / pv_old.
    IF lv_diff > 10.
      MESSAGE e001(zz).
    ENDIF.
  ENDIF.
ENDFORM.`,
    silent: `FORM f USING pv_old TYPE p pv_new TYPE p.
  DATA lv_diff TYPE p.
  IF pv_old > 0.
    lv_diff = ( pv_new - pv_old ) * 100 / pv_old.
    IF lv_diff > 10.
      MESSAGE e001(zz).
    ENDIF.
  ELSE.
    MESSAGE e002(zz).
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'missing-value-is-zero', why: 'the program asks for zero afterwards',
    hit: `FORM f USING pv_matnr CHANGING cv_ok.
  DATA: ls_mbew TYPE mbew, lv_value TYPE p.
  SELECT SINGLE * FROM mbew INTO ls_mbew WHERE matnr = pv_matnr AND bwkey = '1000'.
  CLEAR lv_value.
  IF ls_mbew-peinh > 0.
    lv_value = 10 * ls_mbew-stprs / ls_mbew-peinh.
  ENDIF.
  IF lv_value > 500.
    cv_ok = 'N'.
  ENDIF.
ENDFORM.`,
    silent: `FORM f USING pv_matnr CHANGING cv_ok.
  DATA: ls_mbew TYPE mbew, lv_value TYPE p.
  SELECT SINGLE * FROM mbew INTO ls_mbew WHERE matnr = pv_matnr AND bwkey = '1000'.
  CLEAR lv_value.
  IF ls_mbew-peinh > 0.
    lv_value = 10 * ls_mbew-stprs / ls_mbew-peinh.
  ENDIF.
  IF lv_value = 0.
    MESSAGE e001(zz).
  ENDIF.
  IF lv_value > 500.
    cv_ok = 'N'.
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'unit-not-converted', why: 'a missing factor is refused',
    hit: `FORM f USING pv_menge TYPE p pv_matnr pv_unit CHANGING cv_qty TYPE p.
  DATA: lv_umrez TYPE marm-umrez, lv_umren TYPE marm-umren.
  cv_qty = pv_menge.
  SELECT SINGLE umrez umren FROM marm INTO (lv_umrez, lv_umren) WHERE matnr = pv_matnr AND meinh = pv_unit.
  IF sy-subrc = 0 AND lv_umren <> 0.
    cv_qty = pv_menge * lv_umrez / lv_umren.
  ENDIF.
ENDFORM.`,
    silent: `FORM f USING pv_menge TYPE p pv_matnr pv_unit CHANGING cv_qty TYPE p.
  DATA: lv_umrez TYPE marm-umrez, lv_umren TYPE marm-umren.
  cv_qty = pv_menge.
  SELECT SINGLE umrez umren FROM marm INTO (lv_umrez, lv_umren) WHERE matnr = pv_matnr AND meinh = pv_unit.
  IF sy-subrc = 0 AND lv_umren <> 0.
    cv_qty = pv_menge * lv_umrez / lv_umren.
  ELSE.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'failure-counts-as-zero', why: 'the step ends with an error',
    hit: `FORM f CHANGING cv_eur TYPE p.
  CALL FUNCTION 'CONVERT_TO_LOCAL_CURRENCY'
    IMPORTING local_amount = cv_eur
    EXCEPTIONS no_rate_found = 1.
  IF sy-subrc <> 0.
    cv_eur = 0.
  ENDIF.
ENDFORM.`,
    silent: `FORM f CHANGING cv_eur TYPE p.
  CALL FUNCTION 'CONVERT_TO_LOCAL_CURRENCY'
    IMPORTING local_amount = cv_eur
    EXCEPTIONS no_rate_found = 1.
  IF sy-subrc <> 0.
    cv_eur = 0.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'only-one-unit-converted', why: 'every other unit is converted by its factor',
    hit: `FORM f USING ps_item TYPE lips CHANGING cv_kg TYPE p.
  IF ps_item-gewei = 'G'.
    cv_kg = ps_item-brgew / 1000.
  ELSE.
    cv_kg = ps_item-brgew.
  ENDIF.
ENDFORM.`,
    silent: `FORM f USING ps_item TYPE lips CHANGING cv_kg TYPE p.
  IF ps_item-gewei = 'G'.
    cv_kg = ps_item-brgew / 1000.
  ELSE.
    CALL FUNCTION 'UNIT_CONVERSION_SIMPLE'.
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'total-over-currencies', why: 'records in another currency are left out',
    hit: `REPORT z.
DATA: gt_pay TYPE TABLE OF reguh, gs_pay TYPE reguh, gv_total TYPE p, gv_limit TYPE p.
START-OF-SELECTION.
  LOOP AT gt_pay INTO gs_pay.
    IF gs_pay-waers = 'USD'.
      gv_limit = 100.
    ENDIF.
    gv_total = gv_total + gs_pay-rbetr.
  ENDLOOP.`,
    silent: `REPORT z.
DATA: gt_pay TYPE TABLE OF reguh, gs_pay TYPE reguh, gv_total TYPE p, gv_limit TYPE p.
START-OF-SELECTION.
  LOOP AT gt_pay INTO gs_pay.
    IF gs_pay-waers <> 'EUR'.
      CONTINUE.
    ENDIF.
    gv_total = gv_total + gs_pay-rbetr.
  ENDLOOP.`,
  },
  {
    kind: 'limit-without-currency', why: 'the program looks at the currency first',
    hit: `FORM f USING ps_head TYPE ekko ps_item TYPE ekpo.
  IF ps_item-netwr > 25000.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
    silent: `FORM f USING ps_head TYPE ekko ps_item TYPE ekpo.
  CHECK ps_head-waers = 'EUR'.
  IF ps_item-netwr > 25000.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'only-whole-units', why: 'the program looks at the rest as well',
    hit: `FORM f USING pv_minutes TYPE i CHANGING cv_hours TYPE i.
  cv_hours = pv_minutes DIV 60.
ENDFORM.`,
    silent: `FORM f USING pv_minutes TYPE i CHANGING cv_hours TYPE i.
  cv_hours = pv_minutes DIV 60.
  IF pv_minutes MOD 60 > 0.
    cv_hours = cv_hours + 1.
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'only-one-direction-checked', why: 'the difference is made positive first',
    hit: `FORM f USING pv_new TYPE p pv_old TYPE p.
  DATA: lv_diff TYPE p, lv_tol TYPE p.
  lv_diff = pv_new - pv_old.
  lv_tol = pv_old * 2 / 100.
  IF lv_diff > lv_tol.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
    silent: `FORM f USING pv_new TYPE p pv_old TYPE p.
  DATA: lv_diff TYPE p, lv_tol TYPE p.
  lv_diff = pv_new - pv_old.
  lv_diff = abs( lv_diff ).
  lv_tol = pv_old * 2 / 100.
  IF lv_diff > lv_tol.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'cut-after-rounding', why: 'the cut comes before the rounding',
    hit: `FORM f USING pv_pack TYPE p pv_max TYPE p CHANGING cv_menge TYPE p.
  PERFORM round_pack USING pv_pack CHANGING cv_menge.
  IF cv_menge > pv_max.
    cv_menge = pv_max.
  ENDIF.
ENDFORM.
FORM round_pack USING pv_pack CHANGING cv_menge TYPE p.
  cv_menge = ceil( cv_menge / pv_pack ) * pv_pack.
ENDFORM.`,
    silent: `FORM f USING pv_pack TYPE p pv_max TYPE p CHANGING cv_menge TYPE p.
  IF cv_menge > pv_max.
    cv_menge = pv_max.
  ENDIF.
  PERFORM round_pack USING pv_pack CHANGING cv_menge.
ENDFORM.
FORM round_pack USING pv_pack CHANGING cv_menge TYPE p.
  cv_menge = ceil( cv_menge / pv_pack ) * pv_pack.
ENDFORM.`,
  },
  {
    kind: 'second-person-by-last-change', why: 'the creator is asked as well',
    hit: `FORM f USING ps_req TYPE zpay_req.
  IF ps_req-aenam = sy-uname.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
    silent: `FORM f USING ps_req TYPE zpay_req.
  IF ps_req-aenam = sy-uname OR ps_req-ernam = sy-uname.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'key-without-function', why: 'the key has an instruction',
    hit: `MODULE user_command_0100 INPUT.
  CASE sy-ucomm.
    WHEN 'SAVE'. PERFORM save.
    WHEN 'INFO'.
  ENDCASE.
ENDMODULE.`,
    silent: `MODULE user_command_0100 INPUT.
  CASE sy-ucomm.
    WHEN 'SAVE'. PERFORM save.
    WHEN 'INFO'. MESSAGE i001(zz).
  ENDCASE.
ENDMODULE.`,
  },
  {
    kind: 'checks-left-out', why: 'nothing is checked behind the exemption',
    hit: `FORM f USING ps_item TYPE vbap.
  CHECK sy-uname <> 'MIGRATION'.
  IF ps_item-kwmeng = 0.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
    silent: `FORM f USING ps_item TYPE vbap.
  CHECK sy-uname <> 'MIGRATION'.
  WRITE / ps_item-matnr.
ENDFORM.`,
  },
  {
    kind: 'setting-switches-checks-off', why: 'the record belongs to one supplier and is no setting',
    hit: `FORM f USING ps_vendor TYPE lfa1.
  DATA lv_active TYPE c.
  SELECT SINGLE aktiv FROM zswitch INTO lv_active WHERE name = 'SUPPLIER'.
  IF sy-subrc = 0 AND lv_active = 'N'.
    EXIT.
  ENDIF.
  IF ps_vendor-land1 = space.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
    silent: `FORM f USING ps_vendor TYPE lfa1.
  DATA lv_active TYPE c.
  SELECT SINGLE aktiv FROM zswitch INTO lv_active WHERE lifnr = ps_vendor-lifnr AND art = 'S'.
  IF sy-subrc = 0 AND lv_active = 'N'.
    EXIT.
  ENDIF.
  IF ps_vendor-land1 = space.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'check-behind-setting', why: 'a missing entry has its own path',
    hit: `FORM f USING ps_req TYPE zreq.
  DATA lv_on TYPE c.
  SELECT SINGLE aktiv FROM zswitch INTO lv_on WHERE name = 'BACKDATE'.
  IF sy-subrc = 0 AND lv_on = 'X'.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
    silent: `FORM f USING ps_req TYPE zreq.
  DATA lv_on TYPE c.
  SELECT SINGLE aktiv FROM zswitch INTO lv_on WHERE name = 'BACKDATE'.
  IF sy-subrc = 0 AND lv_on = 'X'.
    MESSAGE e001(zz).
  ELSE.
    MESSAGE e002(zz).
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'typed-value-raised', why: 'the program refuses the value instead of changing it',
    hit: `REPORT z.
PARAMETERS p_month TYPE i DEFAULT 36.
START-OF-SELECTION.
  IF p_month < 12.
    p_month = 12.
  ENDIF.
  WRITE / p_month.`,
    silent: `REPORT z.
PARAMETERS p_month TYPE i DEFAULT 36.
START-OF-SELECTION.
  IF p_month < 12.
    MESSAGE e001(zz).
  ENDIF.
  WRITE / p_month.`,
  },
  {
    kind: 'proposal-replaced', why: 'the proposal is only replaced when a setting is found',
    hit: `REPORT z.
PARAMETERS p_days TYPE i DEFAULT 21.
INITIALIZATION.
  p_days = 14.
START-OF-SELECTION.
  WRITE / p_days.`,
    silent: `REPORT z.
PARAMETERS p_days TYPE i DEFAULT 21.
INITIALIZATION.
  SELECT SINGLE days FROM zsetting INTO p_days WHERE name = 'A'.
START-OF-SELECTION.
  WRITE / p_days.`,
  },
  {
    kind: 'part-switched-off', why: 'a trace that is off is meant to be off',
    hit: `REPORT z.
CONSTANTS gc_on TYPE c VALUE ' '.
START-OF-SELECTION.
  IF gc_on = 'X'.
    UPDATE vbap SET abgru = space WHERE vbeln = '1'.
  ENDIF.`,
    silent: `REPORT z.
CONSTANTS gc_on TYPE c VALUE ' '.
START-OF-SELECTION.
  IF gc_on = 'X'.
    CALL FUNCTION 'Z_WRITE_TRACE'.
  ENDIF.`,
  },
  {
    kind: 'setting-overruled', why: 'the later rule looks at the maintained value',
    hit: `FORM f USING ps_head TYPE caufvd.
  DATA: lv_max TYPE i VALUE 1000, ls_lim TYPE zlimit.
  SELECT SINGLE * FROM zlimit INTO ls_lim WHERE werks = ps_head-werks.
  IF sy-subrc = 0.
    lv_max = ls_lim-maxqty.
  ENDIF.
  IF ps_head-auart = 'KLIN'.
    lv_max = 500.
  ENDIF.
  IF ps_head-gamng > lv_max.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
    silent: `FORM f USING ps_head TYPE caufvd.
  DATA: lv_max TYPE i VALUE 1000, ls_lim TYPE zlimit.
  SELECT SINGLE * FROM zlimit INTO ls_lim WHERE werks = ps_head-werks.
  IF sy-subrc = 0.
    lv_max = ls_lim-maxqty.
  ENDIF.
  IF ps_head-auart = 'KLIN' AND lv_max > 500.
    lv_max = 500.
  ENDIF.
  IF ps_head-gamng > lv_max.
    MESSAGE e001(zz).
  ENDIF.
ENDFORM.`,
  },
  {
    kind: 'valid-today-not-then', why: 'the price is read for the day of the order',
    hit: `REPORT z.
PARAMETERS p_monat TYPE spmon.
DATA gv_price TYPE p DECIMALS 2.
START-OF-SELECTION.
  SELECT SINGLE preis FROM zprice INTO gv_price WHERE art = 'A' AND datab <= sy-datum AND datbi >= sy-datum.
  WRITE: / p_monat, gv_price.`,
    silent: `REPORT z.
PARAMETERS p_monat TYPE spmon.
DATA gv_price TYPE p DECIMALS 2.
START-OF-SELECTION.
  SELECT SINGLE preis FROM zprice INTO gv_price WHERE art = 'A' AND monat = p_monat.
  WRITE: / p_monat, gv_price.`,
  },
  {
    kind: 'start-value-replaced', why: 'the value written in the program is used first',
    hit: `REPORT z.
DATA gv_limit TYPE i.
START-OF-SELECTION.
  gv_limit = 500.
  gv_limit = 250.
  IF sy-index > gv_limit.
    WRITE / 'over'.
  ENDIF.`,
    silent: `REPORT z.
DATA gv_limit TYPE i.
START-OF-SELECTION.
  gv_limit = 500.
  IF sy-index > gv_limit.
    WRITE / 'over'.
  ENDIF.
  gv_limit = 250.
  WRITE / gv_limit.`,
  },
];

for (const [i, pair] of PAIRS.entries()) {
  test(`${pair.kind} (${i + 1}): found, and silent where ${pair.why}`, () => {
    expect(kinds(pair.hit)).toContain(pair.kind);
    expect(kinds(pair.silent)).not.toContain(pair.kind);
  });
}

test('every point names lines of the program and speaks without code', () => {
  for (const { hit } of PAIRS) {
    const rows = hit.split('\n').length;
    for (const p of points(hit)) {
      expect(p.lineStart).toBeGreaterThan(0);
      expect(p.lineEnd).toBeGreaterThanOrEqual(p.lineStart);
      expect(p.proof.length).toBeGreaterThan(0);
      expect(p.proof.every((line) => line >= 1 && line <= rows)).toBe(true);
      expect(`${p.title} ${p.detail} ${p.question}`).not.toMatch(/\b[a-z]+_[a-z]+|\bsy-|\bnull\b|undefined/i);
      expect(p.question.endsWith('?')).toBe(true);
    }
  }
});

test('the heaviest points come first', () => {
  for (const { hit } of PAIRS) {
    const weights = points(hit).map((p) => p.weight);
    expect(weights).toEqual([...weights].sort((a, b) => b - a));
  }
});

test('engine 3.9.0 states no talking points', () => {
  for (const { hit } of PAIRS) expect(points(hit, '3.9.0')).toEqual([]);
});
