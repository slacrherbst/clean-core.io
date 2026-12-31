import { test, expect } from '@playwright/test';
import { abapCheck } from '../lib/transformation/abap-check';
import { changingCalls } from '../lib/transformation/local-dispatch';
import { candidateFiles, guardBodyOf, normalizeBodyOf, prepareEngineLed } from '../lib/transformation/engine-led';

/**
 * Release 3.9.5: the classes of the original become one class with a method each. A body that still calls
 * `lcl_guard=>require( … )` named a class the package does not have; the engine writes the method instead. Server-free.
 */
const SOURCE = `REPORT z_static_shape.
CLASS lcx_domain DEFINITION INHERITING FROM cx_static_check.
ENDCLASS.
CLASS lcl_guard DEFINITION FINAL.
  PUBLIC SECTION.
    CLASS-METHODS id_ok IMPORTING iv_id TYPE string RETURNING VALUE(rv_ok) TYPE abap_bool.
ENDCLASS.
CLASS lcl_guard IMPLEMENTATION.
  METHOD id_ok.
    FIND REGEX '^[A-Z0-9]{1,20}$' IN iv_id.
    IF sy-subrc = 0.
      rv_ok = abap_true.
    ENDIF.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_demo DEFINITION FINAL.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl_demo IMPLEMENTATION.
  METHOD run.
    DATA lv_ok TYPE abap_bool.
    lv_ok = lcl_guard=>id_ok( iv_id = 'A1' ).
    IF lv_ok = abap_false.
      MESSAGE 'The id is not allowed' TYPE 'E'.
    ENDIF.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  lcl_demo=>run( ).
`;

const p = prepareEngineLed({ source: SOURCE, track: 'rap', program: null, decisions: [], contextText: '' });
if (!p.ok) throw new Error(p.reason);
const unit = (routine: string) => p.plan.units.find((u) => u.routine?.toUpperCase() === routine)!;

test('a call of a class of the original becomes the method it is in the package', () => {
  const write = normalizeBodyOf(p);
  // The class has a RUN of its own already, so the old one got another name.
  expect(write('U00', 'lcl_demo=>run( ).')).toBe('run_2( ).');
  const id = unit('RUN').id;
  expect(write(id, 'DATA(lv_ok) = LCL_GUARD=>ID_OK( iv_id = `A1` ).')).toBe('DATA(lv_ok) = id_ok( iv_id = `A1` ).');
  // A text, a comment, another class and a class the program does not have stay as they are.
  for (const same of ["lv_text = 'lcl_demo=>run( )'.", '" the original: lcl_demo=>run( )', 'cl_abap_unit_assert=>fail( ).', 'zcl_lcl_demo=>run( ).', 'lcl_other=>run( ).']) expect(write(id, same), same).toBe(same);
});

test('the package with such a body has the class it names', () => {
  const body = 'lcl_demo=>run( ).';
  const unknown = (b: string) => {
    const r = abapCheck(candidateFiles(p, new Map([['U00', b]])));
    return r.ran ? r.findings.map((f) => f.message).filter((m) => /lcl_demo/i.test(m)) : ['not run'];
  };
  expect(unknown(body).length).toBeGreaterThan(0);
  const written = normalizeBodyOf(p)('U00', body);
  expect(guardBodyOf(p)('U00', written, [])).toBeNull();
  expect(unknown(written)).toEqual([]);
});

test('what a method hands back is taken with CHANGING, as the package declares it', () => {
  const s = { U05: 'METHODS analyse IMPORTING is_site TYPE ty_site CHANGING et_views TYPE tt_views et_loads TYPE tt_loads.', U06: 'METHODS other EXPORTING ev_a TYPE i.' };
  const to = (b: string) => changingCalls(b, s);
  expect(to('analyse( EXPORTING is_site = is_site IMPORTING et_views = lt_before et_loads = lt_loads ).')).toBe('analyse( EXPORTING is_site = is_site CHANGING et_views = lt_before et_loads = lt_loads ).');
  expect(to('me->analyse( EXPORTING is_site = f( a = 1 ) IMPORTING et_views = lt_a CHANGING et_loads = lt_b ).').replace(/\s+/g, ' ')).toBe('me->analyse( EXPORTING is_site = f( a = 1 ) CHANGING et_views = lt_a et_loads = lt_b ).');
  // An inline declaration, a parameter the method does not have, a method with EXPORTING, another object, a text.
  for (const same of ['analyse( IMPORTING et_views = DATA(lt_x) ).', 'analyse( IMPORTING et_none = lt_x ).', 'other( IMPORTING ev_a = lv_a ).', 'lo_x->analyse( IMPORTING et_views = lt_x ).', "lv = 'analyse( IMPORTING et_views = lt_x )'."]) expect(to(same), same).toBe(same);
});

/** A function module called with a text of 80 characters in one routine and a string in another. */
const TWO_SITES = `REPORT z_two_sites.
PARAMETERS p_file TYPE c LENGTH 80.
DATA gv_path TYPE string.
START-OF-SELECTION.
  PERFORM first.
  PERFORM second USING 'RESULT'.
FORM first.
  CALL FUNCTION 'FILE_GET_NAME'
    EXPORTING parameter_1 = p_file
    IMPORTING file_name = gv_path
    EXCEPTIONS OTHERS = 1.
  IF sy-subrc <> 0.
    MESSAGE 'No path for the input' TYPE 'E'.
  ENDIF.
ENDFORM.
FORM second USING iv_base TYPE string.
  CALL FUNCTION 'FILE_GET_NAME'
    EXPORTING parameter_1 = iv_base
    IMPORTING file_name = gv_path
    EXCEPTIONS OTHERS = 1.
  IF sy-subrc <> 0.
    MESSAGE 'No path for the output' TYPE 'E'.
  ENDIF.
ENDFORM.
`;

test('a parameter two calls hand different types takes both; one type stays that type', () => {
  const intfOf = (source: string) => {
    const q = prepareEngineLed({ source, track: 'rap', program: null, decisions: [], contextText: '' });
    if (!q.ok) throw new Error(q.reason);
    return q.scaffold.files.find((f) => f.path.endsWith('_access.intf.abap'))!.content;
  };
  expect(intfOf(TWO_SITES)).toMatch(/parameter_1 TYPE any\b/i);
  expect(intfOf(TWO_SITES)).toMatch(/file_name TYPE string/i);
  expect(intfOf(TWO_SITES.replace('iv_base TYPE string', 'iv_base LIKE p_file'))).not.toMatch(/parameter_1 TYPE string/i);
});

test('a body may name a type of the package’s own access interface, and no other interface', () => {
  const q = prepareEngineLed({ source: TWO_SITES, track: 'rap', program: null, decisions: [], contextText: '' });
  if (!q.ok) throw new Error(q.reason);
  const name = /([^/]+_access)\.intf\.abap/.exec(q.scaffold.files.map((f) => f.path).join('\n'))![1];
  const id = q.plan.units.find((u) => u.routine?.toUpperCase() === 'SECOND')!.id;
  const says = (body: string) => guardBodyOf(q)(id, body, []) ?? '';
  expect(says(`DATA lv_a TYPE ${name}=>ty_x.`)).not.toContain('calls outside the logic class');
  expect(says('DATA lv_a TYPE zif_other_access=>ty_x.')).toContain('calls outside the logic class');
});

test('a check is written by hand only where the body asks its condition: not in a comment, not where it sets the value', () => {
  const q = prepareEngineLed({
    source: ['REPORT z_state.', 'DATA gv_state TYPE c LENGTH 1.', 'DATA gt_x TYPE STANDARD TABLE OF string.', 'START-OF-SELECTION.', '  PERFORM work.', 'FORM work.', '  LOOP AT gt_x INTO DATA(lv_x).', '    gv_state = lv_x(1).', "    IF gv_state = 'E'.", '      CONTINUE.', '    ENDIF.', "    IF gv_state = 'P'.", "      MESSAGE 'Not allowed in this state' TYPE 'E'.", '    ENDIF.', '    APPEND lv_x TO gt_x.', '  ENDLOOP.', 'ENDFORM.', ''].join('\n'),
    track: 'rap', program: null, decisions: [], contextText: '',
  });
  if (!q.ok) throw new Error(q.reason);
  const id = q.plan.units.find((x) => x.routine?.toUpperCase() === 'WORK')!.id;
  const needed = q.scaffold.required[id] ?? [];
  expect(needed.length).toBeGreaterThan(0);
  const lit = needed.flatMap((x) => x.literals)[0];
  const calls = needed.map((x) => `IF ${x.helper}( ) = abap_true. " gv_state = '${lit}'\n  RETURN.\nENDIF.`).join('\n');
  const says = (body: string) => guardBodyOf(q)(id, body, []) ?? '';
  expect(says(calls)).not.toContain('itself — call the guard instead');
  expect(says(`${calls}\ngv_state = '${lit}'.`)).not.toContain('itself — call the guard instead');
  expect(says(`${calls}\nIF gv_state = '${lit}'.\n  RETURN.\nENDIF.`)).toContain('itself — call the guard instead');
  expect(says(`${calls}\nDATA(lv_y) = xsdbool( gv_state = '${lit}' ).`)).toContain('itself — call the guard instead');
});
