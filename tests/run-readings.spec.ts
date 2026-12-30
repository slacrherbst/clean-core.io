import { test, expect } from '@playwright/test';
import '../lib/abap/catalog-snapshots';
import { buildAbapEvidence, type EvidenceFinding } from '../lib/abap/evidence-model';
import { KIND_LABEL } from '../lib/findings-view';
import { scoreRuleFor } from '../lib/score-rule';
import {
  RISK_CLASSES,
  RISK_CLASS_OF_KIND,
  coverageNote,
  coverageReading,
  missingParts,
  riskNote,
  riskReading,
  riskUnit,
  statementsRead,
  threeReadingsParagraph,
  unchargedFindings,
} from '../lib/run-readings';

/** Effort, risk and coverage, told apart (3.9.1, `lib/run-readings.ts`): the class table and the counts. */

const f = (over: Partial<EvidenceFinding>): EvidenceFinding =>
  ({ id: 'x', kind: 'runtime-risk', title: 't', severity: 'High', lineStart: 1, snippet: '', ...over }) as EvidenceFinding;

test('every kind of finding has exactly one class, and the three classes are all used', () => {
  expect(Object.keys(RISK_CLASS_OF_KIND).sort()).toEqual(Object.keys(KIND_LABEL).sort());
  expect(new Set(Object.values(RISK_CLASS_OF_KIND))).toEqual(new Set(RISK_CLASSES.map((c) => c.key)));
});

test.describe('risk', () => {
  test('Critical and High in code a run reaches, one per pattern and object; the unreached are named, not counted', () => {
    const r = riskReading(
      [
        f({ kind: 'standard-table-write', severity: 'Critical', objectName: 'LFA1' }),
        // The same object again, and once more in dead code: one finding of the list, and it is reached.
        f({ kind: 'standard-table-write', severity: 'Critical', objectName: 'LFA1', lineStart: 9 }),
        f({ kind: 'standard-table-write', severity: 'Critical', objectName: 'LFA1', lineStart: 30, uncalled: { routine: 'OLD' } }),
        f({ kind: 'standard-table-write', severity: 'Critical', objectName: 'LFB1', lineStart: 31, uncalled: { routine: 'OLD' } }),
        f({ kind: 'rfc-call', severity: 'High', objectName: 'Z_X', lineStart: 40, unreachable: { gateLine: 2, constant: 'C' } }),
        f({ kind: 'security-review' }),
        f({ kind: 'commit-work', severity: 'Medium' }),
        f({ kind: 'authority-check', severity: 'Info' }),
      ],
      'v3.9.1',
    );
    expect(r).toMatchObject({ total: 6, serious: 2, critical: 1, high: 1, unreached: 2, reachRecorded: true });
    expect(r.classes.map((c) => [c.key, c.count])).toEqual([['security', 1], ['consistency', 1]]);
    expect(riskUnit(r)).toBe('1 Critical, 1 High');
    expect(riskNote(r)).toBe('6 findings in all. 2 in code no run reaches are not counted.');
  });

  test('zero says what was checked, never that the program is safe', () => {
    const r = riskReading([f({ severity: 'Low' })], 'v3.9.1');
    expect([r.serious, riskUnit(r), riskNote(r)]).toEqual([0, 'Critical or High', 'None in what the engine checks. 1 finding in all.']);
    expect(riskReading([], 'v3.9.1').classes).toEqual([]);
  });

  test('an engine that did not record the reach says so, and no figure is worked out for it', () => {
    for (const engine of [null, 'v3.0.17']) {
      const r = riskReading([f({})], engine);
      expect(r).toMatchObject({ serious: 1, unreached: 0, reachRecorded: false });
      expect(riskNote(r)).toContain('Which routines a run reaches was not recorded.');
    }
    expect(riskReading([f({})], 'v3.0.18').reachRecorded).toBe(true);
  });
});

test.describe('coverage', () => {
  const SOURCE = [
    'REPORT z.',
    'INCLUDE zb_top.',
    'INCLUDE zb_f01.',
    'DATA: lv TYPE string, lw TYPE string.',
    '* CALL FUNCTION in a comment.',
    'CALL FUNCTION lv.',
    'CALL FUNCTION',
    '  lw.',
  ].join('\n');

  test('places and statements are one unit: a statement not assessed is one place', () => {
    const c = buildAbapEvidence(SOURCE, 'Z', 'private', 'pce-latest', 'v3.9.1').coverage;
    const reading = coverageReading({ gaps: c.gaps, points: 10, statements: statementsRead(SOURCE, 'v3.9.1'), missing: missingParts([{ ref: 'zcl_base' }], c) });
    expect(reading).toEqual({ places: 4, kinds: 2, points: 10, statements: 6, missing: ['ZB_TOP', 'ZB_F01', 'ZCL_BASE'] });
    expect(coverageNote(reading)).toBe('2 kinds, 10 points off the score. Not in the upload: ZB_TOP, ZB_F01 and 1 more.');
  });

  test('nothing open, points unknown, no source', () => {
    const none = coverageReading({ gaps: [], points: 0, statements: 6, missing: [] });
    expect(coverageNote(none)).toBe('Every construct read was within the engine’s checks.');
    // The deductions do not add up to the signed score: the points are not stated.
    expect(coverageNote({ ...none, places: 1, kinds: 1, points: null })).toBe('1 kind. What it takes off the signed score is not known.');
    expect(coverageNote({ ...none, missing: ['ZCL_A'] })).toContain('Not in the upload: ZCL_A.');
    expect(statementsRead('', 'v3.9.1')).toBeNull();
    expect(statementsRead(null, null)).toBeNull();
  });
});

test('the paragraph of the decision record: the findings without points, by severity, and the open places', () => {
  const findings = [
    f({}),
    f({ kind: 'commit-work', severity: 'Medium' }),
    // Charged by the table; free as the program's own table; not reached.
    f({ kind: 'rfc-call', objectName: 'Z_X' }),
    f({ kind: 'custom-table-write', objectName: 'ZLOG' }),
    f({ uncalled: { routine: 'OLD' } }),
  ];
  const uncharged = unchargedFindings(findings, scoreRuleFor('private', 'v3.9.1'));
  expect(uncharged).toEqual({ total: 3, bySeverity: [{ severity: 'High', count: 2 }, { severity: 'Medium', count: 1 }] });
  expect(unchargedFindings(findings, scoreRuleFor('public', 'v3.9.1')).total, 'Public Edition charges the own table').toBe(2);
  const text = threeReadingsParagraph({ uncharged, notAssessed: { places: 6, kinds: 4, points: 20 } });
  expect(text).toBe(
    'The score measures effort: the rework it takes to reach clean core. It is no statement about risk. 3 findings in code a run reaches carry no points and do not show in it: 2 High, 1 Medium. 6 places of 4 kinds could not be assessed; they take 20 points off the score, and what they do is not known.',
  );
  expect(threeReadingsParagraph({ uncharged: { total: 0, bySeverity: [] }, notAssessed: null })).toContain('Every finding in code a run reaches carries points.');
});
