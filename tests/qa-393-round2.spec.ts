import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { valueWords } from '../lib/documentation-reading';
import { abapOpenReasons } from '../lib/delivery-package';
import { missingPoints } from '../lib/transformation/fill-coverage';
import type { OriginalPoint } from '../lib/transformation/types';
import { saysDecide, type DecideFacts } from '../lib/decide-view';
import { buildDemoWorkspace } from '../lib/demo-workspace';
import { demoDecideFacts } from '../lib/demo-decide';
import { decideCostLine } from '../lib/decide';
import { initialCostAssumptions } from '../lib/cost-options';
import { proposeEffort, proposeMaintenanceBaseline } from '../lib/cost-assumptions';

/** The rebuilt screens of 3.9.3: what a page says, and which state of its data it says it for. Server-free. */
const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8').replace(/\r\n/g, '\n');
const parameter = (operator: string, values: string[], conditionText?: string) => ({ subject: 'X', operator, values, conditionText }) as never;

test('values whose condition names neither "and" nor "or" stand side by side, without a claim', () => {
  expect(valueWords({ parameters: [parameter('>', ['5'], 'amount > 5'), parameter('=', ['USD'], "waers = 'USD'")] })).toBe('more than 5; USD');
  expect(valueWords({ parameters: [parameter('>', ['5']), parameter('=', ['USD'])] })).toBe('more than 5; USD');
  // Several values of one comparison are alternatives.
  expect(valueWords({ parameters: [parameter('=', ['01', 'Z9'])] })).toBe('01 or Z9');
});

test('a calculation with the same names and another operator does not carry the original one', () => {
  const point = (operators: OriginalPoint['operators']) => [{ line: 7, what: 'gv_amount = lv_qty * lv_rate', kind: 'calculation', target: 'gv_amount', names: ['lv_qty', 'lv_rate'], literals: [], operators }] as unknown as OriginalPoint[];
  expect(missingPoints('gv_amount = lv_qty + lv_rate.', point(['*']))).toHaveLength(1);
  expect(missingPoints('gv_amount = lv_qty / lv_rate.', point(['*']))).toHaveLength(1);
  expect(missingPoints('gv_amount = lv_qty * lv_rate.', point(['*']))).toEqual([]);
  expect(missingPoints('gv_amount = lv_qty.\ngv_amount *= lv_rate.', point(['*']))).toEqual([]);
  expect(missingPoints('gv_amount = lv_qty DIV lv_rate.', point(['/']))).toEqual([]);
  expect(missingPoints('gv_amount = lv_qty + lv_rate.', point(['-']))).toHaveLength(1);
  // A star that selects every column is no multiplication.
  expect(missingPoints('SELECT * FROM i_x INTO TABLE @DATA(lt_x).\ngv_amount = lv_qty + lv_rate.', point(['*']))).toHaveLength(1);
});

test('a call of either of two methods of that name carries the point', () => {
  const point = [{ line: 3, what: 'CALL', kind: 'call', names: [], literals: [], method: 'check', methods: ['check', 'check_2'] }] as unknown as OriginalPoint[];
  expect(missingPoints('check_2( ).', point)).toEqual([]);
  expect(missingPoints('other( ).', point)).toHaveLength(1);
});

test('every unfinished method is named, however many there are', () => {
  const names = Array.from({ length: 75 }, (_, i) => `read_t${i}`);
  const cls = ['CLASS zcl_x IMPLEMENTATION.', ...names.flatMap((n) => [`  METHOD ${n}.`, '    RAISE EXCEPTION NEW zcx_x( ).', '  ENDMETHOD.']), 'ENDCLASS.'].join('\n');
  const reasons = abapOpenReasons('src/zcl_x.clas.abap', cls, null).join(' ');
  for (const n of names) expect(reasons).toMatch(new RegExp(`\\b${n}\\b`));
  expect(reasons).not.toMatch(/and \d+ more/);
});

test('figures of use are not told as something the code says', () => {
  const data = buildDemoWorkspace();
  const { loc, scoreBefore } = data.demo.economics;
  const cost = decideCostLine({ stored: null, seed: initialCostAssumptions(), proposals: { effort: proposeEffort(loc), baseline: proposeMaintenanceBaseline(loc, scoreBefore) } });
  const facts: DecideFacts = { ...demoDecideFacts(data), cost, chosen: null };
  const none = { standard: '?', used: '?', called: '?' } as const;
  expect(saysDecide(facts, none).answersLine).toContain('The code alone points');
  const cards = facts.cards.map((c) => (c.option === 'retire' ? { ...c, provenance: 'imported' as const, signal: 'for' as const, criteria: undefined } : c));
  const said = saysDecide({ ...facts, cards }, none);
  expect(said.answers.used).toBe('n');
  expect(said.answersLine).toContain('The code and the usage figures point');
});

test('the state a page shows belongs to the source and the texts it was read for', () => {
  const business = read('hooks/useBusinessReading.ts');
  expect(business).toContain('read.key === key && read.texts === customerTexts');
  const rules = read('hooks/useRuleQuestions.ts');
  expect(rules).toContain('read !== null && read.key === readKey ? read : null');
  // A part of the page that cannot be loaded, or a request that fails, ends in a state the reader sees.
  expect(rules).toContain('.catch(() => null)');
  expect(rules).toContain(".catch(() => setError(rulesReadRefusal('unreachable')))");
});

test('a route picked to change the record is the route shown, and the one recorded', () => {
  const page = read('components/redesign/RedesignPage.tsx');
  expect(page).toContain('const shownRoute = route ?? recordedRoute ?? engineRoute;');
  expect(page).toContain('codeOfChoice(next, rebuildRoute)');
});

test('the demo says in each of its three views that it is a demo and never signed', () => {
  expect(read('components/demo/DemoAnalyze.tsx').split('stand={<Pill>Demo, never signed</Pill>}')).toHaveLength(4);
});

test('a link that works does not leave the page, and a search keeps its offsets', () => {
  expect(read('components/ui393/Button.tsx')).toContain('href={href} onClick={click}');
  const lower = (text: string) => text.replace(/\u0130/g, 'I').toLowerCase();
  expect(read('components/ui393/Reader.tsx')).toContain("text.replace(/\\u0130/g, 'I').toLowerCase()");
  expect(lower('\u0130stanbul')).toHaveLength(8);
});
