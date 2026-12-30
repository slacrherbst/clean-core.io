import { test, expect } from '@playwright/test';
import { abapCheck } from '../lib/transformation/abap-check';
import { guardBodyOf, prepareEngineLed, type EngineLedPrepared } from '../lib/transformation/engine-led';
import { isReleasedSapClass } from '../lib/transformation/markers';
import { rapOmissionsIn, rapOpenDecisionsIn } from '../lib/transformation/rap-decisions';
import { readSelect } from '../lib/transformation/select-clauses';
import { withTrace } from '../lib/transformation/trace';
import { SCAFFOLD_VERSION, type ScaffoldFile } from '../lib/transformation/types';
import { rapDeliveredFromSource, rapObjectsOfFiles } from '../lib/design-post-checks';

/**
 * Release 3.9.0, scaffold version 27 — nothing the original does is gone without a word: real fields in the row types,
 * a method or a note for every kind of effect, a checklist per unit with a check on the body, one column per value,
 * and a service and a job that run the business object's action. Server-free, on fixtures written for this spec.
 */

function prepared(source: string): EngineLedPrepared {
  const p = prepareEngineLed({ source, track: 'rap', program: null, decisions: [], contextText: 'PLATFORM KNOWLEDGE (test)' });
  if (!p.ok) throw new Error(p.reason);
  return p;
}
const ending = (p: EngineLedPrepared, end: string) => p.scaffold.files.find((f) => f.path.endsWith(end))!.content;
const methodsOf = (p: EngineLedPrepared) => [...ending(p, '_access.intf.abap').matchAll(/^ {2}METHODS (\w+)/gm)].map((m) => m[1]);
const fieldsOf = (p: EngineLedPrepared) => [...ending(p, '.tabl.xml').matchAll(/<FIELDNAME>([^<]+)<\/FIELDNAME>/g)].map((m) => m[1].toLowerCase());
const expectActivatable = (files: readonly ScaffoldFile[]) => {
  const r = abapCheck(files);
  expect(r.ran).toBe(true);
  if (r.ran) expect(r.activation.activatable, JSON.stringify(r.findings.filter((f) => f.kind === 'syntax' || f.kind === 'parser').slice(0, 5))).toBe(true);
};
/** The components of the row type the logic class or the access interface declares for a table. */
const rowType = (p: EngineLedPrepared, table: string) => {
  const all = p.scaffold.files.map((f) => f.content).join('\n');
  const block = new RegExp(`TYPES BEGIN OF ty_${table}_row\\.([\\s\\S]*?)TYPES END OF ty_${table}_row\\.`).exec(all)?.[1] ?? '';
  return [...block.matchAll(/^\s*TYPES (\w+) /gm)].map((m) => m[1]).sort();
};
const unitWith = (p: EngineLedPrepared, source: string, text: string) => {
  const line = source.split('\n').findIndex((l) => l.includes(text)) + 1;
  return p.plan.units.find((u) => u.abap.some((a) => line >= a.lineStart && line <= a.lineEnd))!.id;
};

test.describe('a row type holds the fields a SELECT names, and nothing else', () => {
  const names = (sql: string) => readSelect(sql)[0].fields.map((f) => f.field);

  test('every place INTO, APPENDING, UP TO, ORDER BY and FOR ALL ENTRIES can stand', () => {
    for (const sql of [
      'SELECT vbeln kunnr FROM vbak INTO CORRESPONDING FIELDS OF TABLE gt_o WHERE erdat = p_d',
      'SELECT vbeln kunnr FROM vbak WHERE erdat = p_d INTO CORRESPONDING FIELDS OF TABLE gt_o',
      'SELECT vbeln kunnr FROM vbak WHERE erdat = p_d INTO CORRESPONDING FIELDS OF gs_o',
      'SELECT vbeln kunnr FROM vbak APPENDING CORRESPONDING FIELDS OF TABLE gt_o UP TO 5 ROWS WHERE erdat = p_d ORDER BY erdat',
      'SELECT vbeln kunnr INTO TABLE gt_o UP TO p_max ROWS FROM vbak WHERE erdat = p_d ORDER BY PRIMARY KEY',
      'SELECT vbeln kunnr INTO (gv_a, gv_b) FROM vbak WHERE erdat = p_d',
      'SELECT vbeln, kunnr FROM vbak FOR ALL ENTRIES IN @gt_k WHERE erdat = @gt_k-datum INTO TABLE @DATA(lt_o) UP TO 5 ROWS',
      'SELECT FROM vbak FIELDS vbeln, kunnr WHERE erdat = @p_d ORDER BY erdat INTO CORRESPONDING FIELDS OF TABLE @gt_o',
      'OPEN CURSOR WITH HOLD gv_c FOR SELECT vbeln kunnr FROM vbak WHERE erdat = p_d',
    ]) expect(names(sql), sql).toEqual(['vbeln', 'kunnr', 'erdat']);
  });

  test('aliases, aggregates, joins, dynamic clauses and subqueries', () => {
    const [join] = readSelect('SELECT a~vbeln, b~posnr AS item, SUM( b~netwr ) AS total, COUNT( * ) AS n FROM vbak AS a JOIN vbap AS b ON a~vbeln = b~vbeln GROUP BY a~vbeln, b~posnr INTO TABLE @DATA(lt)');
    expect(join.fields).toEqual([{ of: 'a', field: 'vbeln', into: 'vbeln' }, { of: 'b', field: 'posnr', into: 'item' }, { of: 'b', field: 'netwr', into: 'total' }]);
    expect(join.target).toBe('lt');
    expect(names('SELECT vbeln COUNT( * ) MAX( netwr ) FROM vbap INTO (gv_a, gv_b, gv_c) WHERE (gv_where) GROUP BY vbeln')).toEqual(['vbeln', 'netwr']);
    expect(names('SELECT (lt_fields) FROM vbak INTO TABLE gt_o')).toEqual([]);
    const [outer, inner] = readSelect('SELECT vbeln FROM vbak INTO TABLE gt WHERE vbeln IN ( SELECT vbeln FROM vbap WHERE matnr = p_m )');
    expect([outer.sources[0].table, inner.sources[0].table]).toEqual(['vbak', 'vbap']);
    expect(inner.fields.map((f) => f.field)).toEqual(['vbeln', 'matnr']);
  });

  test('the row type in the package', () => {
    const p = prepared(`REPORT zmm_stock.
TYPES: BEGIN OF ty_row,
         matnr TYPE matnr,
         werks TYPE werks_d,
       END OF ty_row.
DATA: gt_row TYPE STANDARD TABLE OF ty_row, gv_lgort TYPE c LENGTH 4.
PARAMETERS p_werks TYPE werks_d.
START-OF-SELECTION.
  SELECT matnr werks FROM mard WHERE werks = p_werks INTO CORRESPONDING FIELDS OF TABLE gt_row.
  SELECT SINGLE lgort FROM mard WHERE matnr = '4711' INTO gv_lgort.
  UPDATE mard SET lgpbe = 'A1' WHERE werks = p_werks.
`);
    expect(rowType(p, 'mard')).toEqual(['lgort', 'lgpbe', 'matnr', 'werks']);
    expectActivatable(p.scaffold.files);
  });
});

/** One routine per kind of effect that had no method and no word in version 26. The small ones fold into the main path. */
const LEFT_OUT = `REPORT zsd_dispatch.
TYPES: BEGIN OF ty_ship,
         vbeln TYPE c LENGTH 10,
         lfimg TYPE p LENGTH 7 DECIMALS 3,
         state TYPE c LENGTH 1,
       END OF ty_ship.
DATA: gt_ship  TYPE STANDARD TABLE OF ty_ship WITH DEFAULT KEY,
      gs_ship  TYPE ty_ship,
      gv_job   TYPE c LENGTH 32 VALUE 'DISPATCH_NIGHT',
      gv_count TYPE c LENGTH 8,
      gv_xml   TYPE string,
      gv_text  TYPE c LENGTH 40,
      gv_plant TYPE c LENGTH 4.
PARAMETERS: p_vbeln TYPE c LENGTH 10,
            p_test  TYPE c LENGTH 1.
SELECT-OPTIONS s_vbeln FOR gs_ship-vbeln.

START-OF-SELECTION.
  PERFORM read_shipments.
  PERFORM plan_job.
  PERFORM notify.
  PERFORM ask_exit.
  PERFORM build_xml.
  PERFORM session.
  PERFORM finish.
  LOOP AT gt_ship INTO gs_ship.
    WRITE: / gs_ship-vbeln, gs_ship-lfimg.
  ENDLOOP.

AT LINE-SELECTION.
  CALL SCREEN 200.

FORM read_shipments.
  SELECT vbeln lfimg FROM lips WHERE vbeln IN s_vbeln INTO CORRESPONDING FIELDS OF TABLE gt_ship.
  UPDATE lips SET lfimg = 0 WHERE vbeln = p_vbeln.
ENDFORM.

FORM plan_job.
  CALL FUNCTION 'JOB_OPEN' EXPORTING jobname = gv_job IMPORTING jobcount = gv_count.
  SUBMIT zsd_dispatch_night WITH p_plant = gv_plant VIA JOB gv_job NUMBER gv_count AND RETURN.
  CALL FUNCTION 'JOB_CLOSE' EXPORTING jobname = gv_job jobcount = gv_count strtimmed = 'X'.
ENDFORM.

FORM notify.
  CALL FUNCTION 'BAPI_DELIVERY_CHANGE' EXPORTING delivery = p_vbeln.
ENDFORM.

FORM ask_exit.
  CALL CUSTOMER-FUNCTION '001' EXPORTING i_vbeln = p_vbeln IMPORTING e_text = gv_text.
ENDFORM.

FORM build_xml.
  CALL TRANSFORMATION zsd_ship_out SOURCE ship = gt_ship RESULT XML gv_xml.
  CALL TRANSFORMATION id SOURCE ship = gt_ship RESULT XML gv_xml.
ENDFORM.

FORM session.
  GET PARAMETER ID 'WRK' FIELD gv_plant.
  SET PARAMETER ID 'VL' FIELD p_vbeln.
  EXPORT gt_ship TO MEMORY ID 'SHIP'.
  IMPORT gv_text FROM MEMORY ID 'OTHER'.
ENDFORM.

FORM finish.
  CALL FUNCTION 'BAPI_TRANSACTION_COMMIT' EXPORTING wait = 'X'.
  COMMIT WORK.
  ROLLBACK WORK.
  LEAVE TO TRANSACTION 'VL03N'.
ENDFORM.
`;

test.describe('every kind of effect has a method or is said at its place', () => {
  test('the job, the customer exit and the transformation are methods; the job is one', () => {
    const p = prepared(LEFT_OUT);
    const methods = methodsOf(p);
    expect(methods.filter((m) => /job/.test(m))).toEqual(['schedule_job']);
    // Scaffold version 28: a read and an update are named by their condition, one method per statement.
    for (const m of ['exit_001', 'transform_zsd_ship_out', 'start_vl03n', 'call_bapi_delivery_change', 'read_lips_by_vbeln', 'update_lips_by_vbeln']) expect(methods).toContain(m);
    expect(methods.join(' ')).not.toMatch(/transaction_commit|submit_|transform_id/);
    const intf = ending(p, '_access.intf.abap');
    const job = intf.slice(intf.indexOf('METHODS schedule_job'), intf.indexOf('.', intf.indexOf('METHODS schedule_job')));
    for (const param of ['jobname', 'jobcount', 'report', 'p_plant', 'strtimmed']) expect(job).toContain(` ${param} `);
    expectActivatable(p.scaffold.files);
  });

  test('the job is an open decision that names a class SAP has released', () => {
    const decision = rapOpenDecisionsIn(prepared(LEFT_OUT).scaffold.files).find((d) => /background job/.test(d))!;
    const named = /\bCL_APJ_\w+/.exec(decision)![0];
    expect(isReleasedSapClass(named)).toBe(true);
  });

  test('transaction, session, memory and screens: said in the method that holds them, and in TRACE.md', () => {
    const p = prepared(LEFT_OUT);
    const omitted = rapOmissionsIn(p.scaffold.files).join('\n');
    const decisions = rapOpenDecisionsIn(p.scaffold.files).join('\n');
    // The program rolls back and goes on: both ends of the transaction are methods (transformation-rollback-390).
    expect(methodsOf(p)).toEqual(expect.arrayContaining(['keep_writes', 'discard_writes']));
    expect(omitted).not.toMatch(/(?:COMMIT|ROLLBACK)/);
    for (const w of [/GET PARAMETER ID 'WRK' \(L\d+\).*parameter of the run/, /SET PARAMETER ID 'VL' \(L\d+\)/, /EXPORT GT_SHIP TO MEMORY ID 'SHIP' \(L\d+\)/, /IMPORT GV_TEXT FROM MEMORY ID 'OTHER' \(L\d+\).*parameter of the run/, /AT LINE-SELECTION \(L\d+\)/]) expect(decisions).toMatch(w);
    const trace = withTrace(p.plan, p.scaffold, p.scaffold.files, []).files.find((f) => f.path === 'TRACE.md')!.content;
    for (const l of [...rapOmissionsIn(p.scaffold.files), ...rapOpenDecisionsIn(p.scaffold.files)]) expect(trace).toContain(`  - ${l}`);
  });

  test('a screen outside a list event is a decision too', () => {
    const p = prepared(`REPORT zpm_pick.
DATA gv_ok TYPE c LENGTH 1.
START-OF-SELECTION.
  CALL SCREEN 100.
  UPDATE zpm_pick SET state = 'D' WHERE qmnum = '1'.
  SET SCREEN 0.
  LEAVE SCREEN.
`);
    expect(rapOpenDecisionsIn(p.scaffold.files).filter((d) => /^(?:CALL SCREEN 100|SET SCREEN 0|LEAVE SCREEN) \(L\d+\)/.test(d))).toHaveLength(3);
  });

  test('a global keeps its start value: the job has its name', () => {
    expect(ending(prepared(LEFT_OUT), '_logic.clas.abap')).toMatch(/CLEAR: [^.]*gv_job[\s\S]*?\n\s+gv_job = 'DISPATCH_NIGHT'\./);
  });
});

test.describe('the checklist of a unit and the check on its body', () => {
  const p = prepared(LEFT_OUT);
  const main = unitWith(p, LEFT_OUT, 'START-OF-SELECTION');
  const list = p.scaffold.rap!.regions[main].checklist!;

  test('the request names every folded routine and every effect in it with its line', () => {
    const u = p.plan.units.find((x) => x.id === main)!;
    expect(u.folded.length).toBeGreaterThan(0);
    const types = p.fillUnits.find((x) => x.unitId === main)!.types!;
    for (const r of u.folded) expect(types).toMatch(new RegExp(`Folded into this unit[^\\n]*\\b${r}\\b`));
    for (const i of list) {
      expect(types).toContain(`L${i.line}${i.routine ? ` in ${i.routine}` : ''}`);
      expect(LEFT_OUT.split('\n')[i.line - 1].toUpperCase()).toContain(i.what.split(' ')[0].toUpperCase());
    }
    // Over all units nothing the access layer has is missing.
    const all = p.plan.units.flatMap((x) => p.scaffold.rap!.regions[x.id]?.checklist ?? []);
    expect([...new Set(all.map((i) => i.method).filter(Boolean))].sort()).toEqual(methodsOf(p).sort());
  });

  test('a body that drops a listed effect is refused with its line; a call or a mark with a reason accounts for it', () => {
    const exit = unitWith(p, LEFT_OUT, 'CALL CUSTOMER-FUNCTION');
    const items = p.scaffold.rap!.regions[exit].checklist!;
    const item = items.find((i) => i.method === 'exit_001')!;
    const check = guardBodyOf(p);
    const others = items.filter((i) => i !== item).map((i) => `" @cc-omitted L${i.line} not part of what this test looks at`).join('\n');
    const rest = `${others}\ngv_plant = '1000'.`;
    const refusal = check(exit, rest, []);
    expect(refusal).toContain('neither does nor marks');
    expect(refusal).toContain(`L${item.line}`);
    expect(refusal).toContain('mo_access->exit_001( )');
    // A comment that only names the place, or talks about the call, is no account of it.
    expect(check(exit, `" @cc-omitted L${item.line}\n${rest}`, [])).toContain('neither does nor marks');
    expect(check(exit, `" mo_access->exit_001( ) would be called here\n${rest}`, [])).toContain('neither does nor marks');
    expect(check(exit, `" @cc-omitted L${item.line} the exit only fills a text nobody reads\n${rest}`, [])).toBeNull();
    expect(check(exit, `" @cc-decision L${item.line} which text should the exit give now?\n${rest}`, [])).toBeNull();
    expect(check(exit, `mo_access->exit_001( EXPORTING i_vbeln = p_vbeln CHANGING e_text = gv_text ).\n${rest}`, [])).toBeNull();
  });

  test('a statement the frame accounts for is refused in a body: it is not ABAP Cloud, or not the body\'s', () => {
    for (const s of ["GET PARAMETER ID 'WRK' FIELD gv_plant.", 'COMMIT WORK.', "EXPORT gt_ship TO MEMORY ID 'SHIP'."]) expect(guardBodyOf(p)(main, s, []), s).toContain('statements ABAP Cloud does not have');
  });

  test('the lines of a rule the owner drops are not asked for', () => {
    const source = `REPORT zfi_drop.
DATA gv_n TYPE i.
PARAMETERS p_x TYPE c LENGTH 1.
START-OF-SELECTION.
  PERFORM run.
FORM run.
  IF p_x = 'A'.
    CALL FUNCTION 'Z_SPECIAL_CASE' EXPORTING iv_x = p_x.
  ENDIF.
  CALL FUNCTION 'Z_ALWAYS' EXPORTING iv_x = p_x.
  gv_n = 1.
ENDFORM.
`;
    const before = prepared(source);
    const rule = before.plan.rules.find((r) => r.ranges.some((g) => g.lineStart <= 8 && g.lineEnd >= 8));
    const methods = (q: EngineLedPrepared) => q.plan.units.flatMap((u) => q.scaffold.rap!.regions[u.id]?.checklist ?? []).map((i) => i.method);
    expect(methods(before)).toEqual(expect.arrayContaining(['call_z_special_case', 'call_z_always']));
    expect(rule, 'a rule covers the call').toBeDefined();
    const after = prepareEngineLed({ source, track: 'rap', program: null, decisions: [{ id: rule!.id, answer: 'drop', note: null }], contextText: 'x' });
    if (!after.ok) throw new Error(after.reason);
    expect(methods(after)).not.toContain('call_z_special_case');
    expect(methods(after)).toContain('call_z_always');
  });
});

test.describe('list output is result rows, a value has one column', () => {
  test('the listed table\'s rows become records of the run', () => {
    // As written, FINISH leaves the program and no run reaches the list; here it comes back.
    const p = prepared(LEFT_OUT.replace("  LEAVE TO TRANSACTION 'VL03N'.\n", ''));
    const pool = ending(p, '.clas.locals_imp.abap');
const block = /LOOP AT ls_result-gt_ship ASSIGNING FIELD-SYMBOL\(<ls_listed_1>\)\.([\s\S]*?)ENDLOOP\./.exec(pool)![1];
    for (const w of ["run_effect = 'LISTED GT_SHIP'", 'vbeln = <ls_listed_1>-vbeln', 'lfimg = <ls_listed_1>-lfimg', 'TO lt_records']) expect(block).toContain(w);
    expect(fieldsOf(p)).toEqual(expect.arrayContaining(['vbeln', 'lfimg']));
    // The list does not show STATE, so a listed row does not carry it.
    expect(block).not.toContain('state');
    // A column the table already had from the plan's record fields is filled with the others, and declared once.
    expect(/CREATE FIELDS \(([^)]*)\)/.exec(pool)![1].trim().split(/\s+/)).toEqual(expect.arrayContaining(['vbeln', 'lfimg', 'run_effect']));
    expect(new Set(fieldsOf(p)).size).toBe(fieldsOf(p).length);
    expect(rapOmissionsIn(p.scaffold.files).join('\n')).toMatch(/WRITE OF GT_SHIP \(L\d+\): .*records of the run/);
  });

  test('rows listed under a condition are a decision, and values only a routine knows are asked of the body', () => {
    const p = prepared(`REPORT zco_check.
DATA: BEGIN OF gs_c, kostl TYPE c LENGTH 10, amount TYPE i, END OF gs_c,
      gt_c LIKE STANDARD TABLE OF gs_c.
START-OF-SELECTION.
  UPDATE zco_run SET state = 'D' WHERE id = '1'.
  LOOP AT gt_c INTO gs_c.
    IF gs_c-amount > 100.
      WRITE / gs_c-kostl.
    ENDIF.
  ENDLOOP.
  PERFORM total.
FORM total.
  DATA lv_sum TYPE i.
  LOOP AT gt_c INTO gs_c.
    lv_sum = lv_sum + gs_c-amount.
  ENDLOOP.
  WRITE: / 'Total', lv_sum.
ENDFORM.
`);
    expect(rapOpenDecisionsIn(p.scaffold.files).join('\n')).toMatch(/WRITE OF GT_C \(L\d+\): the original lists only some rows/);
    expect(ending(p, '.clas.locals_imp.abap')).not.toContain('LISTED GT_C');
    const items = p.plan.units.flatMap((u) => p.scaffold.rap!.regions[u.id]?.checklist ?? []);
    expect(items.filter((i) => i.by === 'message').map((i) => i.what)).toEqual(['WRITE of LV_SUM']);
  });

  test('a parameter handed to a call is the selection\'s column, and one value under two names is one column', () => {
    const p = prepared(`REPORT zfi_release.
DATA gv_doc TYPE c LENGTH 10.
PARAMETERS: p_belnr TYPE c LENGTH 10, p_note TYPE c LENGTH 20.
START-OF-SELECTION.
  gv_doc = p_belnr.
  CALL FUNCTION 'BAPI_DOC_RELEASE' EXPORTING iv_belnr = p_belnr iv_doc = gv_doc.
  CALL FUNCTION 'BAPI_DOC_CONFIRM' EXPORTING iv_document = gv_doc iv_note = p_note.
`);
    const fields = fieldsOf(p);
    for (const f of ['p_belnr', 'p_note', 'iv_doc']) expect(fields).toContain(f);
    for (const f of ['iv_belnr', 'iv_note', 'iv_document']) expect(fields).not.toContain(f);
    // The second call still fills the shared column.
    expect(ending(p, '.clas.locals_imp.abap')).toMatch(/run_effect = 'BAPI_DOC_CONFIRM'[^\n]* iv_doc = iv_document/);
    expectActivatable(p.scaffold.files);
  });

  test('a selection input the program changes keeps a column of its own beside what the call got', () => {
    const p = prepared(`REPORT zfi_change.
PARAMETERS p_belnr TYPE c LENGTH 10.
START-OF-SELECTION.
  p_belnr = '1'.
  CALL FUNCTION 'BAPI_DOC_RELEASE' EXPORTING iv_belnr = p_belnr.
`);
    expect(fieldsOf(p)).toEqual(expect.arrayContaining(['p_belnr', 'iv_belnr']));
  });
});

test.describe('the service and the job run the action', () => {
  test('the projection has a behavior definition with the action, and its object is in the design', () => {
    const p = prepared(LEFT_OUT);
    const bdefs = p.scaffold.files.filter((f) => f.path.endsWith('.bdef.asbdef'));
    const base = bdefs.find((f) => /_r\.bdef/.test(f.path))!;
    const projection = bdefs.find((f) => /_c\.bdef/.test(f.path))!;
    expect(projection.content).toMatch(/^projection;\nstrict \( 2 \);/);
    // It offers what the base has, on the entity the service exposes.
    for (const m of projection.content.matchAll(/^ {2}use action (\w+);/gm)) expect(base.content).toContain(`static action ${m[1]} `);
    expect(projection.content).toMatch(/use action run_process;/);
    const entity = /define behavior for (\w+)/.exec(projection.content)![1];
    expect(ending(p, '.srvd.srvdsrv')).toContain(`expose ${entity} as`);
    expect(ending(p, '_c.ddls.asddls')).toContain(`define root view entity ${entity}`);
    const xml = p.scaffold.files.find((f) => f.path === projection.path.replace('.asbdef', '.xml'))!.content;
    expect(xml).toContain(`<NAME>${entity}</NAME>`);
    const key = (o: { name: string; type: string }) => `${o.name}.${o.type}`;
    expect(rapDeliveredFromSource(LEFT_OUT)!.objects.map(key).sort()).toEqual(rapObjectsOfFiles(p.scaffold.files.map((f) => f.path)).map(key).sort());
  });

  test('the application job of a writing program executes the action and commits; a range it cannot take stops it', () => {
    const p = prepared(LEFT_OUT);
    const job = ending(p, '_job.clas.abap');
    expect(job).toMatch(/MODIFY ENTITIES OF \w+_r\s+ENTITY Rec\s+EXECUTE run_process/);
    expect(job).toContain('COMMIT ENTITIES.');
    expect(job).not.toMatch(/_logic\( \)->run/);
    // The selection reaches the action whole: the parameter, and the range as from and to.
    const param = ending(p, '_p.ddls.asddls');
    for (const f of ['p_vbeln', 's_vbeln_from', 's_vbeln_to']) {
      expect(param).toContain(`  ${f} : abap.char( 10 );`);
      expect(job).toContain(`ls_param-${f} = ls_par-`);
    }
    expect(job).toMatch(/ls_param-s_vbeln_from IS NOT INITIAL\.\s+RAISE EXCEPTION NEW/);
  });

  test('a program that writes nothing keeps its job on the logic class and gets no behavior', () => {
    const p = prepared(`REPORT zmm_list.
DATA gt_mara TYPE STANDARD TABLE OF mara WITH DEFAULT KEY.
START-OF-SELECTION.
  IF sy-batch = 'X'.
    SELECT * FROM mara INTO TABLE gt_mara.
  ENDIF.
`);
    expect(p.scaffold.files.some((f) => f.path.includes('.bdef.'))).toBe(false);
    const job = p.scaffold.files.find((f) => f.path.endsWith('_job.clas.abap'));
    if (job) expect(job.content).not.toContain('MODIFY ENTITIES');
  });

  test('the scaffold says its version', () => {
    expect(SCAFFOLD_VERSION).toBe(28);
    expect(prepared(LEFT_OUT).scaffold.version).toBe(28);
  });
});
