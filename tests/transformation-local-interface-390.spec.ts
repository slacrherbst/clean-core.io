import { test, expect } from '@playwright/test';
import { abapCheck } from '../lib/transformation/abap-check';
import { guardBodyOf, prepareEngineLed, type EngineLedPrepared } from '../lib/transformation/engine-led';

/** Release 3.9.0 — a method behind an interface the program declares, and a selection typed instead of `FOR`. */

const SOURCE = `REPORT z_partner.
INTERFACE zif_part.
  METHODS determine IMPORTING iv_bukrs TYPE bukrs RETURNING VALUE(rv_bukrs) TYPE bukrs.
ENDINTERFACE.
CLASS lcl_std DEFINITION.
  PUBLIC SECTION.
    INTERFACES zif_part.
ENDCLASS.
CLASS lcl_std IMPLEMENTATION.
  METHOD zif_part~determine.
    rv_bukrs = iv_bukrs.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_ch DEFINITION INHERITING FROM lcl_std FINAL.
  PUBLIC SECTION.
    METHODS zif_part~determine REDEFINITION.
ENDCLASS.
CLASS lcl_ch IMPLEMENTATION.
  METHOD zif_part~determine.
    rv_bukrs = 'CH01'.
  ENDMETHOD.
ENDCLASS.
DATA: go_part TYPE REF TO zif_part, gv_out TYPE bukrs.
SELECT-OPTIONS s_bukrs TYPE bkpf-bukrs.
PARAMETERS p_land TYPE land1.
START-OF-SELECTION.
  PERFORM settle.
FORM settle.
  IF p_land = 'CH'.
    CREATE OBJECT go_part TYPE lcl_ch.
  ELSE.
    CREATE OBJECT go_part TYPE lcl_std.
  ENDIF.
  gv_out = go_part->zif_part~determine( iv_bukrs = s_bukrs-low ).
ENDFORM.`;

function prepared(source: string): EngineLedPrepared {
  const p = prepareEngineLed({ source, track: 'rap', program: null, decisions: [], contextText: 'PLATFORM KNOWLEDGE (test)' });
  if (!p.ok) throw new Error(p.reason);
  return p;
}
const p = prepared(SOURCE);
const logic = p.scaffold.files.find((f) => f.path.endsWith('_logic.clas.abap'))!.content;
const unit = (routine: string) => p.plan.units.filter((u) => u.routine?.toUpperCase() === routine || u.folded.includes(routine));

test('both implementations carry the signature of the interface', () => {
  expect(unit('ZIF_PART~DETERMINE')).toHaveLength(2);
  expect(logic.match(/METHODS zif_part_determine(?:_2)?\s+IMPORTING\s+iv_bukrs [^\n]+\s+RETURNING VALUE\(rv_bukrs\)/g)).toHaveLength(2);
  const [std] = unit('ZIF_PART~DETERMINE');
  expect(guardBodyOf(p)(std.id, 'rv_bukrs = iv_bukrs.', [])).toBeNull();
  const r = abapCheck(p.scaffold.files);
  expect(r.ran && r.activation.activatable, JSON.stringify(r.ran ? r.findings.slice(0, 4) : r)).toBe(true);
});

test('the caller is told which methods stand for the object, and a body that calls none is refused', () => {
  const [settle] = unit('SETTLE');
  const guard = (body: string) => guardBodyOf(p)(settle.id, body, []) ?? '';
  expect(guard("IF p_land = 'CH'.\n  gv_out = s_bukrs-low.\nENDIF.")).toMatch(/neither does nor marks: L34/);
  expect(guard("DATA lv_bukrs TYPE bukrs.\nlv_bukrs = VALUE #( s_bukrs[ 1 ]-low OPTIONAL ).\nIF p_land = 'CH'.\n  gv_out = zif_part_determine_2( iv_bukrs = lv_bukrs ).\nELSE.\n  gv_out = zif_part_determine( iv_bukrs = lv_bukrs ).\nENDIF.")).not.toMatch(/neither does nor marks/);
});

test('a selection the source types instead of FOR is a range of the run', () => {
  // The range type, an attribute of it, and the whole range handed over: SIGN, OPTION, LOW and HIGH, not one value.
  expect(logic).toMatch(/^ {4}TYPES s_bukrs TYPE RANGE OF \w+\.$/m);
  expect(logic).toMatch(/^ {4}DATA s_bukrs TYPE RANGE OF \w+\.$/m);
  expect(logic).toContain('s_bukrs = is_selection-s_bukrs.');
});
