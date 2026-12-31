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
