import { test, expect } from './helpers/test';
import { AUDIT_PACK_FILES } from '../lib/handover';
import { SIGNED_FILES, deliveryFolders, deliveryOpening, firstPage, firstPageLine, type DeliveryStep, type FolderFacts } from '../lib/delivery-screen';

/** 3.9.3 — Delivery on the screen kit: the first page and the folders name only what is there. Server-free. */
const NOTHING: FolderFacts = { zip: false, code: null, codeStale: false, documentation: false, businessDocumentation: false, documentationStale: false, bpmn: false, spec: false, analysis: false, design: false, rules: null, costs: false, decided: false, tests: false, engineCases: false, testsWord: 'Not yet', slides: false, packWord: 'Not available', signed: false };
const steps = (done: readonly string[]): DeliveryStep[] => (['analyze', 'tco', 'design', 'transformation', 'documentation', 'testing', 'decision', 'audit-pack'] as const).map((key) => ({ key, done: done.includes(key), detail: `state of ${key}` }));
const place = () => ({ label: 'Open', href: '/x' });

test('the signed folder names exactly the files the server signs', () => {
  const named = SIGNED_FILES.flatMap((f) => (f.path ?? '').split(', '));
  expect([...named].sort()).toEqual(AUDIT_PACK_FILES.map((f) => f.path).sort());
});

test('one row per step, in one of three groups, nothing twice', () => {
  const page = firstPage({ steps: steps(['analyze', 'transformation']), needed: [{ key: 'tests', text: 'an executed test suite', step: 'testing' }], travels: [{ key: 'code-draft', title: 'The code is a draft — not activated', detail: 'STATUS.md says so.' }], cases: 38, unread: [363, 386], place });
  const all = [...page.done, ...page.open, ...page.ask];
  for (const s of steps([])) expect(all.filter((r) => r.step === s.key), s.key).toHaveLength(1);
  expect(new Set(all.map((r) => r.key)).size).toBe(all.length);
  // The draft is said once, as what is open: never also as done.
  expect(page.done.map((r) => r.step)).not.toContain('transformation');
  expect(page.open.find((r) => r.travels === 'code-draft')!.title).toBe('The code is a draft: not activated');
  expect(page.open[0]).toMatchObject({ key: 'unread', title: '2 places could not be read' });
  expect(page.ask.find((r) => r.needed === 'tests')!.title).toBe('Does the new version work in SAP?');
  expect(firstPageLine(page, null)).toBe(`${page.done.length} things done, ${page.open.length} open, ${page.ask.length} to decide or to test.`);
});

test('a step the handover still waits for is never "done"', () => {
  const page = firstPage({ steps: steps(['design']), needed: [{ key: 'design', text: 'a confirmed target', step: 'design' }], travels: [], cases: 0, unread: [], place });
  expect(page.done.map((r) => r.key)).not.toContain('design');
});

test('nothing made: eight folders, no invented file', () => {
  const folders = deliveryFolders(NOTHING);
  expect(folders.map((f) => f.key)).toEqual(['start', 'description', 'rules', 'code', 'tests', 'checks', 'slides', 'signed']);
  for (const key of ['start', 'rules', 'checks', 'signed']) {
    const f = folders.find((x) => x.key === key)!;
    expect(f.files, key).toEqual([]);
    expect(f.empty.length, key).toBeGreaterThan(0);
  }
  expect(folders.filter((f) => f.pill.text === 'Done')).toEqual([]);
});

test('code is a draft, a check here is not SAP, and only a sealed pack is proven', () => {
  const folders = deliveryFolders({ ...NOTHING, zip: true, code: 'abap', signed: true, packWord: 'Not sealed' });
  const by = Object.fromEntries(folders.map((f) => [f.key, f]));
  expect(by.code.pill.text).toBe('Draft');
  expect(by.checks.pill.text).toBe('Not in SAP');
  expect(by.signed.pill.tone).toBe('warning');
  expect(folders.filter((f) => f.pill.tone === 'proven')).toEqual([]);
  expect(deliveryFolders({ ...NOTHING, signed: true, packWord: 'Sealed' }).at(-1)!.pill.tone).toBe('proven');
});

test('the title never says ready while something blocks', () => {
  const answer = (verdict: 'yes' | 'not-yet' | 'stop') => ({ verdict, answer: 'Not yet. x', condition: '' });
  expect(deliveryOpening(answer('stop'), { any: true, code: true }).title).toMatch(/^Stop/);
  expect(deliveryOpening(answer('not-yet'), { any: true, code: true }).title).toBe('The package is ready. The new version is not.');
  expect(deliveryOpening(answer('not-yet'), { any: false, code: false }).title).toBe('There is nothing to hand over yet.');
});
