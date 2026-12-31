import { test, expect } from '@playwright/test';
import { keptRowNumber, withoutOverwritten } from '../lib/transformation/row-index';

/** What the engine puts right in a written ABAP body itself: the row a loop changes, and a value nobody reads. */

const loop = (inside: string) => `LOOP AT gt_items INTO gs_item.\n${inside}\nENDLOOP.`;
const CHANGE = '  IF gs_item-status = \'P\'.\n    DELETE gt_items INDEX sy-tabix.\n    CONTINUE.\n  ENDIF.\n  MODIFY gt_items FROM gs_item INDEX sy-tabix.';

test('behind a call the change uses the row number kept at the start of the loop', () => {
  const out = keptRowNumber(loop(`  gs_item-status = evaluate( gs_item ).\n${CHANGE}`));
  expect(out).toContain('INTO gs_item.\n  DATA(lv_row) = sy-tabix.\n');
  expect(out).toContain('DELETE gt_items INDEX lv_row.');
  expect(out).toContain('MODIFY gt_items FROM gs_item INDEX lv_row.');
});

test('reading a file looks no row up: the kept number is still used', () => {
  const out = keptRowNumber(loop('  move_on( gs_item ).\n  READ DATASET gv_file INTO gv_line.\n  DELETE gt_items INDEX sy-tabix.'));
  expect(out).toContain('DELETE gt_items INDEX lv_row.');
});

test('nothing in between, a row looked up, another table, or the engine’s own condition: the body stays', () => {
  for (const body of [
    loop(CHANGE),
    loop(`  IF when_g0154( ) = abap_false.\n    CONTINUE.\n  ENDIF.\n${CHANGE}`),
    loop('  READ TABLE gt_items INTO gs_other WITH KEY id = gs_item-ref.\n  DELETE gt_items INDEX sy-tabix.'),
    loop('  READ TABLE gt_log INTO gs_log WITH KEY id = gs_item-id.\n  DELETE gt_log INDEX sy-tabix.'),
    'READ TABLE gt_items INTO gs_item INDEX 1.\nDELETE gt_items INDEX sy-tabix.',
  ]) expect(keptRowNumber(body)).toBe(body);
});

test('two loops get two names, and a name the body has is not taken', () => {
  const one = loop('  add_log( gs_item ).\n  DELETE gt_items INDEX sy-tabix.');
  const out = keptRowNumber(`DATA lv_row TYPE i.\n${one}\n${one}`);
  const names = [...out.matchAll(/DATA\((\w+)\)/g)].map((m) => m[1]);
  expect(new Set(names).size).toBe(2);
  expect(names).not.toContain('lv_row');
});

test('an assignment the next line overwrites is dropped', () => {
  const second = "gv_where = |mandt = '{ sy-mandt }' AND belnr = '{ p_belnr }'|.";
  expect(withoutOverwritten(`gv_where = |mandt = '{ cl_abap_context_info=>get_system_date( ) }'|.\n${second}`)).toBe(second);
});

test('an assignment that is read, or whose right side may do more, stays', () => {
  for (const body of [
    "gv_a = 'x'.\ngv_a = |{ gv_a }y|.",
    "gv_a = 'x'.\ngv_a = gv_a && 'y'.",
    "gv_a = mo_access->next_number( ).\ngv_a = 'y'.",
    "gv_a = |'{ next_number( ) }'|.\ngv_a = 'y'.",
    "gv_a = next_number( ).\ngv_a = 'y'.",
    "gv_n = 'abc'.\ngv_n = 5.",
    "gv_n = 'abc'.\ngv_n = '5'.",
    "gv_n = 'abc'.\ngv_n = |{ gv_total }|.",
    "gv_a = 'x'.\nwrite_log( gv_a ).\ngv_a = 'y'.",
    "gs_a-b = 'x'.\ngs_a-c = 'y'.",
  ]) expect(withoutOverwritten(body)).toBe(body);
});
