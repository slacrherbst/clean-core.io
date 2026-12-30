import { expect, test } from '@playwright/test';
import { readFileSync } from 'fs';
import { join } from 'path';
import { ENGINE_READS_390_FROM } from '../lib/abap/engine-reads-390-gate';
import { buildBusinessStatements } from '../lib/abap/business-statement';
import { businessTableTerm, plainContext, conditionToPhrase, plainLabels } from '../lib/abap/plain-language';
import { buildProcessSkeleton } from '../lib/abap/process-skeleton';
import { buildBpmnExportFromSource } from '../lib/bpmn/export';
import { importBpmn } from '../lib/bpmn/import';
import { wordsOfRoutine, wordsOfVariable } from '../lib/business-language/resolver';
import { processAreaOf } from '../lib/business-language/areas';
import { residueOf } from '../scripts/engine5/language-quality';
import { readBusiness } from './helpers/business-readability';

/** Business language of engine 3.9.0 (`lib/business-language/`), each reading against 3.8.0, which keeps its own words. */
const NEW = ENGINE_READS_390_FROM;
const OLD = '3.8.0';

const PROGRAM = `REPORT zfi_rounding.
CONSTANTS: gc_tol_eur TYPE p DECIMALS 2 VALUE '100.00',
           gc_big TYPE p DECIMALS 2 VALUE '5000.00',
           gc_wait TYPE i VALUE 14,
           gc_old TYPE d VALUE '20210101'.
PARAMETERS p_bukrs TYPE bukrs.
DATA: gt_item TYPE STANDARD TABLE OF bsid,
      gs_item TYPE bsid,
      lv_diff TYPE p DECIMALS 2.
START-OF-SELECTION.
  AUTHORITY-CHECK OBJECT 'F_BKPF_BUK' ID 'BUKRS' FIELD p_bukrs ID 'ACTVT' FIELD '01'.
  IF sy-subrc <> 0.
    MESSAGE e001(zfi).
  ENDIF.
  SELECT * FROM bsid INTO TABLE gt_item WHERE bukrs = p_bukrs.
  LOOP AT gt_item INTO gs_item.
    IF gs_item-budat < gc_old.
      CONTINUE.
    ENDIF.
    IF sy-datum - gs_item-bldat > gc_wait.
      CONTINUE.
    ENDIF.
    lv_diff = gs_item-dmbtr - gs_item-wrbtr.
    IF gs_item-blart = 'DZ' AND gc_tol_eur < lv_diff.
      PERFORM post_rounding.
    ENDIF.
    IF gs_item-zterm = 'Z001' AND gs_item-dmbtr > gc_big.
      PERFORM xq_vbz.
    ENDIF.
  ENDLOOP.
FORM post_rounding.
  CALL FUNCTION 'BAPI_ACC_DOCUMENT_POST'.
  IF sy-subrc <> 0.
    RETURN.
  ENDIF.
  CALL FUNCTION 'BAPI_TRANSACTION_COMMIT'.
ENDFORM.
FORM xq_vbz.
  CLEAR gs_item.
ENDFORM.
`;

const read = (source: string, engine: string) => readBusiness(source, 'z.abap', engine);
const statements = (source: string, engineVersion?: string) =>
  buildBusinessStatements(source, engineVersion ? { engineVersion } : {}).map((s) => s.core);

test.describe('statements', () => {
  test('name the things of the business instead of variables, message ids and return codes', () => {
    const now = statements(PROGRAM, NEW);
    expect(now).toContain('If the document type is DZ and the tolerance (EUR 100.00) is less than the difference, the step "Post rounding" runs.');
    expect(now).toContain('Every open customer item is processed one by one.');
    expect(now).toContain('The authorization "accounting documents by company code" is checked.');
    expect(now).toContain('The error message is shown.');
    const values = new Set(['DZ', 'Z001']);
    for (const s of now) expect(residueOf(s, new Set(), values), s).toEqual([]);
    expect(statements(PROGRAM, OLD).join('\n')).toMatch(/gs_item-blart.*post_rounding/);
  });

  test('only the words change: ids, order and anchors stay, and an unversioned reader keeps the old words', () => {
    const now = buildBusinessStatements(PROGRAM, { engineVersion: NEW });
    const before = buildBusinessStatements(PROGRAM, { engineVersion: OLD });
    expect(now.map((s) => [s.id, s.anchors])).toEqual(before.map((s) => [s.id, s.anchors]));
    expect(statements(PROGRAM)).toEqual(statements(PROGRAM, OLD));
  });

  test('a message text ends where the text ends', () => {
    const source = `REPORT z.
DATA: gt_item TYPE STANDARD TABLE OF bsid, gs_item TYPE bsid, lv_msg TYPE string.
LOOP AT gt_item INTO gs_item.
  IF gs_item-kunnr IS INITIAL.
    lv_msg = 'Customer missing'.
    EXIT.
  ENDIF.
ENDLOOP.`;
    expect(statements(source, NEW).join('\n')).toContain('is set to "Customer missing" and no further entries are processed');
  });

  test('a name nothing explains is called unexplained, never dressed up', () => {
    expect(statements('REPORT z.\nDATA lv_xqvb TYPE c.\nlv_xqvb = \'7\'.', NEW).join('\n')).toMatch(/unexplained/);
    expect(read(PROGRAM, NEW).tasks.map((t) => t.name).join('\n')).not.toMatch(/xq|vbz/i);
  });
});

test.describe('rules', () => {
  test('a rule names the test its value stands in, the way round the code means it, with its unit', () => {
    const now = read(PROGRAM, NEW).rules;
    // `gc_tol_eur < lv_diff`: above, although the source writes "<"; and not "Document type 100.00".
    expect(now).toContain('Difference above EUR 100.00');
    expect(now).toContain('Amount in local currency above 5,000.00');
    expect(now).toContain('Posting date before 2021-01-01');
    const before = read(PROGRAM, OLD).rules;
    expect(before).toContain('Document type 100.00');
    expect(before).toContain('Posting date below 20,210,101');
  });

  test('a limit on a difference is not said as a limit on one of its parts', () => {
    const now = read(PROGRAM, NEW).rules;
    expect(now.join('\n')).not.toMatch(/Document date above 14/);
    expect(now.join('\n')).toMatch(/Wait.* 14/);
  });

  test('a comparison written with the field first keeps its direction', () => {
    const source = `REPORT z.
CONSTANTS gc_limit TYPE p DECIMALS 2 VALUE '500.00'.
DATA: gt_item TYPE STANDARD TABLE OF bsid, gs_item TYPE bsid.
LOOP AT gt_item INTO gs_item.
  IF gs_item-dmbtr < gc_limit.
    CONTINUE.
  ENDIF.
  UPDATE bsid SET zlsch = 'A' WHERE belnr = gs_item-belnr.
ENDLOOP.`;
    expect(read(source, NEW).rules.join('\n')).toMatch(/below 500\.00/);
    expect(read(source.replace('gs_item-dmbtr < gc_limit', 'gc_limit < gs_item-dmbtr'), NEW).rules.join('\n')).toMatch(/above 500\.00/);
  });

  test('a system status is said with its meaning', () => {
    const source = `REPORT z.
CONSTANTS gc_rel TYPE jest-stat VALUE 'I0002'.
DATA gt_jest TYPE STANDARD TABLE OF jest.
SELECT * FROM jest INTO TABLE gt_jest WHERE stat = gc_rel AND inact = ' '.`;
    expect(read(source, NEW).rules).toContain('Only system status I0002 (released)');
  });
});

test.describe('the map', () => {
  test('decisions, ends and steps speak of the case', () => {
    const now = read(PROGRAM, NEW);
    expect(now.gateways.map((g) => g.name)).toContain('Authorized for company code?');
    expect(now.ends.map((e) => e.name)).toContain('Stop: not authorized for company code');
    expect(read(PROGRAM, OLD).ends.map((e) => e.name)).toContain('Stop: not authorized (E001)');
    for (const x of [...now.tasks, ...now.gateways, ...now.ends]) expect(x.name.length, x.name).toBeLessThanOrEqual(48);
  });

  test('what leaves a screen after a granted authorization is not "stopped"', () => {
    const source = `REPORT z.
FORM leave_screen.
  AUTHORITY-CHECK OBJECT 'M_MSEG_BWA' ID 'ACTVT' FIELD '01'.
  IF sy-subrc = 0.
    RETURN.
  ENDIF.
  WRITE 'x'.
ENDFORM.
START-OF-SELECTION.
  PERFORM leave_screen.`;
    const early = (engine: string) => {
      const skeleton = buildProcessSkeleton(source, { engineVersion: engine });
      return [...plainLabels(skeleton, source, { engineVersion: engine }).nodes.values()].filter((n) => /^(?:Stopped|Ends early)/.test(n));
    };
    expect(early(NEW)).toEqual(['Ends early: authorized for movement type']);
    expect(early(OLD)).toEqual(['Stopped: authorized']);
  });

  test('a check that is a method says what it answers, not that it is good', () => {
    const ctx = plainContext('REPORT z.', { engineVersion: NEW });
    expect(conditionToPhrase('check_open_orders( ls_header ) = abap_true', ctx)).toBe('“Check open orders” says yes');
    expect(conditionToPhrase('1 = 2', ctx)).toBe('Never the case');
  });

  test('a list declared with the program\'s own row type is not the messages of SAP', () => {
    const own = 'REPORT z.\nTYPES: BEGIN OF gty_ret, vbeln TYPE vbeln, END OF gty_ret.\nDATA gt_ret TYPE STANDARD TABLE OF gty_ret.\nDATA gs_ret TYPE gty_ret.\nLOOP AT gt_ret INTO gs_ret.\n  WRITE gs_ret-vbeln.\nENDLOOP.';
    const sap = own.replace(/TYPES:.*\n/, '').replace(/gty_ret/g, 'bapiret2').replace('gs_ret-vbeln', 'gs_ret-message');
    expect(statements(own, NEW).join('\n')).not.toMatch(/messages? from SAP/);
    expect(statements(sap, NEW).join('\n')).toMatch(/message/);
  });

  test('the export is a valid file that comes back unchanged', async () => {
    const options = { processName: 'Rounding', sourceFileName: 'zfi_rounding.abap', names: 'plain' as const, exporterVersion: NEW };
    const { xml } = buildBpmnExportFromSource(PROGRAM, options);
    expect(xml).toContain('Stop: not authorized for company code');
    expect(xml).not.toMatch(/name="[^"]*(?:gs_item|gt_item|lv_diff|sy-subrc)/);
    const back = await importBpmn(xml, { xml, revision: 1 });
    expect(back.ok, JSON.stringify(back).slice(0, 400)).toBe(true);
  });
});

test.describe('the library', () => {
  test('knows the objects, functions and stems of the business; what it does not know it says', () => {
    expect(businessTableTerm('mahnv', { engineVersion: NEW })?.singular).toBeTruthy();
    expect(businessTableTerm('zzqx', { engineVersion: NEW })).toBeNull();
    expect(wordsOfRoutine('z_check_credit_limit')).toBe('Check credit limit');
    expect(wordsOfVariable('gc_max_hr')).toBe('Maximum hours');
    expect(wordsOfVariable('lv_to')).toBeNull();
  });

  test('names a business process only when the SAP data points one way', () => {
    expect(processAreaOf(['vbak', 'vbap'], ['likp'])?.id).toBe('order-to-cash');
    expect(processAreaOf(['mara', 'makt'], [])).toBeNull();
    expect(processAreaOf(['vbak', 'ekko'], [])).toBeNull();
  });

  test('holds every key once and says where its words come from', () => {
    for (const file of ['objects', 'activities', 'fields', 'words']) {
      const text = readFileSync(join(__dirname, '..', 'lib', 'business-language', `${file}.ts`), 'utf8').replace(/\r/g, '');
      expect(text, file).toMatch(/written by hand/);
      for (const block of text.matchAll(/= parsePairs\(`\n([\s\S]*?)\n`/g)) {
        const keys = block[1].split('\n').map((l) => l.trim()).filter((l) => l.includes('|') && !l.startsWith('#')).map((l) => l.split('|')[0]);
        expect(keys.filter((k, i) => keys.indexOf(k) !== i), file).toEqual([]);
      }
    }
  });
});
