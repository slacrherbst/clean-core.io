import { test, expect } from '@playwright/test';
import { abapCheck } from '../lib/transformation/abap-check';
import { guardBodyOf, prepareEngineLed, type EngineLedPrepared } from '../lib/transformation/engine-led';

/**
 * Release 3.9.0, scaffold version 28 — a ROLLBACK the run goes on after. The writes of a run wait for the save phase,
 * so a body that leaves the ROLLBACK out would save what the original takes back.
 */

function prepared(source: string): EngineLedPrepared {
  const p = prepareEngineLed({ source, track: 'rap', program: null, decisions: [], contextText: 'PLATFORM KNOWLEDGE (test)' });
  if (!p.ok) throw new Error(p.reason);
  return p;
}
const ending = (p: EngineLedPrepared, end: string) => p.scaffold.files.find((f) => f.path.endsWith(end))!.content;
const methodsOf = (p: EngineLedPrepared) => [...ending(p, '_access.intf.abap').matchAll(/^ {2}METHODS (\w+)/gm)].map((m) => m[1]);
const activatable = (p: EngineLedPrepared) => {
  const r = abapCheck(p.scaffold.files);
  expect(r.ran && r.activation.activatable, JSON.stringify(r.ran ? r.findings.slice(0, 5) : r)).toBe(true);
};
const unitAt = (p: EngineLedPrepared, source: string, text: string) => {
  const line = source.split('\n').findIndex((l) => l.includes(text)) + 1;
  return p.plan.units.find((u) => u.abap.some((a) => line >= a.lineStart && line <= a.lineEnd))!.id;
};

const REPORT = (middle: string) => `REPORT z_undo.
PARAMETERS: p_belnr TYPE belnr_d, p_mode TYPE c LENGTH 1.
DATA: gt_pay TYPE STANDARD TABLE OF bseg, gs_pay TYPE bseg, gv_msg TYPE string.
START-OF-SELECTION.
  PERFORM read_items.
  PERFORM change_items.
FORM read_items.
  SELECT bukrs belnr gjahr buzei FROM bseg INTO CORRESPONDING FIELDS OF TABLE gt_pay WHERE belnr = p_belnr.
ENDFORM.
FORM change_items.
  LOOP AT gt_pay INTO gs_pay.
    UPDATE bseg SET xblnr = p_belnr WHERE bukrs = gs_pay-bukrs AND belnr = gs_pay-belnr.
${middle}
  ENDLOOP.
ENDFORM.`;

const UNDO = REPORT(`    IF p_mode = 'X'.
      ROLLBACK WORK.
      gv_msg = 'taken back'.
    ELSE.
      COMMIT WORK.
    ENDIF.`);

test('the access layer takes the writes back, and a COMMIT before it keeps its own', () => {
  const p = prepared(UNDO);
  expect(methodsOf(p)).toEqual(expect.arrayContaining(['discard_writes', 'keep_writes']));
  const pool = ending(p, '.locals_imp.abap');
  const body = (name: string) => new RegExp(`METHOD zif_\\w+~${name}\\.([\\s\\S]*?)ENDMETHOD`).exec(pool)![1];
  expect(body('discard_writes')).toContain('DELETE mt_writes FROM mv_kept_writes + 1.');
  expect(body('discard_writes')).toContain('DELETE mt_records FROM mv_kept_records + 1.');
  expect(body('keep_writes')).toContain('mv_kept_writes = lines( mt_writes ).');
  // Neither is a call somebody has to connect, and neither raises.
  const access = ending(p, '_access.clas.abap');
  expect(/~discard_writes\.([\s\S]*?)ENDMETHOD/.exec(access)![1]).not.toMatch(/RAISE|@cc-open/);
  expect(p.scaffold.files.map((f) => f.content).join('\n')).not.toMatch(/@cc-omitted (?:ROLLBACK|COMMIT) WORK/);
  activatable(p);
});

test('a body that leaves the ROLLBACK out is refused, one that calls the method is not', () => {
  const p = prepared(UNDO);
  const unit = unitAt(p, UNDO, 'ROLLBACK WORK');
  const update = ending(p, '_access.intf.abap').match(/METHODS (update_bseg\w*)/)![1];
  const body = (undo: string) => `LOOP AT gt_pay INTO gs_pay.
  mo_access->${update}( iv_set_xblnr = p_belnr iv_bukrs = gs_pay-bukrs iv_belnr = gs_pay-belnr ).
  IF p_mode = 'X'.
    ${undo}
    gv_msg = 'taken back'.
  ELSE.
    mo_access->keep_writes( ).
  ENDIF.
ENDLOOP.`;
  expect(guardBodyOf(p)(unit, body(''), [])).toMatch(/discard_writes|ROLLBACK/);
  expect(guardBodyOf(p)(unit, body('mo_access->discard_writes( ).'), []) ?? '').not.toMatch(/discard_writes|ROLLBACK/);
});

test('without a ROLLBACK nothing changes: the save sequence commits, and the frame says so', () => {
  const p = prepared(REPORT('    COMMIT WORK.'));
  expect(methodsOf(p)).not.toEqual(expect.arrayContaining(['keep_writes']));
  expect(p.scaffold.files.map((f) => f.content).join('\n')).toMatch(/@cc-omitted COMMIT WORK/);
});

test('a CLEAR the original does not make is refused; one that stands for INTO is not', () => {
  const p = prepared(UNDO);
  const why = (text: string, body: string) => guardBodyOf(p)(unitAt(p, UNDO, text), body, []) ?? '';
  expect(why('ROLLBACK WORK', 'CLEAR gv_msg.')).toContain('CLEAR of gv_msg');
  expect(why('SELECT bukrs', 'CLEAR gt_pay.')).not.toContain('CLEAR of');
});

test('LEAVE TO TRANSACTION ends the program, and the decision says so', () => {
  const p = prepared(REPORT("    IF p_mode = 'Q'.\n      LEAVE TO TRANSACTION 'FB03'.\n    ENDIF."));
  expect(ending(p, '_access.clas.abap')).toContain('decide whether the run ends here');
});

test('a method CL_ABAP_CONTEXT_INFO does not have is refused, and the ones it has are not', () => {
  const p = prepared(UNDO);
  const guard = (body: string) => guardBodyOf(p)(unitAt(p, UNDO, 'SELECT bukrs'), body, []) ?? '';
  expect(guard('gv_msg = cl_abap_context_info=>get_user_mandt( ).')).toMatch(/has no method get_user_mandt/);
  expect(guard('gv_msg = cl_abap_context_info=>get_user_technical_name( ).')).not.toMatch(/has no method/);
});
