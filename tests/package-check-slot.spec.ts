import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { inCheckSlot, PACKAGE_CHECK_MAX_BYTES, PACKAGE_CHECK_MAX_FILES, PACKAGE_CHECKS_PER_HOUR, WAITING_MAX } from '../lib/package-check-slot';
import { TYPE_CHECK_MAX_BYTES, TYPE_CHECK_MAX_FILES } from '../lib/test-sandbox/type-check';
import { abapCheck } from '../lib/transformation/abap-check';

/** Release 3.9.0: the package checks of an account run one after the other (`lib/package-check-slot.ts`). Server-free. */
const gate = () => {
  let open: () => void = () => {};
  const until = new Promise<void>((r) => { open = r; });
  return { until, open };
};

test('the checks of one account run one after the other, in the order asked', async () => {
  const log: string[] = [];
  const first = gate();
  const a = inCheckSlot('u1', async () => { log.push('a'); await first.until; log.push('a done'); return 1; });
  const b = inCheckSlot('u1', () => { log.push('b'); return 2; });
  const other = await inCheckSlot('u2', () => { log.push('other'); return 3; });
  expect(other).toEqual({ ok: true, value: 3 });
  expect(log).toEqual(['a', 'other']);
  first.open();
  expect(await Promise.all([a, b])).toEqual([{ ok: true, value: 1 }, { ok: true, value: 2 }]);
  expect(log).toEqual(['a', 'other', 'a done', 'b']);
});

test('more than the waiting ones are refused, and the account is free again afterwards', async () => {
  const hold = gate();
  const running = Array.from({ length: WAITING_MAX + 1 }, () => inCheckSlot('u3', () => hold.until));
  expect(await inCheckSlot('u3', () => 1)).toEqual({ ok: false });
  hold.open();
  await Promise.all(running);
  expect(await inCheckSlot('u3', () => 1)).toEqual({ ok: true, value: 1 });
});

test('a check that throws gives its place back', async () => {
  await expect(inCheckSlot('u4', () => { throw new Error('stopped'); })).rejects.toThrow('stopped');
  expect(await inCheckSlot('u4', () => 1)).toEqual({ ok: true, value: 1 });
});

test('abaplint takes the same size as the type check, and says when a package is larger', () => {
  expect([PACKAGE_CHECK_MAX_FILES, PACKAGE_CHECK_MAX_BYTES]).toEqual([TYPE_CHECK_MAX_FILES, TYPE_CHECK_MAX_BYTES]);
  const files = Array.from({ length: PACKAGE_CHECK_MAX_FILES + 1 }, (_, i) => ({ path: `src/zif_${i}.intf.abap`, content: `INTERFACE zif_${i} PUBLIC.\nENDINTERFACE.\n` }));
  const r = abapCheck(files);
  expect(r).toMatchObject({ ran: false });
  expect(r.ran ? '' : r.reason).toContain('larger than the check takes');
});

test('the store route checks inside the slot, on a budget of its own', () => {
  const src = fs.readFileSync('app/api/projects/[projectId]/contract/route.ts', 'utf8');
  expect(PACKAGE_CHECKS_PER_HOUR).toBeLessThanOrEqual(60);
  const slot = src.indexOf('await inCheckSlot(auth.uid');
  expect(slot).toBeGreaterThan(src.indexOf('`package-check:${auth.uid}`, PACKAGE_CHECKS_PER_HOUR'));
  for (const call of ['abaplintPackageCheck(', 'typeCheckCandidate(']) {
    expect(src.split(call)).toHaveLength(2);
    expect(src.indexOf(call)).toBeGreaterThan(slot);
  }
});
