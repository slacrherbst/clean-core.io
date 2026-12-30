import { test, expect } from '@playwright/test';
import { abapCheck } from '../lib/transformation/abap-check';
import { queryNames, readChange, readQuery } from '../lib/transformation/access-queries';
import { candidateFiles, guardBodyOf, prepareEngineLed, type EngineLedPrepared } from '../lib/transformation/engine-led';
import { withTrace } from '../lib/transformation/trace';
import { planUnits, readEngineFacts } from '../lib/transformation/unit-plan';
import type { ScaffoldFile } from '../lib/transformation/types';

/**
 * Release 3.9.0, scaffold version 28 — a read keeps its selection. The first generation on version 27 read a whole
 * table for a SELECT SINGLE and took the first row; here every statement has a method with the values of its condition.
 * And: MESSAGE … INTO, a routine that only shows a list, a value kept in the ABAP memory, a check on the return code
 * of a statement that is gone. Server-free, on fixtures written for this spec.
 */

/** A routine under 12 lines is folded into its caller: comment lines keep each one a function of its own. */
const long = (source: string) => source.replace(/^FORM \w+\.$/gm, (head) => `${head}\n${'* A line of the original.\n'.repeat(11)}`.trimEnd());

function prepared(source: string): EngineLedPrepared {
  const p = prepareEngineLed({ source, track: 'rap', program: null, decisions: [], contextText: 'PLATFORM KNOWLEDGE (test)' });
  if (!p.ok) throw new Error(p.reason);
  return p;
}
const ending = (p: EngineLedPrepared, end: string) => p.scaffold.files.find((f) => f.path.endsWith(end))!.content;
/** `METHODS name IMPORTING … RAISING …` of the access interface, on one line each. */
const signatures = (p: EngineLedPrepared) =>
  Object.fromEntries([...ending(p, '_access.intf.abap').matchAll(/^ {2}METHODS (\w+)([\s\S]*?)\n {4}RAISING/gm)].map((m) => [m[1], m[2].replace(/\s+/g, ' ').replace(/zif_\w+=>/g, '').trim()]));
const methodIn = (content: string, name: string) => new RegExp(`METHOD (?:\\w+~)?${name}\\.\\n([\\s\\S]*?)\\n {2}ENDMETHOD`).exec(content)?.[1] ?? '';
const unitOf = (p: EngineLedPrepared, routine: string) => p.plan.units.find((u) => u.routine === routine || u.folded.includes(routine))!.id;
const typesOf = (p: EngineLedPrepared, routine: string) => p.scaffold.rap!.unitTypes[unitOf(p, routine)];
const expectActivatable = (files: readonly ScaffoldFile[]) => {
  const r = abapCheck(files);
  expect(r.ran).toBe(true);
  if (r.ran) expect(r.activation.activatable, JSON.stringify(r.findings.filter((f) => f.kind === 'syntax' || f.kind === 'parser').slice(0, 5))).toBe(true);
};
/** The bodies pass the fill checks, and scaffold and bodies together pass abaplint. */
const expectFilled = (p: EngineLedPrepared, bodies: Record<string, string>) => {
  const byUnit = new Map(Object.entries(bodies).map(([routine, body]) => [unitOf(p, routine), body]));
  for (const [id, body] of byUnit) expect(guardBodyOf(p)(id, body, []), id).toBeNull();
  const files = candidateFiles(p, byUnit);
  for (const body of byUnit.values()) expect(files.some((f) => f.content.includes(body.split('\n')[0].trim()))).toBe(true);
  expectActivatable(files);
};

const DATA = `REPORT zsd_open_orders.
TABLES vbak.
PARAMETERS: p_vkorg TYPE vkorg, p_max TYPE i DEFAULT 50, p_note TYPE c LENGTH 20, p_day TYPE d.
SELECT-OPTIONS s_vbeln FOR vbak-vbeln.
TYPES: BEGIN OF ty_order,
         vbeln TYPE c LENGTH 10,
         kunnr TYPE c LENGTH 10,
         vkorg TYPE c LENGTH 4,
       END OF ty_order.
DATA: gt_order TYPE STANDARD TABLE OF ty_order,
      gt_more  TYPE STANDARD TABLE OF ty_order,
      gs_order TYPE ty_order,
      gv_where TYPE string,
      gv_name  TYPE c LENGTH 35,
      gv_city  TYPE c LENGTH 35,
      gv_open  TYPE i,
      gv_msg   TYPE string,
      gv_cur   TYPE cursor.
`;

const READS = long(`${DATA}
START-OF-SELECTION.
  PERFORM read_orders.
  PERFORM read_partners.
  PERFORM read_items.
  PERFORM change_orders.

FORM read_orders.
  SELECT vbeln kunnr vkorg FROM vbak
    INTO CORRESPONDING FIELDS OF TABLE gt_order
    UP TO p_max ROWS
    WHERE vbeln IN s_vbeln AND vkorg = p_vkorg.
  SELECT COUNT( * ) FROM vbak INTO gv_open WHERE vkorg = p_vkorg AND erdat >= p_day.
  gv_where = 'vkorg = p_vkorg'.
  SELECT vbeln kunnr vkorg FROM vbak INTO CORRESPONDING FIELDS OF TABLE gt_more WHERE (gv_where).
ENDFORM.

FORM read_partners.
  LOOP AT gt_order INTO gs_order.
    SELECT SINGLE name1 ort01 FROM kna1 INTO (gv_name, gv_city) WHERE kunnr = gs_order-kunnr.
    IF sy-subrc <> 0.
      CONTINUE.
    ENDIF.
    gv_open = gv_open + 1.
  ENDLOOP.
  SELECT SINGLE name1 ort01 FROM kna1 INTO (gv_name, gv_city) WHERE kunnr = gs_order-kunnr.
ENDFORM.

FORM read_items.
  SELECT vbeln FROM vbap APPENDING CORRESPONDING FIELDS OF TABLE gt_more
    FOR ALL ENTRIES IN gt_order WHERE vbeln = gt_order-vbeln AND werks = 'DE01'.
ENDFORM.

FORM change_orders.
  UPDATE vbak SET ernam = p_note bname = 'BATCH' WHERE vbeln = gs_order-vbeln.
  UPDATE zsd_log SET note = p_note cnt = cnt + 1 WHERE vbeln = gs_order-vbeln.
  DELETE FROM zsd_log WHERE vkorg = p_vkorg AND erdat < p_day.
ENDFORM.
`);

/** The predicate of the check behind the first SELECT SINGLE. */
const WHEN = `when_g${String(READS.split('\n').findIndex((l) => l.includes('IF sy-subrc <> 0')) + 1).padStart(4, '0')}`;

test.describe('A: a statement and the values of its condition', () => {
  test('what one statement hands over, and what its method is called', () => {
    const read = (sql: string) => {
      const q = readQuery(sql) ?? readChange(sql);
      return q && [queryNames(q)[0], q.shape, q.pairs.map((p) => `${p.formal}=${p.actual}`).join(' ')];
    };
    expect(read('SELECT SINGLE name1 FROM kna1 INTO gv_name WHERE kunnr = gs_order-kunnr')).toEqual(['read_kna1_by_kunnr', 'row', 'iv_kunnr=gs_order-kunnr']);
    expect(read('SELECT vbeln FROM vbak INTO TABLE gt WHERE vbeln IN s_vbeln')).toEqual(['read_vbak_by_vbeln', 'rows', 'it_vbeln=s_vbeln']);
    expect(read("SELECT vbeln FROM vbak INTO TABLE gt WHERE mandt = sy-mandt AND auart IN ('TA', p_auart) AND erdat BETWEEN p_from AND p_to")).toEqual(['read_vbak_by_auart_erdat', 'rows', 'iv_auart=p_auart iv_erdat_from=p_from iv_erdat_to=p_to']);
    expect(read('SELECT vbeln FROM vbap INTO TABLE gt FOR ALL ENTRIES IN gt_order WHERE vbeln = gt_order-vbeln AND werks = p_werks')).toEqual(['read_vbap_for_gt_order', 'rows', 'it_keys=gt_order iv_werks=p_werks']);
    expect(read('SELECT vbeln FROM vbak WHERE vbeln IN ( SELECT vbeln FROM vbap WHERE matnr = @p_matnr ) AND kunnr = @p_kunnr INTO TABLE @DATA(lt)')).toEqual(['read_vbak_by_vbeln_kunnr', 'rows', 'iv_kunnr=p_kunnr iv_matnr=p_matnr']);
    expect(read('SELECT a~vbeln, b~posnr FROM vbak AS a JOIN vbap AS b ON a~vbeln = b~vbeln WHERE a~kunnr = @p_kunnr INTO TABLE @DATA(lt)')).toEqual(['read_vbak_vbap_by_kunnr', 'rows', 'iv_kunnr=p_kunnr']);
    expect(read('SELECT COUNT(*) FROM vbak INTO gv_n WHERE vkorg = p_vkorg')).toEqual(['count_vbak_by_vkorg', 'count', 'iv_vkorg=p_vkorg']);
    expect(read('SELECT * FROM vbak INTO TABLE gt WHERE (gv_where)')).toEqual(['read_vbak_by_condition', 'rows', 'iv_where=gv_where']);
    expect(read("UPDATE vbak SET ernam = p_note bname = 'X' WHERE vbeln = p_vbeln")).toEqual(['update_vbak_by_vbeln', 'change', 'iv_set_ernam=p_note iv_vbeln=p_vbeln']);
    expect(read('DELETE FROM zsd_log WHERE erdat < p_day')).toEqual(['delete_zsd_log_by_erdat', 'delete', 'iv_erdat_to=p_day']);
    // Whole rows are no statement with a condition.
    for (const sql of ['UPDATE zsd_log FROM gs_log', 'DELETE zsd_log FROM TABLE gt_log', 'MODIFY zsd_log FROM TABLE gt_log', 'INSERT zsd_log FROM gs_log']) expect(read(sql), sql).toBeNull();
  });

  test('one method per distinct statement, typed by what the original hands over', () => {
    const s = signatures(prepared(READS));
    expect(s).toEqual({
      read_vbak_by_vbeln_vkorg: 'IMPORTING it_vbeln TYPE ty_vbeln iv_vkorg TYPE vkorg iv_max_rows TYPE i CHANGING ct_rows TYPE ANY TABLE',
      count_vbak_by_vkorg_erdat: 'IMPORTING iv_vkorg TYPE vkorg iv_erdat_from TYPE d CHANGING cv_count TYPE i',
      read_vbak_by_condition: 'IMPORTING iv_where TYPE string CHANGING ct_rows TYPE ANY TABLE',
      // The same SELECT at two places is one method.
      read_kna1_by_kunnr: 'IMPORTING iv_kunnr TYPE ty_kunnr CHANGING cs_row TYPE ty_kna1_row cv_found TYPE abap_bool OPTIONAL',
      read_vbap_for_gt_order: 'IMPORTING it_keys TYPE ty_keys CHANGING ct_rows TYPE ANY TABLE',
      update_vbak_by_vbeln: 'IMPORTING iv_set_ernam TYPE ty_set_ernam iv_vbeln TYPE ty_kunnr',
      update_zsd_log_by_vbeln: 'IMPORTING iv_set_note TYPE ty_set_ernam iv_vbeln TYPE ty_kunnr',
      delete_zsd_log_by_vkorg_erdat: 'IMPORTING iv_vkorg TYPE vkorg iv_erdat_to TYPE d',
    });
  });

  test('the interface and the default implementation quote the statement', () => {
    const p = prepared(READS);
    const doc = ending(p, '_access.intf.abap').replace(/\n {2}"! /g, ' ');
    expect(doc).toContain('SELECT SINGLE name1 ort01 FROM kna1 WHERE kunnr = gs_order-kunnr. cs_row gets the row, filled by column name, and cv_found says whether there is one. iv_kunnr is gs_order-kunnr.');
    const impl = ending(p, '_access.clas.abap');
    expect(methodIn(impl, 'read_vbap_for_gt_order')).toContain("\" The statement: SELECT vbeln FROM vbap FOR ALL ENTRIES IN gt_order WHERE vbeln = gt_order-vbeln AND werks =\n    \" 'DE01'");
    expect(methodIn(impl, 'read_vbap_for_gt_order')).toContain('An empty it_keys drops the conditions on it: the original then reads every row.');
    // A condition built at run time is a text, and a decision.
    expect(methodIn(impl, 'read_vbak_by_condition')).toMatch(/@cc-decision VBAK \(L\d+\): the original builds WHERE at run time - decide which conditions can occur/);
    expect(methodIn(impl, 'update_vbak_by_vbeln')).toContain('Changes the rows of this condition and only these columns.');
  });

  test('the checklist shows the call with its values, and a call without them is refused', () => {
    const p = prepared(READS);
    const types = typesOf(p, 'READ_PARTNERS');
    expect(types).toContain('mo_access->read_kna1_by_kunnr( EXPORTING iv_kunnr = gs_order-kunnr CHANGING cs_row = ls_row cv_found = lv_found ); only where lv_found is set: gv_name = ls_row-name1, gv_city = ls_row-ort01');
    expect(types).toContain(`IF ${WHEN}( iv_sy_subrc = COND #( WHEN lv_found = abap_true THEN 0 ELSE 4 ) ) = abap_true.`);
    const guard = guardBodyOf(p);
    const whole = guard(unitOf(p, 'READ_PARTNERS'), `DATA ls_row TYPE ty_kna1_row.\nmo_access->read_kna1_by_kunnr( CHANGING cs_row = ls_row ).\nIF ${WHEN}( iv_sy_subrc = 0 ) = abap_true.\n  RETURN.\nENDIF.`, []);
    expect(whole).toContain("mo_access->read_kna1_by_kunnr( ) without iv_kunnr — the original's statement has a condition: hand in iv_kunnr = gs_order-kunnr");
    // A nested call or a literal in the arguments does not hide a parameter, and none is invented.
    expect(guard(unitOf(p, 'CHANGE_ORDERS'), "mo_access->update_vbak_by_vbeln( iv_set_ernam = p_note iv_vbeln = CONV #( |{ gs_order-vbeln }| ) ).\nmo_access->update_zsd_log_by_vbeln( iv_set_note = p_note iv_vbeln = gs_order-vbeln ).\nmo_access->delete_zsd_log_by_vkorg_erdat( iv_vkorg = p_vkorg iv_erdat_to = p_day ).", [])).toBeNull();
  });

  test('a FOR ALL ENTRIES over an empty table is a decision, and a silent guard is refused', () => {
    const p = prepared(READS);
    expect(methodIn(ending(p, '_logic.clas.abap'), 'read_items')).toMatch(/@cc-decision AN EMPTY GT_ORDER IN FOR ALL ENTRIES \(L\d+\): the original does not ask first, and then reads every row of VBAP/);
    const call = 'mo_access->read_vbap_for_gt_order( EXPORTING it_keys = gt_order CHANGING ct_rows = lt_rows ).';
    const guarded = `DATA lt_rows TYPE STANDARD TABLE OF ty_vbap_row WITH EMPTY KEY.\nIF gt_order IS NOT INITIAL.\n  ${call}\nENDIF.`;
    const id = unitOf(p, 'READ_ITEMS');
    const line = READS.split('\n').findIndex((l) => l.includes('FROM vbap APPENDING')) + 1;
    expect(guardBodyOf(p)(id, guarded, [])).toContain(`the body reads L${line} only where gt_order has rows; the original does not ask`);
    expect(guardBodyOf(p)(id, `" @cc-decision L${line} an empty order list reads no item: is that wanted?\n${guarded}`, [])).toBeNull();
    // An original that asks first needs no decision, and its IF is no addition.
    const asks = READS.replace('  SELECT vbeln FROM vbap', '  CHECK gt_order IS NOT INITIAL.\n  SELECT vbeln FROM vbap');
    expect(ending(prepared(asks), '_logic.clas.abap')).not.toContain('AN EMPTY GT_ORDER');
  });

  test('a change reaches the save phase as values: the record holds what was set, and no row is read for it', () => {
    const pool = ending(prepared(READS), 'locals_imp.abap');
    const sap = methodIn(pool, 'update_vbak_by_vbeln');
    expect(sap).toContain("APPEND VALUE #( run_effect = 'VBAK' ernam = iv_set_ernam vbeln = iv_vbeln ) TO mt_records.");
    expect(sap).toContain("DATA(ls_write) = VALUE ty_write( method = 'update_vbak_by_vbeln' ).");
    // The original's own table: records of the business object, a deletion said as one.
    expect(methodIn(pool, 'update_zsd_log_by_vbeln')).toContain("run_effect = 'ZSD_LOG' note = iv_set_note vbeln = iv_vbeln");
    expect(methodIn(pool, 'delete_zsd_log_by_vkorg_erdat')).toContain("run_effect = 'DELETE ZSD_LOG' vkorg = iv_vkorg");
    expect(methodIn(pool, 'flush')).toContain("WHEN 'update_vbak_by_vbeln'.");
  });

  test('bodies for every shape pass the fill checks and abaplint', () => {
    expectFilled(prepared(READS), {
      READ_ORDERS: `mo_access->read_vbak_by_vbeln_vkorg( EXPORTING it_vbeln = s_vbeln iv_vkorg = p_vkorg iv_max_rows = p_max CHANGING ct_rows = gt_order ).
mo_access->count_vbak_by_vkorg_erdat( EXPORTING iv_vkorg = p_vkorg iv_erdat_from = p_day CHANGING cv_count = gv_open ).
gv_where = 'vkorg = p_vkorg'.
mo_access->read_vbak_by_condition( EXPORTING iv_where = gv_where CHANGING ct_rows = gt_more ).`,
      READ_PARTNERS: `DATA ls_row TYPE ty_kna1_row.
LOOP AT gt_order INTO gs_order.
  DATA(lv_found) = abap_false.
  mo_access->read_kna1_by_kunnr( EXPORTING iv_kunnr = gs_order-kunnr CHANGING cs_row = ls_row cv_found = lv_found ).
  IF ${WHEN}( iv_sy_subrc = COND #( WHEN lv_found = abap_true THEN 0 ELSE 4 ) ) = abap_true.
    CONTINUE.
  ENDIF.
  gv_name = ls_row-name1.
  gv_city = ls_row-ort01.
  gv_open = gv_open + 1.
ENDLOOP.`,
      READ_ITEMS: `DATA lt_rows TYPE STANDARD TABLE OF ty_vbap_row WITH EMPTY KEY.
mo_access->read_vbap_for_gt_order( EXPORTING it_keys = gt_order CHANGING ct_rows = lt_rows ).
gt_more = CORRESPONDING #( BASE ( gt_more ) lt_rows ).`,
      CHANGE_ORDERS: `mo_access->update_vbak_by_vbeln( iv_set_ernam = p_note iv_vbeln = gs_order-vbeln ).
mo_access->update_zsd_log_by_vbeln( iv_set_note = p_note iv_vbeln = gs_order-vbeln ).
mo_access->delete_zsd_log_by_vkorg_erdat( iv_vkorg = p_vkorg iv_erdat_to = p_day ).`,
    });
  });
});

test.describe('B: MESSAGE', () => {
  const p = prepared(READS);
  const refusal = (statement: string) => guardBodyOf(p)(unitOf(p, 'CHANGE_ORDERS'), `${statement}\nmo_access->update_vbak_by_vbeln( iv_set_ernam = p_note iv_vbeln = gs_order-vbeln ).\nmo_access->update_zsd_log_by_vbeln( iv_set_note = p_note iv_vbeln = gs_order-vbeln ).\nmo_access->delete_zsd_log_by_vkorg_erdat( iv_vkorg = p_vkorg iv_erdat_to = p_day ).`, []);

  test('MESSAGE … INTO is ABAP Cloud', () => {
    for (const s of ['MESSAGE e001(zsd) WITH p_vkorg INTO gv_msg.', "MESSAGE ID 'ZSD' TYPE 'W' NUMBER '002' WITH p_vkorg INTO DATA(lv_text).", 'MESSAGE e001(zsd)\n  INTO gv_msg.']) expect(refusal(s), s).toBeNull();
  });

  test('a form that shows is refused with the statement to write instead', () => {
    expect(refusal('MESSAGE e001(zsd) WITH p_vkorg.')).toMatch(/MESSAGE of TYPE E refuses: write MESSAGE e001\(zsd\) WITH p_vkorg INTO DATA\(lv_text\)\. RAISE EXCEPTION NEW zcx_\w+_refusal\( guard = '<guard id or empty>' text = lv_text \)\./);
    expect(refusal("MESSAGE s002(zsd) DISPLAY LIKE 'E'.")).toContain('MESSAGE of TYPE S only informs: write MESSAGE s002(zsd) INTO DATA(lv_text). APPEND lv_text TO mt_messages.');
    expect(refusal("MESSAGE 'Done, INTO the archive' TYPE 'I'.")).toContain("write APPEND 'Done, INTO the archive' TO mt_messages.");
    expect(refusal('MESSAGE lx_error.')).toContain('MESSAGE … INTO lv_text is');
    expect(refusal('DESCRIBE TABLE gt_order LINES gv_open.')).toContain('n = lines( t )');
  });
});

const SHOWS = long(`${DATA}
START-OF-SELECTION.
  PERFORM read_orders.
  PERFORM show_grid.
  PERFORM show_list.
  PERFORM show_some.

FORM read_orders.
  SELECT vbeln kunnr vkorg FROM vbak INTO CORRESPONDING FIELDS OF TABLE gt_order WHERE vkorg = p_vkorg.
ENDFORM.

FORM show_grid.
  DATA: ls_layout TYPE slis_layout_alv, ls_field TYPE slis_fieldcat_alv, lt_field TYPE slis_t_fieldcat_alv.
  ls_layout-zebra = 'X'.
  ls_field-fieldname = 'VBELN'.
  APPEND ls_field TO lt_field.
  CALL FUNCTION 'REUSE_ALV_GRID_DISPLAY'
    EXPORTING is_layout = ls_layout it_fieldcat = lt_field
    TABLES t_outtab = gt_order
    EXCEPTIONS OTHERS = 1.
  IF sy-subrc <> 0.
    MESSAGE 'The list cannot be shown' TYPE 'I'.
  ENDIF.
ENDFORM.

FORM show_list.
  WRITE: / 'Orders'.
  LOOP AT gt_order INTO gs_order.
    WRITE: / gs_order-vbeln, gs_order-kunnr.
  ENDLOOP.
  ULINE.
ENDFORM.

FORM show_some.
  LOOP AT gt_order INTO gs_order.
    CHECK gs_order-kunnr IS NOT INITIAL.
    WRITE: / gs_order-vbeln.
  ENDLOOP.
ENDFORM.
`);

test.describe('C: a routine that only shows', () => {
  test('is written by the engine, without a model call', () => {
    const p = prepared(SHOWS);
    const logic = ending(p, '_logic.clas.abap');
    expect(methodIn(logic, 'show_grid')).toContain('" Written by the engine: the original only shows GT_ORDER here, and the app does that.');
    expect(methodIn(logic, 'show_grid')).toContain('@cc-omitted ALV LIST OF GT_ORDER');
    // The loop leaves its last row in the global work area, as the original does.
    expect(methodIn(logic, 'show_list')).toContain('IF gt_order IS NOT INITIAL.\n      gs_order = gt_order[ lines( gt_order ) ].\n    ENDIF.');
    for (const routine of ['SHOW_GRID', 'SHOW_LIST']) {
      expect(p.fillUnits.map((u) => u.unitId)).not.toContain(unitOf(p, routine));
      expect(methodIn(logic, routine.toLowerCase())).not.toContain('@cc-fill');
    }
    // A routine that decides which rows to show is still the model's.
    expect(p.fillUnits.map((u) => u.unitId)).toContain(unitOf(p, 'SHOW_SOME'));
    const trace = withTrace(p.plan, p.scaffold, p.scaffold.files, []).files.find((f) => f.path === 'TRACE.md')!.content;
    expect(trace).toMatch(new RegExp(`\\| ${unitOf(p, 'SHOW_GRID')} [^\\n]*engine`));
    expectActivatable(p.scaffold.files);
  });

  test('one statement that is not the display, and the unit stays the model\'s', () => {
    for (const other of ['  SORT gt_order BY kunnr.', '  gv_open = gv_open + 1.', '  PERFORM read_orders.', '  DELETE gt_order INDEX 1.']) {
      const p = prepared(SHOWS.replace("  ls_layout-zebra = 'X'.", `  ls_layout-zebra = 'X'.\n${other}`));
      expect(p.fillUnits.map((u) => u.unitId), other).toContain(unitOf(p, 'SHOW_GRID'));
    }
  });
});

const MEMORY = long(`${DATA}
START-OF-SELECTION.
  PERFORM read_orders.
  PERFORM park.
  PERFORM pick_up.

FORM read_orders.
  SELECT vbeln kunnr vkorg FROM vbak INTO CORRESPONDING FIELDS OF TABLE gt_order WHERE vkorg = p_vkorg.
  gv_open = lines( gt_order ).
  IF gv_open > 100.
    gv_open = 100.
  ENDIF.
ENDFORM.

FORM park.
  EXPORT orders = gt_order TO MEMORY ID 'ZSD_ORD'.
  CLEAR gt_order.
  SET PARAMETER ID 'VKO' FIELD p_vkorg.
  EXPORT gv_name TO MEMORY ID 'ZSD_OTHER'.
ENDFORM.

FORM pick_up.
  IMPORT orders = gt_order FROM MEMORY ID 'ZSD_ORD'.
  IF sy-subrc <> 0.
    RETURN.
  ENDIF.
  GET PARAMETER ID 'VKO' FIELD gv_city.
ENDFORM.
`);

test.describe('D: a value left in the session and taken back in the same run', () => {
  test('lives in an attribute, started empty by every run', () => {
    const p = prepared(MEMORY);
    const logic = ending(p, '_logic.clas.abap');
    expect(logic).toContain("DATA mem_orders TYPE STANDARD TABLE OF ty_order WITH DEFAULT KEY. \" EXPORT ORDERS TO MEMORY ID 'ZSD_ORD'");
    expect(logic).toContain('DATA mem_par_vko TYPE vkorg.');
    expect(logic).toContain('CLEAR: mem_orders, mem_par_vko.');
    expect(logic).toMatch(/@cc-decision EXPORT ORDERS TO MEMORY ID 'ZSD_ORD' \(L\d+\): the same run reads it back at L\d+: the class keeps the value in mem_orders/);
    // What nobody in the program reads back stays a decision without an attribute.
    expect(logic).toMatch(/@cc-decision EXPORT GV_NAME TO MEMORY ID 'ZSD_OTHER' \(L\d+\): the value is left for another program/);
    expect(logic).not.toContain('mem_gv_name');
  });

  test('the checklist says both ways, and a body that forgets one is refused', () => {
    const p = prepared(MEMORY);
    const id = unitOf(p, 'PARK');
    const types = `${typesOf(p, 'PARK')}\n${typesOf(p, 'PICK_UP')}`;
    expect(types).toContain("EXPORT ORDERS TO MEMORY ID 'ZSD_ORD' -> mem_orders = gt_order.");
    expect(types).toContain("IMPORT ORDERS FROM MEMORY ID 'ZSD_ORD' -> gt_order = mem_orders. The value is there, so sy-subrc is 0");
    const park = 'mem_orders = gt_order.\nCLEAR gt_order.\nmem_par_vko = p_vkorg.';
    const back = 'gt_order = mem_orders.\ngv_city = mem_par_vko.';
    expect(guardBodyOf(p)(id, 'CLEAR gt_order.\nmem_par_vko = p_vkorg.', [])).toContain('EXPORT ORDERS TO MEMORY');
    expect(guardBodyOf(p)(unitOf(p, 'PICK_UP'), 'gv_city = mem_par_vko.', [])).toContain('IMPORT ORDERS FROM MEMORY');
    // The check on sy-subrc behind the IMPORT asks nothing: the value is always there.
    expect(p.scaffold.required[unitOf(p, 'PICK_UP')] ?? []).toEqual([]);
    expectFilled(p, { PARK: park, PICK_UP: back });
  });

  test('a read that comes first was filled by somebody else', () => {
    const p = prepared(MEMORY.replace("  EXPORT orders = gt_order TO MEMORY ID 'ZSD_ORD'.\n  CLEAR gt_order.", "  IMPORT orders = gt_order FROM MEMORY ID 'ZSD_ORD'.\n  EXPORT orders = gt_order TO MEMORY ID 'ZSD_ORD'.").replace("  IMPORT orders = gt_order FROM MEMORY ID 'ZSD_ORD'.\n  IF", '  IF'));
    expect(ending(p, '_logic.clas.abap')).toContain('the value was left by another program');
    expect(ending(p, '_logic.clas.abap')).not.toContain('mem_orders');
  });
});

const CURSOR = (leave: string) => long(`${DATA}
START-OF-SELECTION.
  PERFORM fetch_orders.
  PERFORM post.

FORM fetch_orders.
  OPEN CURSOR gv_cur FOR SELECT vbeln kunnr vkorg FROM vbak WHERE vkorg = p_vkorg.
  DO.
    FETCH NEXT CURSOR gv_cur INTO TABLE gt_more PACKAGE SIZE 100.
    IF sy-subrc <> 0.
      ${leave}.
    ENDIF.
    APPEND LINES OF gt_more TO gt_order.
  ENDDO.
  CLOSE CURSOR gv_cur.
ENDFORM.

FORM post.
  CALL FUNCTION 'Z_SD_POST' EXPORTING iv_vkorg = p_vkorg EXCEPTIONS OTHERS = 1.
  IF sy-subrc <> 0.
    RETURN.
  ENDIF.
  gv_open = gv_open + 1.
ENDFORM.
`);

test.describe('E: a check on the return code of a statement that is gone', () => {
  test('the end of a cursor is answered by the frame', () => {
    const p = prepared(CURSOR('EXIT'));
    const id = unitOf(p, 'FETCH_ORDERS');
    const guard = p.plan.guards.find((g) => /sy-subrc/.test(g.condition) && g.unitId === id)!;
    expect(p.scaffold.required[id] ?? []).toEqual([]);
    expect(methodIn(ending(p, '_logic.clas.abap'), 'fetch_orders')).toMatch(/@cc-omitted THE CHECK SY-SUBRC <> 0 \(L\d+\): it ends the loop when the cursor at L\d+ has no more rows/);
    expect(typesOf(p, 'FETCH_ORDERS')).toContain(`${guard.id}: the frame answers it already`);
    // The predicate stays, with the engine's cases of it.
    expect(ending(p, '_logic.clas.abap')).toContain(`METHOD when_${guard.id.replace('-', '').toLowerCase()}.`);
    expectFilled(p, { FETCH_ORDERS: 'mo_access->read_vbak_by_vkorg( EXPORTING iv_vkorg = p_vkorg CHANGING ct_rows = gt_more ).\nAPPEND LINES OF gt_more TO gt_order.\nCLEAR gt_more.' });
  });

  test('a RETURN there leaves the routine too, and a call that can fail is still asked', () => {
    const p = prepared(CURSOR('RETURN'));
    expect(p.scaffold.required[unitOf(p, 'FETCH_ORDERS')]).toHaveLength(1);
    expect(p.scaffold.required[unitOf(p, 'POST')]?.length).toBeGreaterThan(0);
    expect(typesOf(p, 'POST')).toMatch(/iv_sy_subrc = <0, or 4 where zcx_\w+_access is caught>/);
  });
});

/* -------- constants in a check --------------------------------------------------------------------------- */

test.describe('a check compared with a constant', () => {
  const SOURCE = `REPORT zsd_limits.
PARAMETERS: p_qty TYPE i, p_type TYPE c LENGTH 1.
CONSTANTS: gc_first TYPE i VALUE 1, gc_max TYPE i VALUE 10,
           BEGIN OF gc_type, open TYPE c LENGTH 1 VALUE 'O', qty TYPE i VALUE 5, END OF gc_type.
DATA qty TYPE i.
START-OF-SELECTION.
  PERFORM check_order.
  PERFORM check_other.
FORM check_order.
  CONSTANTS lc_low TYPE i VALUE 2.
  IF p_qty > gc_max.
    MESSAGE 'Too many' TYPE 'E'.
  ENDIF.
  IF p_type <> gc_type-open.
    MESSAGE 'Not open' TYPE 'E'.
  ENDIF.
  IF p_qty < lc_low.
    MESSAGE 'Too few' TYPE 'E'.
  ENDIF.
ENDFORM.
FORM check_other.
  DATA: gc_max TYPE i, lc_low TYPE i.
  gc_max = p_qty * 2.
  lc_low = p_qty - 1.
  qty = p_qty + 1.
  IF p_qty > gc_max.
    MESSAGE 'Own value' TYPE 'E'.
  ENDIF.
  IF p_qty < qty.
    MESSAGE 'Computed' TYPE 'E'.
  ENDIF.
ENDFORM.`;
  const bases = (engineVersion: string) =>
    planUnits(SOURCE, {}, readEngineFacts(SOURCE, engineVersion)).guards.map((g) => [g.condition, g.basis]);

  test('a constant is raw where it is declared; a variable of the same name in another routine stays a computed value', () => {
    expect(bases('3.9.0')).toEqual([
      ['p_qty > gc_max', 'raw'],
      ['p_type <> gc_type-open', 'raw'],
      ['p_qty < lc_low', 'raw'],
      ['p_qty > gc_max', 'derived'],
      // `qty` is also a component of gc_type: a component is no name of its own.
      ['p_qty < qty', 'derived'],
    ]);
  });

  test('a plan of an earlier engine stays as it was', () => {
    expect(bases('3.8.0')[0]).toEqual(['p_qty > gc_max', 'derived']);
  });
});
