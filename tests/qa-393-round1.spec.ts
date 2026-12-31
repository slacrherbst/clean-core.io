import { test, expect } from '@playwright/test';
import path from 'node:path';
import { build } from 'esbuild';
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

/** The hook in a page, over an engine whose reads the test answers one by one: `__READS__[source](result)`. */
async function hookPage(hook: 'design' | 'documentation'): Promise<string> {
  const [file, engine, call] = hook === 'design' ? ['useDesignReading', 'design-reading', 'findings: same, contract: null'] : ['useDocumentationReading', 'documentation-reading', 'document: same, customerTexts: null'];
  const out = await build({
    stdin: {
      resolveDir: path.resolve(__dirname, '..'),
      loader: 'tsx',
      contents: `import React from 'react';
import { createRoot } from 'react-dom/client';
import { ${file} as useReading } from './hooks/${file}';
const same = [] as any;
const w = window as any;
w.__SHOWN__ = [];
function App() {
  const [source, setSource] = React.useState('A');
  w.__SOURCE__ = setSource;
  const got = useReading({ source, engineVersion: null, ${call} } as any) as any;
  const reading = got && typeof got === 'object' && 'state' in got ? got.reading : got;
  w.__SHOWN__.push(source + ':' + (reading ?? 'none'));
  return <p id="shown">{source + ':' + (reading ?? 'none')}</p>;
}
createRoot(document.getElementById('page')!).render(<App />);`,
    },
    bundle: true,
    write: false,
    format: 'iife',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'silent',
    plugins: [
      {
        name: 'engine',
        setup(b) {
          b.onResolve({ filter: new RegExp(`^@/lib/${engine}$`) }, () => ({ path: engine, namespace: 'engine' }));
          b.onLoad({ filter: /.*/, namespace: 'engine' }, () => ({
            contents: "const read = ({ source }) => new Promise((done) => { (window.__READS__ ??= {})[source] = done; }); export { read as readDesign, read as readDocumentation };",
          }));
        },
      },
    ],
  });
  return `<!doctype html><div id="page"></div><script>${out.outputFiles[0].text.replace(/<\/script/g, '<\\/script')}</script>`;
}

for (const hook of ['design', 'documentation'] as const)
  test(`a result is handed out only for the input it was read from: ${hook}`, async ({ page }) => {
    type Held = { __READS__: Record<string, (r: string) => void>; __SOURCE__: (s: string) => void; __SHOWN__: string[] };
    const asked = (source: string) => page.waitForFunction((s) => Boolean((window as unknown as Held).__READS__?.[s]), source);
    const answer = (source: string) => page.evaluate((s) => (window as unknown as Held).__READS__[s](`read of ${s}`), source);
    const turnTo = (source: string) => page.evaluate((s) => (window as unknown as Held).__SOURCE__(s), source);
    const shown = page.locator('#shown');
    await page.setContent(await hookPage(hook));
    await asked('A');
    await answer('A');
    await expect(shown).toHaveText('A:read of A');
    // Another source: nothing of the first one, from the first draw on.
    await turnTo('B');
    await asked('B');
    await expect(shown).toHaveText('B:none');
    // Its read is overtaken: the next source answers first, the late one changes nothing.
    await turnTo('C');
    await asked('C');
    await answer('C');
    await expect(shown).toHaveText('C:read of C');
    await answer('B');
    await page.waitForTimeout(100);
    await expect(shown).toHaveText('C:read of C');
    const pairs = await page.evaluate(() => (window as unknown as Held).__SHOWN__);
    expect(pairs.filter((p) => !/^(\w):(none|read of \1)$/.test(p))).toEqual([]);
  });
