import { test, expect } from '@playwright/test';
import { abapCheck } from '../lib/transformation/abap-check';
import { prepareEngineLed, type EngineLedPrepared } from '../lib/transformation/engine-led';
import { rapOpenDecisionsIn } from '../lib/transformation/rap-decisions';
import { rapSaverUnwired } from '../lib/transformation/rap-save';
import { withTrace } from '../lib/transformation/trace';
import { rapDeliveredFromSource, rapObjectsOfFiles } from '../lib/design-post-checks';

/**
 * Release 3.9.0, scaffold version 26 — the access layer from the original's external effects, the record table from
 * what the original persists, and a saver that is wired.
 *
 * Observed on 3.8.0: a routine that posts through batch input stayed a stub, because the access interface had no
 * posting method and the model rightly refused to invent one; the record table held a key and a timestamp only; the
 * saver named the access methods and called none. Server-free, on fixtures written for this spec.
 */

function prepared(source: string): EngineLedPrepared {
  const p = prepareEngineLed({ source, track: 'rap', program: null, decisions: [], contextText: 'PLATFORM KNOWLEDGE (test)' });
  if (!p.ok) throw new Error(p.reason);
  return p;
}
const ending = (p: EngineLedPrepared, end: string) => p.scaffold.files.find((f) => f.path.endsWith(end))!.content;
const methodsOf = (intf: string) => [...intf.matchAll(/^ {2}METHODS (\w+)/gm)].map((m) => m[1]);
const fieldsOf = (tabl: string) => [...tabl.matchAll(/<FIELDNAME>([^<]+)<\/FIELDNAME>/g)].map((m) => m[1].toLowerCase());
const activatable = (p: EngineLedPrepared) => {
  const r = abapCheck(p.scaffold.files);
  return r.ran ? { ok: r.activation.activatable, errors: r.findings.filter((f) => f.kind === 'syntax' || f.kind === 'parser').slice(0, 5) } : { ok: false, errors: [r] };
};

/** One routine for each kind of external effect. */
const EFFECTS = `REPORT zpm_notice_close.
TYPES: BEGIN OF ty_notice,
         qmnum TYPE c LENGTH 12,
         state TYPE c LENGTH 1,
         days  TYPE i,
       END OF ty_notice.
DATA: gt_notice TYPE STANDARD TABLE OF ty_notice WITH DEFAULT KEY,
      gs_notice TYPE ty_notice,
      gt_bdc    TYPE STANDARD TABLE OF bdcdata WITH DEFAULT KEY,
      gs_bdc    TYPE bdcdata,
      gs_log    TYPE zpm_close_log,
      gv_open   TYPE i.
PARAMETERS: p_keydt TYPE d,
            p_test  TYPE c LENGTH 1 DEFAULT 'X'.

START-OF-SELECTION.
  PERFORM read_notices.
  LOOP AT gt_notice INTO gs_notice.
    PERFORM ask_plant.
    IF gv_open = 0 AND p_test IS INITIAL.
      PERFORM close_notice.
      PERFORM write_log.
      PERFORM mark_header.
      PERFORM post_costs.
    ENDIF.
  ENDLOOP.
  PERFORM start_followup.

FORM read_notices.
  SELECT qmnum FROM qmel INTO CORRESPONDING FIELDS OF TABLE gt_notice WHERE erdat <= p_keydt.
ENDFORM.

FORM ask_plant.
  CALL FUNCTION 'Z_PLANT_OPEN_TASKS' DESTINATION 'PLANT01'
    EXPORTING iv_qmnum = gs_notice-qmnum
    IMPORTING ev_open  = gv_open
    EXCEPTIONS communication_failure = 1 OTHERS = 2.
  IF sy-subrc <> 0.
    gv_open = 1.
  ENDIF.
ENDFORM.

FORM close_notice.
  CLEAR gt_bdc.
  gs_bdc-program = 'SAPLIQS0'.
  gs_bdc-dynpro = '0100'.
  gs_bdc-dynbegin = 'X'.
  APPEND gs_bdc TO gt_bdc.
  CLEAR gs_bdc.
  gs_bdc-fnam = 'RIWO00-QMNUM'.
  gs_bdc-fval = gs_notice-qmnum.
  APPEND gs_bdc TO gt_bdc.
  CALL TRANSACTION 'IW22' USING gt_bdc MODE 'N' UPDATE 'S'.
ENDFORM.

FORM write_log.
  gs_log-qmnum = gs_notice-qmnum.
  gs_log-status = 'C'.
  INSERT zpm_close_log FROM gs_log.
ENDFORM.

FORM mark_header.
  UPDATE qmel SET qmtxt = 'closed' WHERE qmnum = gs_notice-qmnum.
ENDFORM.

FORM post_costs.
  CALL FUNCTION 'BAPI_ACC_DOCUMENT_POST'
    EXPORTING documentheader = gs_notice-qmnum.
ENDFORM.

FORM start_followup.
  SUBMIT zpm_followup AND RETURN.
ENDFORM.

FORM never_called.
  CALL TRANSACTION 'IW32' USING gt_bdc MODE 'N'.
ENDFORM.
`;

test.describe('one access method for every external effect', () => {
  test('batch input, BAPI, direct update, own table, RFC and SUBMIT each have a method; code no run reaches has none', () => {
    const p = prepared(EFFECTS);
    const methods = methodsOf(ending(p, '_access.intf.abap'));
    // Scaffold version 28: an UPDATE with its condition is a method of its own, no longer the table's write_qmel.
    for (const wanted of [/^post_iw22$/, /^update_qmel_by_qmnum$/, /^write_zpm_close_log$/, /^remote_z_plant_open_tasks$/, /^submit_zpm_followup$/, /^\w*bapi_acc_document_post$/]) {
      expect(methods.filter((m) => wanted.test(m)), `${wanted} in ${methods.join(', ')}`).toHaveLength(1);
    }
    expect(methods.join(' ')).not.toMatch(/iw32/);
    // Each method is implemented in the default access class.
    const access = ending(p, '_access.clas.abap');
    for (const m of methods) expect(access).toMatch(new RegExp(`METHOD \\w+~${m}\\.`));
    const a = activatable(p);
    expect(a.ok, JSON.stringify(a.errors)).toBe(true);
  });

  test('the unit that posts is told its method, with the values it hands over — it need not refuse', () => {
    const p = prepared(EFFECTS);
    const unit = p.plan.units.find((u) => u.abap.some((a) => EFFECTS.split('\n').slice(a.lineStart - 1, a.lineEnd).some((l) => l.includes("'IW22'"))))!;
    expect(unit).toBeTruthy();
    expect(p.scaffold.rap!.unitTypes[unit.id]).toMatch(/post_iw22/);
    // The value of the screen field is a parameter; the batch input rows are not rebuilt.
    expect(ending(p, '_access.intf.abap')).toMatch(/METHODS post_iw22\s+IMPORTING\s+\w*qmnum TYPE/);
  });

  test('where no released API is known the method is an open decision, and TRACE.md lists it', () => {
    const p = prepared(EFFECTS);
    const decisions = rapOpenDecisionsIn(p.scaffold.files);
    expect(decisions.some((d) => /Z_PLANT_OPEN_TASKS \(L\d+\)/.test(d))).toBe(true);
    expect(decisions.some((d) => /ZPM_FOLLOWUP \(L\d+\)/.test(d))).toBe(true);
    const trace = withTrace(p.plan, p.scaffold, p.scaffold.files, []).files.find((f) => f.path === 'TRACE.md')!.content;
    for (const d of decisions) expect(trace).toContain(`  - ${d}`);
  });

  test('the design read from the source names the same objects as the package', () => {
    const p = prepared(EFFECTS);
    const key = (o: { name: string; type: string }) => `${o.name}.${o.type}`;
    expect(rapDeliveredFromSource(EFFECTS)!.objects.map(key).sort()).toEqual(rapObjectsOfFiles(p.scaffold.files.map((f) => f.path)).map(key).sort());
  });
});

test.describe('the record table and the saver', () => {
  test('the record holds what the original persists: document, status, key date, test run, outcome and the audit fields', () => {
    const fields = fieldsOf(ending(prepared(EFFECTS), '.tabl.xml'));
    for (const f of ['qmnum', 'status', 'p_keydt', 'p_test', 'run_effect', 'run_status', 'run_message', 'created_by', 'created_at', 'local_last_changed_by', 'local_last_changed']) {
      expect(fields, fields.join(', ')).toContain(f);
    }
    expect(new Set(fields).size).toBe(fields.length);
  });

  test('save_modified writes the records and hands the original\'s writes to the access layer', () => {
    const p = prepared(EFFECTS);
    const pool = ending(p, '.clas.locals_imp.abap');
    expect(rapSaverUnwired(pool)).toBe(false);
    const saver = pool.slice(pool.lastIndexOf('METHOD save_modified.'));
    expect(saver).toMatch(/INSERT zpm_\w+ FROM TABLE/);
    expect(saver).toContain('lcl_save_buffer=>flush(');
    const flush = pool.slice(pool.lastIndexOf('METHOD flush.'), pool.indexOf('ENDMETHOD.', pool.lastIndexOf('METHOD flush.')));
    for (const m of ['post_iw22', 'update_qmel_by_qmnum']) expect(flush).toContain(`io_access->${m}(`);
    // A remote read answers during the run; it is not postponed to the save.
    expect(flush).not.toContain('remote_z_plant_open_tasks');
    expect(pool).toMatch(/METHOD run_process\.[\s\S]*MODIFY ENTITIES OF \w+ IN LOCAL MODE/);
  });

  test('a table declared like a table with a header line gives the record its row\'s columns', () => {
    const fields = fieldsOf(ending(prepared(`REPORT zfi_mark.
DATA: BEGIN OF gs_pay OCCURS 0,
        lifnr TYPE c LENGTH 10,
        blocked TYPE c LENGTH 1,
      END OF gs_pay.
DATA gt_done LIKE STANDARD TABLE OF gs_pay WITH HEADER LINE.
START-OF-SELECTION.
  SELECT lifnr FROM lfa1 INTO CORRESPONDING FIELDS OF TABLE gs_pay.
  PERFORM mark.
FORM mark.
  LOOP AT gs_pay.
    gt_done-lifnr = gs_pay-lifnr.
    gt_done-blocked = 'X'.
    APPEND gt_done.
  ENDLOOP.
  UPDATE lfa1 FROM TABLE gt_done.
ENDFORM.
`), '.tabl.xml'));
    expect(fields).toEqual(expect.arrayContaining(['lifnr', 'blocked', 'run_status']));
  });

  test('a program that writes nothing stays a custom entity: no table, no saver', () => {
    const p = prepared(`REPORT zmm_list.
DATA gt_mara TYPE STANDARD TABLE OF mara WITH DEFAULT KEY.
START-OF-SELECTION.
  SELECT * FROM mara INTO TABLE gt_mara.
  PERFORM show.
FORM show.
  WRITE / lines( gt_mara ).
ENDFORM.
`);
    expect(p.scaffold.files.some((f) => /\.tabl\.xml$|\.bdef\./.test(f.path))).toBe(false);
  });
});
