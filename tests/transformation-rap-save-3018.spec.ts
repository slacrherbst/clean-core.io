import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { abapCheck } from '../lib/transformation/abap-check';
import { prepareEngineLed, type EngineLedPrepared } from '../lib/transformation/engine-led';
import { RAP_SAVE_NOT_WIRED, rapNoInputIn, rapSaveOf, rapSaverUnwired } from '../lib/transformation/rap-save';
import { abapOpenReasons } from '../lib/delivery-package';
import { readEngineFacts } from '../lib/transformation/unit-plan';
import { withTrace } from '../lib/transformation/trace';
import { fixture, ROOT } from './helpers/transformation-scaffold';

/**
 * Roadmap 3.0.18 item 14, third part, and the package halves of item 13 (QM-03, FI-F09, QM-05) — scaffold version 18:
 *   - the RAP implementation type follows how the original writes (`rap-save.ts`): until 17 every writing program was
 *     `managed implementation … persistent table`;
 *   - a package whose query, job and action hand the logic no input says so plainly (`@cc-no-input`);
 *   - a reason or message component of the visible result reaches the custom entity, also where CDS cannot name its type.
 * Server-free.
 */

const read = (file: string) => fs.readFileSync(path.join(ROOT, 'public', 'starter-examples', file), 'utf8');

function prepared(source: string): EngineLedPrepared {
  const p = prepareEngineLed({ source, track: 'rap', program: null, decisions: [], contextText: 'PLATFORM KNOWLEDGE (test)' });
  if (!p.ok) throw new Error(p.reason);
  return p;
}
const fileEnding = (p: EngineLedPrepared, end: string) => p.scaffold.files.find((f) => f.path.endsWith(end))!.content;
const activatable = (p: EngineLedPrepared) => {
  const r = abapCheck(p.scaffold.files);
  // The saver's base is one of the SAP stubs the check (and the package's own abaplint.json) reads: not unresolved.
  const saverUnresolved = r.ran && JSON.stringify(r.findings).toLowerCase().includes('cl_abap_behavior_saver');
  return { ok: r.ran && r.activation.activatable && !saverUnresolved, why:JSON.stringify(r.ran ? r.findings.filter((f) => f.kind === 'syntax' || f.kind === 'parser').slice(0, 5) : r) };
};

test.describe('the implementation type follows the original', () => {
  test('the PO approval writes through BAPI_PO_CREATE1 and into EBAN: managed with unmanaged save, no persistent table, a saver', () => {
    test.setTimeout(180_000);
    expect(rapSaveOf(readEngineFacts(read('Z_MM_PO_APPROVAL.abap')))).toMatchObject({ kind: 'unmanaged-save', reasons: ['BAPI_PO_CREATE1 (L475)', 'UPDATE EBAN (L240)'] });
    const p = prepared(read('Z_MM_PO_APPROVAL.abap'));
    const bdef = fileEnding(p, '.bdef.asbdef');
    // Before: `managed implementation in class … unique;` with `persistent table zmm_po_appro_rec`.
    expect(bdef.split('\n')[0]).toBe('managed with unmanaged save and cleanup implementation in class zbp_mm_po_approv_r unique;');
    expect(bdef).not.toMatch(/\npersistent table /);
    const pool = fileEnding(p, '.clas.locals_imp.abap');
    expect(pool).toContain('CLASS lsc_rec DEFINITION INHERITING FROM cl_abap_behavior_saver.');
    expect(pool).toContain('    METHODS save_modified REDEFINITION.');
    // Scaffold version 28: UPDATE eban SET statu … WHERE banfn … AND bnfpo … is a method of its own, not a write of whole rows.
    expect(pool).toContain('zif_mm_po_approv_access~update_eban_by_banfn_bnfpo');
    // Until scaffold version 25 the pool named the writing methods in comments only and never read_eban. Since 26 its
    // buffer implements the whole interface: the read goes straight through and never waits for the save phase.
    expect(pool).toMatch(/METHOD zif_mm_po_approv_access~read_eban_by_banfn_bnfpo\.\n\s+mo_access->read_eban_by_banfn_bnfpo\(/);
    const flush = pool.slice(pool.lastIndexOf('METHOD flush.'), pool.indexOf('ENDMETHOD.', pool.lastIndexOf('METHOD flush.')));
    expect(flush).toContain('io_access->update_eban_by_banfn_bnfpo(');
    expect(flush).not.toContain('read_eban');
    const a = activatable(p);
    expect(a.ok, a.why).toBe(true);
    const trace = withTrace(p.plan, p.scaffold, p.scaffold.files, []).files.find((f) => f.path === 'TRACE.md')!.content;
    // Scaffold version 26 reads the batch input into ME21N as a write as well; until 25 it was in no list.
    expect(trace).toContain('- Implementation type of the business object: managed with unmanaged save — the original writes SAP\'s data through BAPI_PO_CREATE1 (L475), CALL TRANSACTION ME21N (L515), UPDATE EBAN (L240)');
    // Scaffold version 26: the saver is wired, so the package no longer says that it is not.
    expect(trace).not.toContain(RAP_SAVE_NOT_WIRED);
    expect(pool).not.toContain(RAP_SAVE_NOT_WIRED);
    expect(pool).not.toContain('@cc-open SAVE:');
    expect(rapSaverUnwired(pool)).toBe(false);
    // Owner decision 18.10.2026: a package whose saver is not wired says so plainly, and claims no persistence. It
    // holds for the stored packages of scaffold versions 19 to 25, read here from a saver as they wrote it.
    const stored = `CLASS lsc_rec IMPLEMENTATION.\n  METHOD save_modified.\n    " Not wired yet: ${RAP_SAVE_NOT_WIRED}.\n    " @cc-open SAVE: call the access layer here.\n  ENDMETHOD.\nENDCLASS.\n`;
    expect(RAP_SAVE_NOT_WIRED).toBe('save_modified names the access-layer methods but does not call them yet; changes are not persisted until it is wired');
    // The file's manifest note (STATUS.md lists it among the open files) and the Known limits line of STATUS.md.
    expect(abapOpenReasons('src/zbp_mm_po_approv_r.clas.locals_imp.abap', stored, null)).toContain(`the saver is not wired: ${RAP_SAVE_NOT_WIRED}`);
    expect(fs.readFileSync(path.join(ROOT, 'lib', 'delivery-package.ts'), 'utf8')).toContain("if (inputs.saverUnwired) lines.push(`- Saving is not wired yet: ${RAP_SAVE_NOT_WIRED}.`);");
    for (const f of p.scaffold.files) expect(f.content, f.path).not.toMatch(/framework saves the records|does the rest|is persisted\b/);
  });

  // Until scaffold version 25 this read "additional save": the order change through VA02 (its code held in a constant)
  // was not seen as a write of SAP's data. Additional save itself is held by the test after this one.
  test('the 1,000-line example changes the order through VA02 by batch input: managed with unmanaged save', () => {
    test.setTimeout(180_000);
    const p = prepared(read('ZLEGACY_ORDER_FULFILLMENT_AUDIT_1000LOC.abap'));
    const bdef = fileEnding(p, '.bdef.asbdef');
    expect(bdef.split('\n')[0]).toBe('managed with unmanaged save and cleanup implementation in class zbp_legacy_order_r unique;');
    expect(bdef).not.toMatch(/\npersistent table /);
    expect(bdef).toContain('CALL TRANSACTION VA02 (L476)');
    expect(fileEnding(p, '.clas.locals_imp.abap')).toContain('METHOD save_modified.');
    expect(fileEnding(p, '.clas.locals_imp.abap')).toContain('lcl_save_buffer=>flush(');
    const a = activatable(p);
    expect(a.ok, a.why).toBe(true);
  });

  test('its own table and a log module IN UPDATE TASK: managed with additional save, the table stays with the framework', () => {
    const p = prepared([
      'REPORT zpm_log_only.', 'DATA gs_log TYPE zpm_log.', "PARAMETERS p_qmnum TYPE c LENGTH 12.",
      'START-OF-SELECTION.', '  PERFORM write_log.',
      'FORM write_log.', '  gs_log-qmnum = p_qmnum.', '  INSERT zpm_log FROM gs_log.', "  CALL FUNCTION 'Z_PM_LOG_WRITE' IN UPDATE TASK EXPORTING iv_qmnum = p_qmnum.", 'ENDFORM.', '',
    ].join('\n'));
    const bdef = fileEnding(p, '.bdef.asbdef');
    expect(bdef.split('\n')[0]).toMatch(/^managed with additional save and cleanup implementation in class \w+ unique;$/);
    expect(bdef).toMatch(/\npersistent table \w+\n/);
    expect(bdef).toContain('Z_PM_LOG_WRITE IN UPDATE TASK (L9)');
    const pool = fileEnding(p, '.clas.locals_imp.abap');
    const saver = pool.slice(pool.lastIndexOf('METHOD save_modified.'));
    expect(saver).toContain('lcl_save_buffer=>flush(');
    // The framework writes the records here: the saver writes no table of its own.
    expect(saver).not.toMatch(/^\s+INSERT /m);
    const a = activatable(p);
    expect(a.ok, a.why).toBe(true);
  });

  test('the freight example writes only its own log table: managed, unchanged, no saver', () => {
    const p = prepared(read('Z_SD_FREIGHT_RATE_CHECK.abap'));
    const bdef = fileEnding(p, '.bdef.asbdef');
    expect(bdef.split('\n')[0]).toMatch(/^managed implementation in class \w+ unique;$/);
    expect(bdef).toMatch(/\npersistent table \w+\n/);
    expect(fileEnding(p, '.clas.locals_imp.abap')).not.toContain('lsc_rec');
  });

  test('a reading BAPI and the transaction BAPIs are no write; a change document is an additional save', () => {
    const facts = (lines: string[]) => readEngineFacts(['REPORT z.', 'START-OF-SELECTION.', ...lines, ''].join('\n'));
    expect(rapSaveOf(facts(["  CALL FUNCTION 'BAPI_MATERIAL_GET_DETAIL' EXPORTING material = 'X'.", "  CALL FUNCTION 'BAPI_TRANSACTION_COMMIT'.", '  INSERT zlog FROM ls_x.'])).kind).toBe('managed');
    expect(rapSaveOf(facts(['  INSERT zlog FROM ls_x.', "  CALL FUNCTION 'ZLOG_WRITE_DOCUMENT' EXPORTING objectid = 'X'."])).kind).toBe('additional-save');
    expect(rapSaveOf(facts(['  MODIFY ENTITIES OF i_salesordertp ENTITY salesorder UPDATE FIELDS ( purchaseorderbycustomer ) WITH lt_x.'])).kind).toBe('unmanaged-save');
  });
});

test.describe('QM-03 / FI-F09: a package whose callers hand the logic no input says so', () => {
  test('the CO shape: the query and the job call run( is_selection ) alone, the logic takes GT_RCV as is_input — tagged, and TRACE.md says "a business library"', () => {
    const p = prepared(fixture('co-shape'));
    expect(rapNoInputIn(p.scaffold.files)).toEqual(['GT_RCV']);
    const query = fileEnding(p, '_query.clas.abap');
    expect(query).toMatch(/" @cc-no-input GT_RCV: is_input of the logic, handed in by nothing here - a business library until an adapter is written\.\n\s+(?:TRY\.|DATA\(ls_result\))/);
    const trace = withTrace(p.plan, p.scaffold, p.scaffold.files, []).files.find((f) => f.path === 'TRACE.md')!.content;
    expect(trace).toContain('- A business library: the service (its query or action) and the job call the logic class without data until an adapter is written');
    expect(trace).toContain("Connecting the access layer's SAP calls does not change that");
    // STATUS.md of the delivery package writes the same sentence.
    expect(fs.readFileSync(path.join(ROOT, 'lib', 'delivery-package.ts'), 'utf8')).toContain('if (inputs.noInput?.length) lines.push(rapNoInputWords(inputs.noInput)');
  });

  test('a package whose logic takes no input table says nothing', () => {
    const p = prepared(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'retired-starter-examples', 'Z_BUSINESS_PARTNER_SYNC.txt'), 'utf8'));
    expect(rapNoInputIn(p.scaffold.files)).toEqual([]);
  });
});

test('QM-05: a reason the visible result carries reaches the custom entity, also typed LIKE another object', () => {
  test.setTimeout(180_000);
  const source = [
    'REPORT zqm_reason.',
    'TYPES: BEGIN OF ty_rule, text TYPE c LENGTH 80, END OF ty_rule.',
    'TYPES: BEGIN OF ty_out,',
    '         lot    TYPE c LENGTH 12,',
    '         status TYPE c LENGTH 20,',
    '         reason TYPE ty_rule-text,',
    '         fail_n TYPE i,',
    '       END OF ty_out.',
    'DATA gt_out TYPE STANDARD TABLE OF ty_out WITH DEFAULT KEY.',
    'DATA gs_out TYPE ty_out.',
    "PARAMETERS p_lot TYPE c LENGTH 12 DEFAULT 'L1'.",
    'START-OF-SELECTION.',
    '  gs_out-lot = p_lot.',
    "  gs_out-status = 'FAIL'.",
    "  gs_out-reason = 'INITIAL_NONCONFORMITY'.",
    '  APPEND gs_out TO gt_out.',
    '  LOOP AT gt_out INTO gs_out.',
    '    WRITE: / gs_out-lot, gs_out-status, gs_out-reason.',
    '  ENDLOOP.',
    '',
  ].join('\n');
  const p = prepared(source);
  const ce = fileEnding(p, '_ce.ddls.asddls');
  // Before: lot, status and fail_n — the reason was dropped because CDS cannot name `TYPE ty_rule-text`.
  expect(ce).toContain('      reason : abap.char( 255 );');
  expect(ce).toContain('      status : abap.char( 20 );');
  const a = activatable(p);
  expect(a.ok, a.why).toBe(true);
});
