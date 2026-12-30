import { test, expect } from './helpers/test';
import fs from 'node:fs';
import path from 'node:path';
import { buildDemoProject } from '../lib/demo-project';
import { APP_VERSION } from '../lib/version';
import { buildTestingScreen, caseListCsv, casesClosing, casesTitle } from '../lib/testing-screen';
import { connectionsToLink, partOfFile, screenDifferences, screenOpen, screenParts, screenRoutines } from '../lib/transformation-screen';
import { openItems, traceRows } from '../lib/transformation-view';
import { traceOfFiles } from '../lib/transformation/trace-view';
import { checksTable } from '../lib/transformation/checks-table';
import { prepareEngineLed, assembleEngineLed } from '../lib/transformation/engine-led';
import { generationRecordOf, type GenerationRecord } from '../lib/transformation/generation-record';
import type { GenerationRunResult } from '../lib/transformation/orchestrator';

/**
 * 3.9.3 — Transformation and Testing on the screen kit: what the two screens say, held against the reference program.
 * Server-free. Delivery's half is `tests/delivery-screen-393.spec.ts`.
 */
const ROOT = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n?/g, '\n');
const code = (rel: string) => read(rel).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const SOURCE = read('public/starter-examples/Z_MM_PO_APPROVAL.abap');
const demo = buildDemoProject();
const findings = demo.analyze.findings;

function storedPackage(track: 'rap' | 'node', empty = 0) {
  const prep = prepareEngineLed({ source: SOURCE, track, program: 'Z_MM_PO_APPROVAL', decisions: [], contextText: 'PLATFORM KNOWLEDGE (test)' });
  if (!prep.ok) throw new Error(prep.reason);
  const units = prep.fillUnits.map((u, i) => (i < empty ? { unitId: u.unitId, state: 'refused', body: null, filledBy: null, reason: 'refused', failures: [], predicates: {} } : { unitId: u.unitId, state: 'written', body: track === 'rap' ? '    RETURN.' : '  return;', filledBy: 'model', reason: null, failures: [], predicates: {} }));
  const result = { status: 'complete', units, callsUsed: units.length, rounds: 1, stop: 'passed', scaffoldFindings: [], checksNotRun: [], maxInFlightSeen: 4 } as unknown as GenerationRunResult;
  return { units: units.length, pkg: assembleEngineLed(prep, result, { checks: [{ kind: 'guards', total: units.length, failed: 0 }] as never, budget: 48 }) };
}

test.describe('Transformation', () => {
  for (const [track, projectTrack] of [['rap', 'in-app'], ['node', 'side-by-side']] as const) {
    test(`${track}: every routine stands once, in the order of the old program, with its old lines`, () => {
      const { pkg, units } = storedPackage(track);
      const trace = traceOfFiles(pkg.files)!;
      const list = screenRoutines({ files: pkg.files, trace, rows: traceRows(findings, projectTrack, trace), routines: [], totalLines: 0 });
      // A guard written into a file of its own (CAP) belongs to its routine: it is not a second entry.
      expect(list).toHaveLength(units);
      expect(new Set(list.map((r) => r.fn!.unitId)).size).toBe(units);
      expect(list.every((r) => !/\/lib\//.test(r.fn!.file) || track === 'rap')).toBe(true);
      const first = list.map((r) => r.ranges[0]?.lineStart ?? 0);
      expect(first).toEqual([...first].sort((a, b) => a - b));
      const rules = screenParts({ track: projectTrack, files: pkg.files, trace, findings, routines: [] }).find((p) => p.key === 'rules')!;
      expect(rules.sub).toMatch(new RegExp(`of ${units} routines$`));
      const links = connectionsToLink(pkg.files, projectTrack);
      expect(links).toBeGreaterThan(0);
      expect(screenOpen({ files: pkg.files, trace, items: [], track: projectTrack })[0].title).toContain(`${links} connections`);
    });
  }

  test('nothing written: the parts are a plan, the old side is real, nothing claims a draft', () => {
    const parts = screenParts({ track: 'in-app', files: [], trace: null, findings, routines: [{ name: 'CHECK_PRICE', lineStart: 10, lineEnd: 20 }] });
    expect(parts.map((p) => p.key)).toEqual(['page', 'service', 'object', 'rules', 'connector', 'sap', 'tests']);
    expect(parts.every((p) => p.none)).toBe(true);
    const [r] = screenRoutines({ files: [], trace: null, rows: [], routines: [{ name: 'CHECK_PRICE', lineStart: 10, lineEnd: 20 }], totalLines: 20 });
    expect(r).toMatchObject({ title: 'Check price', state: 'none', fn: null });
    // No routine at all: the whole program is the one entry. No source: none.
    expect(screenRoutines({ files: [], trace: null, rows: [], routines: [], totalLines: 30 }).map((x) => x.title)).toEqual(['The whole program']);
    expect(screenRoutines({ files: [], trace: null, rows: [], routines: [], totalLines: 0 })).toEqual([]);
  });

  test('a package without a trace says it does not know, not that nothing was written', () => {
    const { pkg } = storedPackage('rap');
    const [r] = screenRoutines({ files: pkg.files, trace: null, rows: [], routines: [{ name: 'A', lineStart: 1, lineEnd: 2 }], totalLines: 2 });
    expect(r.state).toBe('unknown');
    expect(code('components/transformation/TransformationObjectPage.tsx')).toContain("at.state === 'unknown' ? 'Not recorded' : 'Not written'");
  });

  test('what the new code does differently is said only where the old program does it', () => {
    expect(screenDifferences([], 'in-app')).toEqual([]);
    const list = screenDifferences(findings, 'in-app');
    expect(list.map((d) => d.key)).toEqual(['direct', 'commit', 'screen']);
    for (const d of list) expect(d.lines.length).toBeGreaterThan(0);
  });

  test('open: what keeps it from running first, then the decisions; every one with somebody to settle it', () => {
    const { pkg } = storedPackage('rap');
    const items = openItems(findings, demo.analyze.coverage, 'in-app', null);
    const list = screenOpen({ files: pkg.files, trace: traceOfFiles(pkg.files), items, track: 'in-app' });
    expect(list[0].key).toBe('connections');
    expect(list.filter((o) => o.item).map((o) => o.key)).toEqual(items.map((i) => i.key));
    for (const o of list) {
      expect(o.who.length).toBeGreaterThan(0);
      expect(`${o.title}${o.text}`).not.toMatch(/[—]/);
    }
  });

  test('fewer written routines than there are is never a pass, also when the record does not name them', () => {
    const { pkg } = storedPackage('rap');
    const record = generationRecordOf({ path: 'engine-led', engine: { ...pkg.summary, notWritten: [], empty: [], written: 22, units: 23 }, basis: [] }) as GenerationRecord;
    const row = checksTable({ state: 'stored', abap: true, record, lints: 0, lintLine: 'none', literals: 0, handTotal: 0, handOpen: 0 }).rows.find((r) => r.key === 'written')!;
    expect(row.outcome).toBe('failed');
    expect(row.says).toContain('22 of 23 written');
    expect(row.says).not.toContain('Not written: .');
  });

  test('files are sorted into the parts the screen names', () => {
    expect(partOfFile('src/zbp_x.clas.abap', 'in-app')).toBe('object');
    expect(partOfFile('src/zcl_x_logic.clas.testclasses.abap', 'in-app')).toBe('tests');
    expect(partOfFile('src/zcl_x_access.clas.abap', 'in-app')).toBe('connector');
    expect(partOfFile('srv/access.ts', 'side-by-side')).toBe('connector');
    expect(partOfFile('README.md', 'side-by-side')).toBeNull();
  });

  test('generated code is a draft and a check here is not an activation', () => {
    const page = code('components/transformation/TransformationObjectPage.tsx');
    expect(page).toContain('Draft code. Not activated, not tested, not approved.');
    expect(page).toContain('Never started in SAP');
    expect(page).not.toMatch(/'Activated here'|activated on this site/i);
  });
});

test.describe('Testing', () => {
  const screen = buildTestingScreen(SOURCE, APP_VERSION, demo.analyze.coverage);

  test('every case names what to take, what has to happen and its lines; every rule has a case or stands under "not proven"', () => {
    expect(screen.cases.length).toBeGreaterThan(5);
    for (const c of screen.cases) {
      expect(c.take.length, c.id).toBeGreaterThan(0);
      expect(c.expect.length, c.id).toBeGreaterThan(0);
      expect(c.lines.length, c.id).toBeGreaterThan(0);
      expect(`${c.title} ${c.take} ${c.expect}`, c.id).not.toMatch(/—/);
    }
    expect(new Set(screen.cases.map((c) => c.id)).size).toBe(screen.cases.length);
    const named = new Set([...screen.coverage.map((c) => c.ruleId), ...screen.notProven.filter((g) => g.key !== 'places').flatMap((g) => g.rows.map((r) => r.key))]);
    expect(named.size).toBe(screen.rules);
  });

  test('no source, no rules: honest and empty', () => {
    for (const s of [null, '', '   ']) expect(buildTestingScreen(s).cases).toEqual([]);
    expect(casesTitle(0, 0, 0, false)).toBe('No case could be read from this program.');
    expect(buildTestingScreen('REPORT z.\nWRITE / sy-datum.\n').rulesWithCase).toBe(0);
  });

  test('a mark is what the reader saw, never a result of SAP; the list to take along carries it', () => {
    expect(casesTitle(38, 0, 0, false)).toBe('38 cases to try. No result from SAP yet.');
    expect(casesTitle(38, 38, 0, false)).toContain('as you saw it');
    expect(casesTitle(38, 3, 1, false)).toBe('3 of 38 cases tried. 1 ended differently.');
    expect(casesClosing(38, 2)).toContain('Your marks are not in it');
    const csv = caseListCsv(screen.cases, { [screen.cases[0].id]: { ok: false, at: '2026-12-30 10:00' } }).split('\r\n');
    expect(csv.length).toBeGreaterThan(screen.cases.length);
    expect(csv.join('\n')).toContain('Something else happened');
    // Marks live on the open page only: no storage, no write.
    expect(code('components/testing/TestingView.tsx')).not.toMatch(/localStorage|sessionStorage|setDoc|updateDoc|fetch\(/);
  });
});

test('the views are pure and write no kit class of their own', () => {
  for (const f of ['components/transformation/TransformationObjectPage.tsx', 'components/testing/TestingView.tsx', 'components/delivery/DeliveryView.tsx']) {
    const src = code(f);
    expect(src, f).not.toMatch(/firebase|getAuth|getDb|fetch\(|useUserProfile/);
    expect(src, f).not.toMatch(/className="[^"]*\bu3-/);
    expect(src.match(/<Opening\b/g)?.length, f).toBe(1);
    expect(src.match(/<Closing\b/g)?.length, f).toBe(1);
  }
});
