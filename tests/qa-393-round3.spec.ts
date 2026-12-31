import { test, expect } from '@playwright/test';
import { missingPoints } from '../lib/transformation/fill-coverage';
import { prepareEngineLed } from '../lib/transformation/engine-led';
import { readsOnly } from '../lib/analyze-it-view';
import { screenDifferences } from '../lib/transformation-screen';

type OriginalPoint = Parameters<typeof missingPoints>[1][number];
type EvidenceFinding = Parameters<typeof screenDifferences>[0][number];

/** 3.9.3, third round of the review: what a page says is what the program has. Pure, no server. */

const sum: OriginalPoint = { kind: 'calculation', line: 12, code: 'lv_sum = lv_price + lv_qty', target: 'lv_sum', names: ['lv_price', 'lv_qty'], literals: [] } as unknown as OriginalPoint;

test('a calculation is carried when its operands are there, or a calculation with other names is', () => {
  expect(missingPoints('lv_sum = lv_price + lv_qty.', [sum])).toHaveLength(0);
  expect(missingPoints('lv_sum = lv_price + is_item-quantity.', [sum])).toHaveLength(0);
  expect(missingPoints('lv_sum = lv_price.', [sum])).toHaveLength(1);
  expect(missingPoints('lv_sum = lv_price + iv_quantity.', [sum])).toHaveLength(0);
  // Another variable in the place of an operand is another calculation.
  expect(missingPoints('lv_sum = lv_price + lv_tax.', [sum])).toHaveLength(1);
  // One new name for one missing operand, not a further operand beside it.
  expect(missingPoints('lv_sum = lv_price + is_item-quantity + is_item-tax.', [sum])).toHaveLength(1);
  // One operand replaced by a number is another calculation.
  expect(missingPoints('lv_sum = lv_price + 2.', [sum])).toHaveLength(1);
  // A calculation of something else is none of this one.
  expect(missingPoints("lv_sum = lv_price.\nlv_tax = lv_rate * 2.", [sum])).toHaveLength(1);
});

test('a structure filled field by field is written; a static call writes nothing', () => {
  const result = { kind: 'value', line: 20, target: 'rs_result', names: [], literals: ['CREATED'] } as unknown as OriginalPoint;
  expect(missingPoints("rs_result-ok = abap_true.\nrs_result-code = 'CREATED'.", [result])).toHaveLength(0);
  expect(missingPoints("IF rs_result-code = 'CREATED'.\n  RETURN.\nENDIF.", [result])).toHaveLength(1);
  const guard = { kind: 'value', line: 21, target: 'lcl_guard', names: ['lv_ok'], literals: [] } as unknown as OriginalPoint;
  expect(missingPoints('lcl_guard=>require( lv_other ).', [guard])).toHaveLength(1);
});

test('an interface view gives data; a transactional one takes changes', () => {
  expect(readsOnly('I_PURCHASEORDERAPI01')).toBe(true);
  expect(readsOnly('I_SALESORDERTP')).toBe(false);
  expect(readsOnly('I_PURCHASEORDERTP_2')).toBe(false);
  expect(readsOnly('API_PURCHASEORDER_2')).toBe(false);
  expect(readsOnly(null)).toBe(false);
});

test('all places where the old program saves are counted, three of them are named', () => {
  const at = [10, 20, 30, 40].map((lineStart) => ({ kind: 'commit-work', lineStart }) as unknown as EvidenceFinding);
  const [commit] = screenDifferences(at, 'in-app');
  expect(commit.text).toContain('saves in 4 places');
  expect(commit.lines).toHaveLength(3);
});

test('macro lines past what one call carries are named, every one of them', () => {
  const calls = Array.from({ length: 420 }, (_, i) => `  add_row ' ${i}' ${i}.`);
  const source = ['REPORT zmac_shape.', 'DATA: gt_row TYPE STANDARD TABLE OF string, gv_row TYPE string, gv_sum TYPE i.', 'DEFINE add_row.', '  gv_row = &1.', '  APPEND gv_row TO gt_row.', ...Array.from({ length: 4 }, () => '  gv_sum = gv_sum + &2.'), 'END-OF-DEFINITION.', 'START-OF-SELECTION.', '  PERFORM fill.', 'FORM fill.', ...calls, 'ENDFORM.', ''].join('\n');
  const text = JSON.stringify(prepareEngineLed({ source, track: 'rap', program: null, decisions: [], contextText: '' }));
  const notes = [...text.matchAll(/read the macro itself: ([L\d, ]+)/g)].map((m) => m[1].split(', '));
  const cut = notes.flat();
  const said = new Set([...text.matchAll(/\\"   (L\d+) |"\s{3}(L\d+) /g)].map((m) => m[1] ?? m[2]));
  expect(Math.max(0, ...notes.map((n) => n.length))).toBeGreaterThan(200);
  for (let i = 0; i < 420; i++) expect(cut.includes(`L${14 + i}`) || said.has(`L${14 + i}`), `L${14 + i}`).toBe(true);
});
