import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { valueWords } from '../lib/documentation-reading';
import { readDesign } from '../lib/design-reading';
import { readBusinessView, numberHolds } from '../lib/analyze-business-view';
import { phaseHeadline } from '../lib/analyze-opening';
import { firstFacts } from '../lib/analyze-opening-facts';
import { screenRoutines } from '../lib/transformation-screen';
import { APP_VERSION } from '../lib/version';

/** What the review of the 3.9.3 screens found: a page never says more than was read. */

const parameter = (operator: string, values: string[], conditionText: string) => ({ subject: 'X', operator, values, conditionText }) as never;

test('two values a rule needs together are not told as alternatives', () => {
  const both = 'amount > 5 AND waers = \'USD\'';
  expect(valueWords({ parameters: [parameter('>', ['5'], both), parameter('=', ['USD'], both)] })).toBe('more than 5 and USD');
  const either = "auart = '01' OR auart = 'Z9'";
  expect(valueWords({ parameters: [parameter('=', ['01'], either), parameter('=', ['Z9'], either)] })).toBe('01 or Z9');
  expect(valueWords({ parameters: [parameter('BETWEEN', ['1', '9'], 'a BETWEEN 1 AND 9')] })).toBe('1 to 9');
  const mixed = "( a > 5 AND b = 'X' ) OR c = 'Y'";
  expect(valueWords({ parameters: [parameter('>', ['5'], mixed), parameter('=', ['X'], mixed), parameter('=', ['Y'], mixed)] })).toBe('more than 5; X; Y');
});

test('inputs far apart in the source all keep their line', () => {
  const filler = Array.from({ length: 40 }, (_, i) => `* note ${i}`).join('\n');
  const source = `REPORT zfar.\nPARAMETERS p_a TYPE bukrs.\n${filler}\nPARAMETERS p_b TYPE werks_d.\nSTART-OF-SELECTION.\n  WRITE p_a.\n`;
  const { inputs } = readDesign({ source, engineVersion: APP_VERSION, findings: [], contract: null });
  expect(inputs.map((l) => l.lineStart)).toEqual([2, 43]);
});

test('a control starts inside its own range, at a value that fits the rule', () => {
  const source = "REPORT zneg.\nDATA lv_amount TYPE dmbtr.\nSTART-OF-SELECTION.\n  IF lv_amount < 100.\n    MESSAGE 'Negative amount' TYPE 'E'.\n  ENDIF.\n  WRITE lv_amount.\n";
  const controls = readBusinessView({ source, engineVersion: APP_VERSION }).follow.map((f) => f.control);
  const numbers = controls.flatMap((c) => (c.kind === 'number' ? [c] : []));
  expect(numbers.length).toBeGreaterThan(0);
  for (const c of numbers) {
    expect(c.start).toBeGreaterThanOrEqual(c.min);
    expect(c.start).toBeLessThanOrEqual(c.max);
    expect(numberHolds(c, c.start)).toBe(true);
  }
});

test('the opening names a fingerprint only where the run carries one', () => {
  const facts = firstFacts('REPORT z.\nWRITE 1.', 'z.abap', null);
  expect(phaseHeadline(facts, 'sign', true).sub).not.toContain('fingerprint');
  expect(phaseHeadline({ ...facts, fingerprint: 'a'.repeat(64) }, 'sign', true).sub).toContain('fingerprint');
});

test('a draft without a record of its old lines is not told as "nothing had to change"', () => {
  const [row] = screenRoutines({ files: [{ path: 'src/a.ts', content: 'x' }] as never, trace: null, rows: [], routines: [{ name: 'MAIN', lineStart: 1, lineEnd: 9 }], totalLines: 9 });
  expect(row.state).toBe('unknown');
  expect(row.different).toContain('cannot be compared');
});

test('a result is handed out only for the input it was read from', () => {
  for (const f of ['hooks/useDesignReading.ts', 'hooks/useDocumentationReading.ts']) expect(fs.readFileSync(f, 'utf8'), f).toContain('.every((v, i) => v === read.from[i])');
});
