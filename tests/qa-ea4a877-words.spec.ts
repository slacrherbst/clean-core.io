import fs from 'fs';
import path from 'path';
import { build } from 'esbuild';
import { test, expect } from './helpers/test';
import { buildBusinessStatements } from '@/lib/abap/business-statement';
import { buildRequirementSet } from '@/lib/functional-requirements';
import { conditionToQuestion, plainContext, plainLabels } from '@/lib/abap/plain-language';
import { buildProcessFactsFor } from '@/lib/abap/process-facts';
import { buildProcessSkeletonFrom } from '@/lib/abap/process-skeleton';
import { dateValuesOf, withDatesInWords } from '@/lib/abap/date-values';
import { joinUsageWithEvidence } from '@/lib/abap/usage-join';
import { parseUsage } from '@/lib/abap/usage-parser';
import { buildNfrSet } from '@/lib/non-functional-requirements';
import { readableDate } from '@/lib/business-language/context-words';
import { BUSINESS_FIELDS, businessFieldOf, businessValueOf, DUPLICATE_FIELD_ROWS } from '@/lib/business-language/fields';
import planes from '@/lib/demo-showcase-planes.json';

/** Words and requirements of engine 3.9.0 that said more than the code shows. */
const OLD = '3.8.0';
const NEW = '3.9.0';

test.describe('a requirement says only what surely runs in its arm', () => {
  const BLOCK = "UPDATE vbak SET lifsk = 'X' WHERE vkorg = p_vkorg.\n";
  const LOG = 'DELETE FROM zlog WHERE vkorg = p_vkorg.\n';
  const statements = (body: string, engineVersion = NEW) => buildRequirementSet({
    source: `REPORT z.\nPARAMETERS: p_vkorg TYPE vkorg, p_werks TYPE werks_d.\nSTART-OF-SELECTION.\nIF p_vkorg = '1000'.\n${body}ENDIF.\n`, engineVersion,
  }).requirements.filter((r) => r.basis.kind !== 'inputs').map((r) => r.statement);
  const INNER = `IF p_werks = '3000'.\n${BLOCK}ENDIF.\n`;

  test('a change behind a further condition belongs to that condition, a step behind both to the outer one', () => {
    const [outer, inner, ...rest] = statements(INNER + LOG);
    expect(outer).toBe('The system shall run “Delete log” when sales organization 1000.');
    expect(inner).toMatch(/run “Block the sales order for delivery” when plant 3000 \(only inside the branch where sales organization 1000/);
    expect(rest).toEqual([]);
    expect(statements(INNER)[0]).not.toContain('Block the sales order');
  });
  test('a step behind the check of the change before it runs only if that succeeds', () => {
    expect(statements(`${BLOCK}IF sy-subrc = 0.\n${LOG}ENDIF.\n`)[0])
      .toBe('The system shall run “Block the sales order for delivery” and, if that succeeds, “Delete log” when sales organization 1000.');
  });
  test('a stop before a step is said by itself, and never as the outer condition\'s', () => {
    const said = statements(`IF p_werks = '3000'.\nMESSAGE e001(zz).\nENDIF.\n${LOG}`);
    expect(said[0]).toBe('The system shall run “Delete log” when sales organization 1000.');
    expect(said[1]).toMatch(/^The system shall stop with message E001 when plant 3000 /);
    expect(statements(`IF p_werks = '3000'.\nMESSAGE e001(zz).\nELSE.\nMESSAGE e002(zz).\nENDIF.\n`)[0]).not.toContain('E00');
  });
  test('what a loop does in every pass is said as done in a loop', () => {
    expect(statements(`DO 3 TIMES.\n${BLOCK}ENDDO.\n${LOG}`))
      .toEqual(['The system shall run “Delete log” and, in a loop, “Block the sales order for delivery” when sales organization 1000.']);
    expect(statements(`DO 3 TIMES.\nIF p_werks = '1'.\nEXIT.\nENDIF.\n${BLOCK}ENDDO.\n${LOG}`)[0]).not.toContain('Block');
    // Said under the condition inside the loop, and not once more without it.
    expect(statements(`DO 3 TIMES.\n${INNER}ENDDO.\n`).filter((s) => /block the sales order/i.test(s))).toHaveLength(1);
  });
  test('a side that is all that is certain is said with "unless"', () => {
    expect(statements(`${INNER}ELSE.\n${LOG}`)[0]).toBe('The system shall run “Delete log” unless sales organization 1000.');
  });
  test('an older run keeps its statement', () => {
    expect(statements(INNER, OLD)[0]).toBe('The system shall run “Update sales order” when sales organization 1000.');
  });
});

test.describe('the business statements', () => {
  const said = (body: string) => buildBusinessStatements(`REPORT z.\nPARAMETERS: p_vkorg TYPE vkorg.\nDATA lv_text TYPE string.\nSTART-OF-SELECTION.\n${body}`, { engineVersion: NEW }).map((s) => s.text);
  test('a text the program writes whole gets no ellipsis; one that goes on keeps it', () => {
    expect(said("MESSAGE 'Approved for' TYPE 'S'.").join(' ')).toContain('"Approved for"');
    expect(said("MESSAGE `Approved for` TYPE 'S'.").join(' ')).not.toContain('…');
    expect(said("MESSAGE w004(zz) WITH 'Approved for' p_vkorg.").join(' '), 'a value follows it').toContain('"Approved for …"');
    expect(said("MESSAGE w004(zz) WITH 'Approved for' p_vkorg.\nMESSAGE 'Approved for' TYPE 'S'.").join(' '), 'also written whole').not.toContain('"Approved for …"');
    expect(said("MESSAGE 'Approved for ' && lv_text TYPE 'S'.").join(' ')).not.toContain('"Approved for"');
  });
  test('the ELSE of a chain names every condition above it', () => {
    const all = said("IF p_vkorg = '1000'.\nlv_text = 'one'.\nELSEIF p_vkorg = '2000'.\nlv_text = 'two'.\nELSE.\nlv_text = 'other'.\nENDIF.");
    expect(all).toContain('If the sales organization is not 1000 and the sales organization is not 2000, the text is set to "other".');
    expect(all.filter((s) => /^Otherwise\b/.test(s))).toEqual([]);
  });
});

test.describe('the wording of the map', () => {
  const ask = (code: string, condition: string, line?: number, engineVersion = NEW) => conditionToQuestion(condition, plainContext(`REPORT z.\n${code}`, { engineVersion }), line).question;
  test('a table of the program\'s own rows named "ret" holds no messages from SAP', () => {
    for (const type of ['TABLE OF gty_return', 'STANDARD TABLE OF gty_ret', 'SORTED TABLE OF ty_ret WITH UNIQUE KEY vbeln']) {
      expect(ask(`DATA gt_ret TYPE ${type}.`, 'gt_ret IS INITIAL'), type).toBe('Any entries?');
    }
    expect(ask('DATA gt_ret TYPE TABLE OF gty_ret.\nSELECT * FROM likp INTO TABLE gt_ret.', 'gt_ret IS INITIAL')).toBe('Any deliveries?');
    expect(ask('DATA gt_ret TYPE TABLE OF bapiret2.', 'gt_ret IS INITIAL')).toBe('Any messages from SAP?');
    expect(ask('DATA gt_ret TYPE TABLE OF gty_return.', 'gt_ret IS INITIAL', undefined, OLD)).toBe('Any messages from SAP?');
  });
  test('a method called in an assignment ends the search for what set the return code', () => {
    const after = (statement: string, engineVersion = NEW) => ask(`SELECT SINGLE * FROM vbak INTO ls WHERE vbeln = '1'.\n${statement}\nIF sy-subrc = 0.\nENDIF.`, 'sy-subrc = 0', 4, engineVersion);
    for (const call of ['lv_r = lo_reader->read( ).', 'lv_r = zcl_r=>read( iv = 1 ) + 1.', 'lv_t = |{ lo_r->text( ) }|.']) expect(after(call), call).not.toContain('Sales order');
    for (const none of ["lv_r = 'lo->read( )'.", 'lv_t = |lo->read( )|.', 'lv_r = lo_reader->mv_count.', 'lv_r = lines( lt ).']) expect(after(none), none).toBe('Sales order found?');
    expect(after('lv_r = lo_reader->read( ).', OLD)).toBe('Sales order found?');
  });
  test('a table in a registered namespace is not called the company\'s own', () => {
    const labels = (table: string) => {
      const source = `REPORT z.\nSTART-OF-SELECTION.\nSELECT * FROM ${table} INTO TABLE lt.\nUPDATE ${table} SET a = 1 WHERE b = 2.\n`;
      return [...plainLabels(buildProcessSkeletonFrom(buildProcessFactsFor(source, NEW), { engineVersion: NEW }), source, { engineVersion: NEW }).nodes.values()].join('; ');
    };
    expect(labels('/abc/xqkw')).toMatch(/Read further data; Update further data/);
    expect(labels('/abc/xqkw')).not.toMatch(/company|SAP/);
    expect(labels('zqkwx')).toContain('company-specific data');
  });
});

test('a date is said as a date over the whole calendar, and never as another day', () => {
  const rule = (subject: string, value: string) => ({ parameters: [{ subject, literal: `'${value}'`, values: [value] }] }) as never;
  const types = new Map([['lv_start', 'dats']]);
  for (const [value, words] of [['18991231', '31 Dec 1899'], ['21010101', '1 Jan 2101'], ['99991231', '31 Dec 9999']]) {
    expect(dateValuesOf(rule('lv_start', value), types)).toEqual([value]);
    expect(withDatesInWords(`Start above ${value}`, [value])).toBe(`Start above ${words}`);
  }
  expect(dateValuesOf(rule('lv_start', '20260231'), types)).toEqual([]);
  expect(dateValuesOf(rule('lv_amount', '18991231'), types), 'an amount stays one').toEqual([]);
  expect(readableDate('20260231')).toBe('20260231');
  expect(readableDate('20260228')).toBe('28 Feb 2026');
});

test('the field library: one row per field, no invented meaning, readable plurals', () => {
  expect(DUPLICATE_FIELD_ROWS).toEqual([]);
  expect(businessFieldOf('rfbsk')?.singular).toBe('status of transfer to accounting');
  expect(businessFieldOf('telf2')?.singular).toBe('second telephone number');
  expect(businessValueOf('stlal', '01')).toBeUndefined();
  const plural = Object.fromEntries(['stabr', 'lland', 'chargen', 'addrnumber', 'meinh', 'catshours'].map((f) => [f, businessFieldOf(f)?.plural]));
  expect(plural).toEqual({ stabr: 'billing statuses', lland: 'destination countries', chargen: 'batches', addrnumber: 'addresses', meinh: 'units of measure', catshours: 'hours' });
  expect(Object.values(BUSINESS_FIELDS).map((t) => t.plural).filter((p) => /(?:ss|xs|chs|shs|[^aeiou]ys)$/.test(p))).toEqual([]);
});

test.describe('calls counted for only some rows of an object', () => {
  const join = (counts: Record<string, Array<number | null>>) => joinUsageWithEvidence({
    source: 'scmon', window: { from: '2024-01-01', to: '2025-12-31', days: 730 },
    records: Object.entries(counts).flatMap(([objectName, list]) => list.map((callCount) => ({ objectName, callCount, source: 'scmon', lastUsed: '2024-01-02' }))),
  } as never, { findings: [] } as never, {} as never, () => false);
  test('the join says them as a minimum and builds no low or dormant usage on it', () => {
    const rows = join({ ZPART: [12, null], ZFULL: [12, 3], ZTOP: [900], ZMANY: [900, null] });
    const row = (name: string) => rows.find((r) => r.objectName === name);
    expect(row('ZPART')).toMatchObject({ callCount: 12, callCountIsMinimum: true, usage: 'unknown', quadrant: 'unknown' });
    expect(row('ZMANY')).toMatchObject({ callCount: 900, callCountIsMinimum: true, usage: 'heavy' });
    expect(row('ZFULL')).toMatchObject({ callCount: 15, usage: 'dormant' });
    expect(row('ZFULL')).not.toHaveProperty('callCountIsMinimum');
  });
  test('the import keeps it through the aggregation of methods to their class', async () => {
    const csv = 'OBJECT_NAME,CALLS\nZCL_A=>ONE,12\nZCL_A=>TWO,\nZCL_B=>ONE,4\nZCL_B=>TWO,5\n';
    const { records } = await parseUsage(new File([csv], 'upl.csv', { type: 'text/csv' }), 'upl');
    expect(records.find((r) => r.objectName === 'ZCL_A')).toMatchObject({ callCount: 12, callCountIsMinimum: true });
    expect(records.find((r) => r.objectName === 'ZCL_B')).toMatchObject({ callCount: 9 });
    expect(records.find((r) => r.objectName === 'ZCL_B')).not.toHaveProperty('callCountIsMinimum');
  });
});

test('the showcase draws every flow once', () => {
  for (const plane of planes.planes) {
    const ids = [...plane.svg.matchAll(/data-element-id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i), plane.label).toEqual([]);
  }
});

test('the open non-functional list is built again when only the engine changes', async ({ page }) => {
  // Its RFC destination is a variable: 3.8.0 names a value, 3.9.0 names the variable.
  const source = fs.readFileSync('public/starter-examples/ZLEGACY_ORDER_FULFILLMENT_AUDIT_1000LOC.abap', 'utf8');
  const listOf = (engineVersion: string) => buildNfrSet({ source, engineVersion }).requirements.map((r) => r.statement);
  expect(listOf(OLD)).not.toEqual(listOf(NEW));

  const root = path.resolve(__dirname, '..');
  const dir = path.join(root, 'tmp', 'qa-ea4a877-words', String(process.pid));
  fs.mkdirSync(dir, { recursive: true });
  const entry = path.join(dir, 'entry.tsx');
  fs.writeFileSync(entry, `import React from 'react';
import { createRoot } from 'react-dom/client';
import List from '@/components/design/NonFunctionalRequirements';
const root = createRoot(document.getElementById('root')!);
(window as any).__show = (source: string, engineVersion: string) =>
  root.render(<List projectId={null} projectName="P" fileName="z.abap" source={source} missingReason={null} engineVersion={engineVersion} />);
`);
  const out = await build({
    entryPoints: [entry], bundle: true, write: false, format: 'iife', platform: 'browser', jsx: 'automatic', logLevel: 'silent',
    tsconfig: path.join(root, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' }, banner: { js: 'var process = { env: {} };' },
  });
  await page.setContent('<!doctype html><div id="root"></div>');
  await page.addScriptTag({ content: out.outputFiles[0].text });
  const show = (engineVersion: string) => page.evaluate(([s, v]) => (window as unknown as { __show: (s: string, v: string) => void }).__show(s, v), [source, engineVersion]);
  const shown = page.locator('[data-nfr-statement]');
  await show(OLD);
  await expect(shown).toHaveCount(listOf(OLD).length);
  expect((await shown.allTextContents()).sort()).toEqual(listOf(OLD).sort());
  await show(NEW);
  await expect.poll(async () => (await shown.allTextContents()).sort()).toEqual(listOf(NEW).sort());
});
