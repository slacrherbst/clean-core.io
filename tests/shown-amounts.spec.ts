import { test, expect } from '@playwright/test';
import { showAmounts, showAmountsIn } from '../lib/format';
import { routineNamer } from '../lib/routine-names';
import { findingsAtPlaces, severitySplit } from '../lib/findings-view';

/** Amounts, findings and routine names are said the same on every page (3.9.3). */
test('an amount reads the same everywhere; the code quote, codes and releases stay', () => {
  expect(showAmounts('Emergency set and amount at most 50000.00')).toBe('Emergency set and amount at most 50,000');
  expect(showAmounts('more than 50,000.00, or 1234567.50.')).toBe('more than 50,000, or 1,234,567.5.');
  expect(showAmounts('one cent more: 50000.01')).toBe('one cent more: 50,000.01');
  expect(showAmounts('at most 100.00')).toBe('at most 100');
  for (const stays of ["gv_amount <= '50000.00'", 'plant 1000', 'ABAP 7.50', 'release 7.00', 'engine 3.9.3', '2026.12.30', 'lines 1200.', '0.25', 'v1000.00.1']) expect(showAmounts(stays)).toBe(stays);
  const given = { id: 'a', n: 3, list: [{ text: '50000.00' }], map: new Map([['k', '50000.00']]) };
  const shown = showAmountsIn(given);
  expect(shown.list[0].text).toBe('50,000');
  expect(shown.n).toBe(3);
  expect(shown.map).toBe(given.map);
});

test('the findings are one figure, with the places behind it and the split by severity', () => {
  expect(findingsAtPlaces({ findings: 31, places: 39 })).toBe('31 findings at 39 places');
  expect(findingsAtPlaces({ findings: 31, places: 39 }, false)).toBe('31 at 39 places');
  expect(findingsAtPlaces({ findings: 1, places: 1 })).toBe('1 finding');
  expect(severitySplit({ bySeverity: { Low: 12, Critical: 1, High: 6 } })).toBe('1 critical, 6 high, 12 low');
});

test('a routine has the plain name of the map from the engine that reads the library on, its own words before', () => {
  const source = 'REPORT z.\nPERFORM read_vendor.\nFORM read_vendor.\nENDFORM.';
  expect(routineNamer(source, '3.9.3')('READ_VENDOR')).toBe('Read supplier');
  expect(routineNamer(source, '3.8.0')('READ_VENDOR')).toBe('Read vendor');
  expect(routineNamer('', null)('CONVERT_TO_EUR')).toBe('Convert to EUR');
  // A name nobody can read keeps its own words, not the map's sentence about a step.
  expect(routineNamer(source, '3.9.3')('XQZT')).not.toMatch(/does not describe/);
});
