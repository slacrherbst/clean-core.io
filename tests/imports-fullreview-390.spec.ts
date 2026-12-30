import { test, expect } from '@playwright/test';
import { looksLikeAbap } from '../lib/abap-input-check';
import { compareAtcByLine } from '../lib/abap/atc-lines';
import { withDeclaredRunDate } from '../lib/abap/atc-parser';
import { adtLocation, parseAtcXmlText } from '../lib/abap/atc-xml';
import { buildClassModel } from '../lib/abap/class-model-resolver';
import { diffResultSets } from '../lib/abap/result-diff';
import { parseSelect } from '../lib/abap/select-parser';
import { parseUsage } from '../lib/abap/usage-parser';

/**
 * Full review of release 3.9.0, the readers of files and pasted text: what an import takes over is what the file
 * holds. Serverless: strings and File objects in memory.
 */

const abap = (...lines: string[]) => lines.join('\n');
const csv = (body: string) => new File([body], 'usage.csv', { type: 'text/csv' });
const TODAY = '2026-09-11';

test.describe('the ABAP input gate', () => {
  test('a sentence that begins with an ABAP verb is not ABAP', () => {
    for (const prose of [
      'SELECT your preferred delivery slot.',
      'Select an item from the list below.',
      'Update the delivery date, please.',
      'Include your order number in the reply.',
    ]) expect(looksLikeAbap(prose), prose).toBe(false);
  });

  test('a query, a CDS select and the statements that share a verb still pass', () => {
    for (const code of [
      'SELECT * FROM vbak INTO TABLE @lt.',
      abap('SELECT SINGLE vbeln', '  auart', '  FROM vbak', '  INTO @ls WHERE vbeln = @lv.'),
      'select from I_Y { key a }',
      'SELECT (lt_fields) FROM (lv_table) INTO TABLE lt.',
      'UPDATE zt SET a = 1.',
      'INCLUDE zfoo_top.',
      'WRITE a.',
    ]) expect(looksLikeAbap(code), code).toBe(true);
  });
});

test.describe('ATC results', () => {
  const SOURCE = abap('REPORT zmain.', 'DATA a TYPE i.', 'SELECT * FROM mara INTO TABLE lt.', 'WRITE a.');
  const found = [{ id: 'E1', lineStart: 3, lineEnd: 3 }];
  const result = (line?: number) => ({ objectName: 'ZMAIN', message: 'm', priority: 'info' as const, ...(line ? { line } : {}) });
  const compare = (...lines: (number | undefined)[]) =>
    compareAtcByLine({ findings: lines.map(result) } as Parameters<typeof compareAtcByLine>[0], found, SOURCE, 'zmain.abap');

  test('a result without a line compares nothing, so no engine finding counts as unmatched', () => {
    expect(compare(undefined).engineOnly).toEqual([]);
    expect(compare(undefined).checkedObjects).toEqual(['ZMAIN']);
    expect(compare(2).engineOnly).toEqual(['E1']);
    expect(compare(3).engineOnly).toEqual([]);
  });

  test('markup in a comment or a CDATA section is no finding', () => {
    const file = (inner: string) => `<?xml version="1.0"?><checkstyle><file name="zmain.abap">${inner}</file></checkstyle>`;
    const error = (message: string) => `<error line="3" severity="error" message="${message}"/>`;
    const read = parseAtcXmlText(file(`<!-- ${error('old')} --><![CDATA[${error('quoted')}]]>${error('real')}`));
    expect(read.findings.map((f) => f.message)).toEqual(['real']);
    // One that never ends hides findings: the file is refused, not read in part.
    expect(() => parseAtcXmlText(file(`${error('real')}<!-- ${error('open')}`))).toThrow(/never closed/);
  });

  test('a malformed escape in an address does not refuse the file, and the include stays the include', () => {
    expect(adtLocation('/sap/bc/adt/programs/includes/zf%ZZoo/source/main#start=12,4')).toEqual({ object: 'ZF%ZZOO', include: 'ZF%ZZOO', line: 12 });
    expect(adtLocation('/sap/bc/adt/oo/classes/%2fabc%2fcl_x/source/main#start=2,1')).toEqual({ object: '/ABC/CL_X', line: 2 });
  });

  test('a declared run date is the day that was entered, or none', () => {
    const report = { findings: [] } as unknown as Parameters<typeof withDeclaredRunDate>[0];
    expect(withDeclaredRunDate(report, '2024-13-10').runAt).toBeUndefined();
    expect(withDeclaredRunDate(report, '2024-02-30').runAt).toBeUndefined();
    expect(withDeclaredRunDate(report, '2024-12-10').runAt).toBe('2024-12-10T00:00:00.000Z');
  });
});

test.describe('usage exports', () => {
  test('a separator inside a quoted heading does not choose the delimiter', async () => {
    const r = await parseUsage(csv('"PROGRAM";CALLS;"RUNS, TOTAL, ALL"\nZFOO;12;1\n'), { today: TODAY });
    expect(r.records.map((x) => [x.objectName, x.callCount])).toEqual([['ZFOO', 12]]);
  });

  test('two columns of one heading are refused, not merged; empty headings are left alone', async () => {
    await expect(parseUsage(csv('PROGRAM,CALLS,calls \nZFOO,1,100\n'), { today: TODAY })).rejects.toThrow(/Columns 2 and 3 have the same heading/);
    const r = await parseUsage(csv('PROGRAM,CALLS,,\nZFOO,1,,\n'), { today: TODAY });
    expect(r.records[0].callCount).toBe(1);
  });

  test('a quarantined cell is counted by its row and not copied into the report', async () => {
    const r = await parseUsage(
      csv('PROGRAM,CALLS,LAST_USED\njane.doe@example.com,5,2026-01-15\nZFOO,-3 (J. Smith),2026-01-15\nZBAR,5,seen by J. Smith\nZBAZ,5,31.02.2026\nZOK,5,2026-01-15\n'),
      { today: TODAY, dateLocale: 'de-DE' },
    );
    expect(JSON.stringify(r)).not.toMatch(/jane|smith/i);
    expect(r.quarantined?.map((q) => q.row)).toEqual([2, 4, 5]);
    expect(r.quarantined?.[2].reason).toContain('31.02.2026');
  });

  test('executions of one day are no span', async () => {
    const r = await parseUsage(csv('PROGRAM,CALLS,LAST_USED\nZA,5,2026-01-15\nZB,5,2026-01-15\n'), { today: TODAY });
    expect(r.observedSpanDays).toBeUndefined();
    expect(r.observedTo).toBe('2026-01-15');
    const two = await parseUsage(csv('PROGRAM,CALLS,LAST_USED\nZA,5,2026-01-15\nZB,5,2026-01-16\n'), { today: TODAY });
    expect(two.observedSpanDays).toBe(1);
  });
});

test.describe('the class model', () => {
  const model = (...lines: string[]) => buildClassModel([{ file: 'main.abap', content: abap(...lines) }]);

  test('an interface above the classes does not become their root', () => {
    const m = model('INTERFACE zif_a.', 'ENDINTERFACE.', 'CLASS zcl_b DEFINITION.', 'ENDCLASS.');
    expect(m.root).toBe('ZCL_B');
    expect(m.linearization).toContain('ZCL_B');
    expect(model('INTERFACE zif_a.', 'ENDINTERFACE.').root).toBe('ZIF_A');
  });

  test('two interfaces that include each other are not a resolved hierarchy', () => {
    const cycle = model('INTERFACE zif_a.', '  INTERFACES zif_b.', 'ENDINTERFACE.', 'INTERFACE zif_b.', '  INTERFACES zif_a.', 'ENDINTERFACE.');
    expect(cycle.resolved).toBe(false);
    // Reached twice, but never from itself.
    const diamond = model('INTERFACE zif_a.', 'ENDINTERFACE.', 'INTERFACE zif_b.', '  INTERFACES zif_a.', 'ENDINTERFACE.',
      'CLASS zcl_c DEFINITION.', '  PUBLIC SECTION.', '    INTERFACES zif_a.', '    INTERFACES zif_b.', 'ENDCLASS.');
    expect(diamond.resolved).toBe(true);
  });
});

test.describe('queries and their results', () => {
  test('a clause word inside a literal ends no clause', () => {
    const m = parseSelect("SELECT a, b FROM vbak INTO TABLE @lt WHERE name = 'x ORDER BY y' AND k = 1 ORDER BY a", 'f', 1);
    expect(m.where).toBe("name = 'x ORDER BY y' AND k = 1");
    expect(m.orderBy).toEqual(['a']);
    const into = parseSelect("SELECT a FROM vbak WHERE name = 'INTO TABLE x' INTO TABLE @lt", 'f', 1);
    expect(into.into).toEqual({ kind: 'table', target: '@LT' });
    expect(into.where).toBe("name = 'INTO TABLE x'");
    expect(parseSelect("SELECT a FROM vbak WHERE t = 'CLIENT SPECIFIED'", 'f', 1).clientSpecified).toBe(false);
  });

  test('a named date column held as numbers reads null as the initial date', () => {
    const options = { dateFields: ['ERDAT'] };
    expect(diffResultSets([{ ERDAT: 20260617 }, { ERDAT: '00000000' }], [{ ERDAT: 20260617 }, { ERDAT: null }], options).equal).toBe(true);
    expect(diffResultSets([{ ERDAT: 20260617 }, { ERDAT: 0 }], [{ ERDAT: 20260617 }, { ERDAT: null }], options).equal).toBe(true);
    expect(diffResultSets([{ N: 1 }, { N: 0 }], [{ N: 1 }, { N: null }]).equal).toBe(true);
  });
});
