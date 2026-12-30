import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { buildDecisionRecord, type DeliveryFacts } from '../lib/delivery-package';

/** v3.9.4: the scheduled items of the audits of v3.9.1 and v3.9.2 (IDs in docs/ROADMAP.md §12). Server-free. */
const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8').replace(/\r\n/g, '\n');

test('model text in the decision record is shown as text, never as a link or markup', () => {
  const proposal = 'Take [our tool](https://example.invalid/x) or ![p](http://example.invalid/p.png) <b>now</b> | see www.example.invalid';
  const md = buildDecisionRecord({
    projectId: 'p1', projectName: 'Z_TEST', route: 'abap-cloud', appVersion: 'v3.9.4', generatedAt: '2026-12-30T10:00:00.000Z',
    source: { fileName: 'z.abap', sha256: 'a'.repeat(64), lines: 10, matchesSignedRun: true },
    run: { id: 'run-1', engineVersion: 'v3.9.4', auditPackExportedAt: null },
    decision: { state: 'draft', reasons: [], bindings: [], conditions: [], cost: 'Not recorded.', weighing: { rows: [{ key: 'effort', label: 'Effort', reading: 'low', why: 'few lines', proposal }] } },
    rules: { state: 'not-detected', reason: 'no rules' },
    tests: { status: 'not-run', scenarios: 0, sentence: 'No test run is on record.', detail: [] },
    score: { signed: null },
  } as unknown as DeliveryFacts);
  const row = md.split('\n').find((l) => l.startsWith('| Effort |'))!;
  expect(row).toBeTruthy();
  expect(row).toContain('our tool');
  // No unescaped bracket, no address a reader's tool turns into a link, no tag of the model's.
  expect(row).not.toMatch(/(?<!\\)\]\s*\(/);
  expect(row).not.toMatch(/https?:\/\//);
  expect(row).not.toContain('<b>');
  expect(row).not.toMatch(/(?<!\\)www\./);
});

test('a waiting account is activated only with the current terms accepted', () => {
  const src = read('app/api/account/register/route.ts');
  const gate = src.indexOf("termsVersion !== TERMS_VERSION && (profile.status || 'pending') === 'pending'");
  expect(gate).toBeGreaterThan(0);
  expect(gate).toBeLessThan(src.indexOf('await activateAccount(uid)'));
});

test('the verifier measures the package again after reading it', () => {
  const src = read('scripts/verify-pack.mjs');
  const body = src.slice(src.indexOf('async function checkDelivery('));
  expect(body.indexOf('bytes.length > PACK_LIMITS.archiveBytes')).toBeGreaterThan(body.indexOf('await readFile(path)'));
  expect(body.indexOf('bytes.length > PACK_LIMITS.archiveBytes')).toBeLessThan(body.indexOf('JSZip.loadAsync(bytes)'));
});
