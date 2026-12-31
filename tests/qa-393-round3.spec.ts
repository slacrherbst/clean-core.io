import { test, expect } from '@playwright/test';
import { missingPoints } from '../lib/transformation/fill-coverage';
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
  // One operand replaced by a number is another calculation.
  expect(missingPoints('lv_sum = lv_price + 2.', [sum])).toHaveLength(1);
  // A calculation of something else is none of this one.
  expect(missingPoints("lv_sum = lv_price.\nlv_tax = lv_rate * 2.", [sum])).toHaveLength(1);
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
