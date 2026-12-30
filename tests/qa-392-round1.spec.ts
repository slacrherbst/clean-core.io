import { test, expect } from '@playwright/test';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { buildAbapEvidence } from '@/lib/abap/evidence-model';
import { onlyPassedOn } from '@/lib/abap/constant-uses';
import { readStatements } from '@/lib/abap/statement-reader';
import { deriveBusinessRules } from '@/lib/abap/business-rule-set';
import { matchStandard, readStandardFacts, scoreStandardFunctions } from '@/lib/abap/standard-match';
import { STANDARD_LIBRARY, standardAnswerOf } from '@/lib/standard-library';
import { talkingPoints } from '@/lib/abap/talking-points';
import { standardNote } from '@/lib/decide';
import { readDesignAgainstPackage } from '@/lib/design-package-gap';
import type { StandardTouch } from '@/lib/standard-touch';
import { rapDeliveredFromSource } from '@/lib/design-post-checks';
import { howBuiltLines } from '@/lib/delivery-package';
import { incompleteGenerationOf } from '@/lib/generation-completeness';
import type { EngineLedRecord } from '@/lib/transformation/generation-record';
import { planUnits, readEngineFacts } from '@/lib/transformation/unit-plan';
import { buildRapScaffold } from '@/lib/transformation/scaffold-rap';
import { buildProcessSkeleton } from '@/lib/abap/process-skeleton';
import { deletesWithoutFrom, withFromInDeletes } from '@/lib/abap/delete-without-from';
import { tablesOfRun } from '@/lib/abap/run-reading';
import { displayBody } from '@/lib/transformation/display-units';

/** QA round 1 of v3.9.2 (review of a827dee67): one case per confirmed finding. Server-free. */
const ROOT = path.resolve(__dirname, '..');
const V = '3.9.2';
const titles = (code: string, version = V) => buildAbapEvidence(code, 'ZT.abap', 'private', undefined, version).findings.map((f) => f.title);

test.describe('talking points', () => {
  const fm = (body: string) => `FUNCTION z_t.\n*"  IMPORTING\n*"     VALUE(I_MARA) TYPE MARA\n*"  EXPORTING\n*"     VALUE(E_OK) TYPE C\n  DATA: ls_set TYPE zt_set, lt_set TYPE TABLE OF zt_set, lv_limit TYPE p.\n${body}\nENDFUNCTION.`;
  const kinds = (body: string) => talkingPoints(fm(body), { engineVersion: V }).map((p) => p.kind);

  test('a finding that also writes a database row is not "only shown"; one put into a list is', () => {
    const at = (insert: string) => kinds(`  IF i_mara-brgew > 1000.\n    MESSAGE w001(zt).\n    ${insert}\n  ENDIF.\n  e_ok = 'X'.`);
    expect(at('INSERT ls_set INTO TABLE lt_set.')).toContain('only-a-warning');
    for (const insert of ['INSERT zt_log FROM ls_set.', 'INSERT INTO zt_log VALUES ls_set.', 'INSERT zt_log.']) expect(at(insert), insert).not.toContain('only-a-warning');
  });

  test('the missing record is read from a comparison with zero only', () => {
    const at = (head: string) => kinds(`  SELECT SINGLE amount FROM zt_set INTO lv_limit WHERE matkl = i_mara-matkl.\n  ${head}\n    lv_limit = 500.\n  ENDIF.\n  IF i_mara-brgew > lv_limit.\n    e_ok = 'N'.\n  ENDIF.`);
    for (const head of ['IF sy-subrc <> 0.', 'IF sy-subrc <> 0 OR lv_limit = 0.', 'IF sy-subrc = 0.\n    e_ok = \'J\'.\n  ELSE.']) expect(at(head), head).toContain('default-when-not-found');
    for (const head of ['IF sy-subrc = 4.\n    e_ok = \'J\'.\n  ELSE.', 'IF sy-subrc <> 4.']) expect(at(head), head).not.toContain('default-when-not-found');
  });
});

test('a constant shown inside a string template is used, its name in the text of one is not', () => {
  const run = { reached: () => true, changes: new Set<number>(), reads392: true };
  const passed = (line: string) => onlyPassedOn(readStatements(`REPORT zt.\nCONSTANTS c_status TYPE char2 VALUE 'A7'.\n${line}\n`), 'c_status', 2, run);
  for (const line of ['WRITE |Status: { c_status }|.', 'WRITE |Status \\{ { |{ c_status }| }|.', "WRITE |{ get( `}` ) } { c_status WIDTH = 5 }|."]) expect(passed(line), line).toBe(true);
  for (const line of ['WRITE |Status: c_status|.', 'WRITE |Status \\{ c_status \\}|.']) expect(passed(line), line).toBe(false);
  const source = "REPORT zt.\nCONSTANTS c_status TYPE char2 VALUE 'A7'.\nSTART-OF-SELECTION.\n  WRITE |Status: { c_status }|.\n";
  expect(deriveBusinessRules(source, V).rules).toEqual([]);
});

test.describe('what the code proves about its caller', () => {
  test('a function that builds an outbound IDoc is no inbound one', () => {
    const inbound = (code: string) => titles(code).some((t) => /IDoc inbound/.test(t));
    const build = '  idoc_contrl-mestyp = \'ORDERS\'.\n  idoc_data-segnam = \'E1EDK01\'.\n  APPEND idoc_data.\n';
    expect(inbound(`FUNCTION z_out.\n${build}ENDFUNCTION.\n`)).toBe(false);
    expect(inbound(`FUNCTION z_out.\n${build}  idoc_status-status = '03'.\n  CALL FUNCTION 'MASTER_IDOC_DISTRIBUTE' EXPORTING master_idoc_control = idoc_contrl.\nENDFUNCTION.\n`)).toBe(false);
    expect(inbound("FUNCTION z_in.\n  READ TABLE idoc_contrl INDEX 1.\n  idoc_status-status = '53'.\n  APPEND idoc_status.\nENDFUNCTION.\n")).toBe(true);
  });

  test('two parameter names make a possible output routine, NAST a certain one', () => {
    const form = 'FORM validate USING return_code us_screen.\n  return_code = 0.\nENDFORM.\n';
    const of = (code: string) => buildAbapEvidence(code, 'ZT.abap', 'private', undefined, V).findings.find((f) => /output control/.test(f.title))!;
    expect(of(`REPORT zt.\n${form}`).title).toBe('Possible processing routine of output control (VALIDATE)');
    expect(of(`REPORT zt.\n${form}`).technicalDetail).toContain('the only sign');
    // NAST elsewhere in the program says nothing about this routine; read by it, or by a routine it performs, it does.
    expect(of(`REPORT zt.\nTABLES nast.\nSTART-OF-SELECTION.\n  SELECT SINGLE * FROM nast.\n  WRITE nast-objky.\n${form}`).title).toBe('Possible processing routine of output control (VALIDATE)');
    for (const code of ['FORM entry USING return_code us_screen.\n  p = nast-objky.\nENDFORM.', 'FORM entry USING return_code us_screen.\n  PERFORM read.\nENDFORM.\nFORM read.\n  p = nast-objky.\nENDFORM.']) expect(of(`REPORT zt.\nTABLES nast.\n${code}\n`).title).toBe('Processing routine of output control (ENTRY)');
  });
});

test('the design is compared with what the engine of the run delivers', () => {
  // A file that names no object, so the source decides. Its write stands behind RETURN: 3.8.0 delivers a table for it, from 3.9.0 the package has none.
  const source = "REPORT zdead.\nSTART-OF-SELECTION.\n  PERFORM a.\nFORM a.\n  WRITE / 'x'.\n  RETURN.\n  UPDATE zfoo SET x = 'A' WHERE id = '1'.\nENDFORM.\n";
  const table = rapDeliveredFromSource(source, '3.8.0')!.objects.find((o) => o.type === 'tabl')!.name;
  const design = JSON.stringify({ architectureOverview: { nodeFramework: 'SAP RAP (RESTful Application Programming)', runtimePlatform: 'SAP S/4HANA Core (Developer Extensibility)' }, nodeAppBlueprint: { projectStructure: [{ path: `src/${table}.tabl.xml`, purpose: 'Record' }], apiEndpoints: [] } });
  const beyond = (engine: string) => readDesignAgainstPackage(design, [{ path: 'my-notes.abap', content: '' }], source, engine)!.gaps.map((g) => g.key);
  expect(beyond('3.9.2')).toContain('objects');
  expect(beyond('3.8.0')).not.toContain('objects');
});

test.describe('the library of standard functions', () => {
  const curated = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/standard-library/curation.json'), 'utf8')) as { generalSigns: Record<'functions' | 'tables' | 'fields', string[]>; sameFunction: string[][] };
  const ids = (code: string) => standardAnswerOf(code, V).matches.map((m) => m.id);

  test('a sign of every kind of program weighs one, and all of them together carry no match', () => {
    for (const kind of ['functions', 'tables', 'fields'] as const) {
      const general = new Set(curated.generalSigns[kind]);
      expect(general.size).toBeGreaterThan(10);
      for (const e of STANDARD_LIBRARY) for (const [sign, weight] of e.signs[kind]) if (general.has(sign)) expect(weight, `${e.id} ${sign}`).toBe(1);
    }
    for (const name of ['GUI_DOWNLOAD', 'SO_DOCUMENT_SEND_API1', 'SO_NEW_DOCUMENT_ATT_SEND_API1', 'SSF_FUNCTION_MODULE_NAME']) expect(curated.generalSigns.functions).toContain(name);
    const at = (name: string) => ({ name, line: 1 });
    const facts = {
      texts: [], transactions: [], functions: curated.generalSigns.functions.map(at), fields: [at('MARD-LFMON')],
      tables: curated.generalSigns.tables.map((t) => ({ ...at(t), access: 'write' as const })),
    };
    // The matcher asks for 4 of the objects beside the words (`strengthOf`).
    for (const s of scoreStandardFunctions(facts, STANDARD_LIBRARY)) expect(s.objects, s.entry.id).toBeLessThan(4);
  });

  test('a download, a mail and the current period name no payment medium, no sales output and no stock of a past date', () => {
    expect(ids("*& Export of the parking list, medium file\nREPORT z_parking.\nCALL FUNCTION 'GUI_DOWNLOAD' EXPORTING filename = f TABLES data_tab = lt.\n")).not.toContain('payment-file-creation');
    expect(ids("*& Output of the parking list by mail\nREPORT z_parking.\nCALL FUNCTION 'SO_DOCUMENT_SEND_API1' EXPORTING document_data = ls TABLES receivers = lt.\nCALL FUNCTION 'SSF_FUNCTION_MODULE_NAME' EXPORTING formname = f.\n")).not.toContain('sales-output');
    const owner = STANDARD_LIBRARY.find((e) => e.signs.fields.some(([f]) => f === 'MARD-LFMON'))!;
    expect(ids('*& Current period of the material stock\nREPORT z_period.\nSELECT SINGLE lfmon FROM mard INTO lv WHERE matnr = p_matnr.\n')).not.toContain(owner.id);
  });

  test('two entries for one function of SAP are never named together', () => {
    const code = "*& Exchange rate import: exchange rate maintenance from the bank, Kurse einlesen, Umrechnungskurse\nREPORT z_rates.\nCALL FUNCTION 'BAPI_EXCHRATE_CREATEMULTIPLE' TABLES exchrate_list = lt.\nCALL FUNCTION 'BAPI_EXCHANGERATE_CREATE' EXPORTING exch_rate = ls.\nSELECT * FROM tcurr INTO TABLE lt_r.\n";
    expect(ids(code).filter((i) => i.startsWith('exchange-rate'))).toHaveLength(1);
    const without = STANDARD_LIBRARY.map((e) => ({ ...e, same: undefined }));
    expect(matchStandard(readStandardFacts(code, V), without).matches.map((m) => m.id).filter((i) => i.startsWith('exchange-rate')), 'the pair would both match').toHaveLength(2);
    for (const group of curated.sameFunction) {
      const keys = group.map((id) => STANDARD_LIBRARY.find((e) => e.id === id)?.same);
      expect(keys[0], group.join()).toBeTruthy();
      expect(new Set(keys).size, group.join()).toBe(1);
    }
  });

  test('what a program is named depends on its own signs, and two functions of SAP stay two', () => {
    // A changed order alone is no release of blocked documents; with the words of the task the entry is still there.
    const change = "CALL FUNCTION 'BAPI_SALESORDER_CHANGE' EXPORTING salesdocument = p.\n";
    expect(ids(`*& Change the requested date\nREPORT z_date.\n${change}`)).toEqual([]);
    const weights = STANDARD_LIBRARY.flatMap((e) => e.signs.functions.filter(([f]) => f === 'BAPI_SALESORDER_CHANGE').map(([, w]) => w));
    expect(weights.length).toBeGreaterThan(0);
    expect(new Set(weights)).toEqual(new Set([1]));
    // Retention and destruction of data is not the blocking of a partner; labels and contracts likewise.
    const group = (id: string) => STANDARD_LIBRARY.find((e) => e.id === id)!.same;
    for (const id of ['personal-data-blocking', 'retention-and-blocking', 'goods-receipt-labels', 'label-printing', 'contract-cancellation-renewal', 'service-contract-renewal']) expect(group(id), id).toBeUndefined();
    const ilm = ids("*& Information lifecycle management: destroy data after the retention period\nREPORT z_ilm.\nDATA lo TYPE REF TO cl_ilm_destruction_db_run.\nCALL FUNCTION 'ILM_DESTRUCTION'.\n");
    expect(ilm).not.toContain('personal-data-blocking');
  });

  test('the build keeps grades, left-out entries, sources and the curated weights', () => {
    const entry = (id: string, grade: string, functions: string[]) => ({
      id, area: 'x', grade, task: `Task ${id}.`, does: 'Does it.', name: `Name ${id}`, german: `Aufgabe ${id}`, where: 'In the private edition and the public edition', editions: 'both', check: ['Is it in the Public Edition?'], typicalGaps: ['Not in the private edition'],
      source: 'github.com/SAP/abap-atc-cr-cv-s4hc', evidence: [{ source: 'github.com/SAP/abap-atc-cr-cv-s4hc Apache-2.0', ref: 'FUNC X' }],
      signals: { words: [id], tables: [], fields: ['MARD-LFMON'], functions, transactions: [] },
    });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-lib-'));
    try {
      fs.mkdirSync(path.join(dir, 'scripts/standard-library'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'in.jsonl'), [entry('exchange-rate-import', 'A', ['GUI_DOWNLOAD', 'Z_ONLY']), entry('b-two', 'B', []), entry('c-three', 'C', []), entry('gr-ir-clearing', 'A', [])].map((e) => JSON.stringify(e)).join('\n'));
      execFileSync(process.execPath, [path.join(ROOT, 'scripts/standard-library/build.mjs'), 'in.jsonl', 'none.json'], { cwd: dir });
      const built = JSON.parse(fs.readFileSync(path.join(dir, 'lib/generated/standard-library.json'), 'utf8'));
      expect(built.map((e: { id: string }) => e.id)).toEqual(['b-two', 'exchange-rate-import']);
      expect(built[1]).toMatchObject({ same: 'exchange-rate-import', sources: [{ label: 'SAP/abap-atc-cr-cv-s4hc (Apache-2.0)', ref: 'FUNC X', url: 'https://github.com/SAP/abap-atc-cr-cv-s4hc' }] });
      expect(built[1]).toMatchObject({ where: 'In SAP Cloud ERP Private and SAP Cloud ERP', gaps: ['Not in SAP Cloud ERP Private'], check: ['Is it in SAP Cloud ERP?'] });
      expect(built[1].signs.functions[0]).toEqual(['GUI_DOWNLOAD', 1]);
      expect(built[1].signs.functions[1][1]).toBeGreaterThan(5);
      expect(built[1].signs.fields).toEqual([['MARD-LFMON', 1]]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('the Decide note says where a function is known from', () => {
    const code = "*& Block suppliers for purchasing after 24 months without an order\nREPORT z_supplier_block.\nSELECT * FROM lfa1 INTO TABLE lt WHERE sperm = space.\nUPDATE lfm1 SET sperm = 'X' WHERE lifnr = l.\nUPDATE lfa1 SET sperm = 'X' WHERE lifnr = l.\n";
    const touch = { sentence: '', areas: [], departures: [], gate: { outcome: 'offered', classes: ['A'], signals: [{ cls: 'A', text: 'x', anchors: [] }] } } as unknown as StandardTouch;
    const known = standardNote(touch, null, 'rebuild', standardAnswerOf(code, V))!.functions!.known;
    expect(known.length).toBeGreaterThan(0);
    for (const f of known) {
      expect(f.sources.length).toBeGreaterThan(0);
      expect(new Set(f.sources.map((s) => `${s.label}${s.url}`)).size).toBe(f.sources.length);
    }
    const box = fs.readFileSync(path.join(ROOT, 'components/redesign/StandardNoteBox.tsx'), 'utf8');
    expect(box).toMatch(/Known from:[\s\S]*f\.sources\.map/);
  });
});

test('a reference to data names no class', () => {
  const code = `REPORT zt.
TYPES: BEGIN OF ty_item,
         matnr TYPE matnr,
       END OF ty_item.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_row TYPE i.
    METHODS m IMPORTING ir TYPE REF TO ty_row.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
DATA: lr_item TYPE REF TO ty_item, lr_any TYPE REF TO data, lr_row TYPE REF TO vbap, lr_key TYPE REF TO bukrs.
DATA lo_x TYPE REF TO cl_some_internal.
DATA lo_y TYPE REF TO object.
START-OF-SELECTION.
  lr_item = NEW ty_item( matnr = '1' ).
  CREATE OBJECT lo_y TYPE some_internal.
`;
  const named = (version: string) => titles(code, version).flatMap((t) => /^Use of .*? ([A-Z_]+), which/.exec(t)?.[1] ?? []).sort();
  expect(named(V)).toEqual(['CL_SOME_INTERNAL', 'SOME_INTERNAL']);
  expect(named('3.9.1')).toEqual(['BUKRS', 'CL_SOME_INTERNAL', 'SOME_INTERNAL', 'TY_ITEM', 'TY_ROW', 'VBAP']);
});

test.describe('DELETE on an SAP table without FROM', () => {
  const program = (declared: string, statement = "DELETE bseg WHERE bukrs = '1000'\n    AND belnr = '1'.") => `REPORT zt.\n${declared}\nSTART-OF-SELECTION.\n  ${statement}\n`;

  test('it is a change of the table for every reader, and the finding says how it is written', () => {
    for (const declared of ['', 'TABLES bseg.', 'INCLUDE <icon>.']) {
      const code = program(declared);
      const f = buildAbapEvidence(code, 'ZT.abap', 'private', undefined, V).findings.find((x) => x.kind === 'standard-table-write');
      expect(f, declared).toMatchObject({ objectName: 'BSEG', severity: 'Critical', lineStart: 4 });
      expect(f!.snippet).toMatch(/^DELETE bseg WHERE/);
      expect(f!.technicalDetail).toContain('The statement is written without FROM. ABAP does not accept it like that');
      expect(tablesOfRun(code, V).dependencies).toContainEqual(expect.objectContaining({ table: 'BSEG', access: 'write', line: 4 }));
      expect(buildProcessSkeleton(code, { engineVersion: V }).nodes.some((n) => n.kind === 'write' && n.label === 'BSEG')).toBe(true);
      expect(talkingPoints(code, { engineVersion: V }).map((p) => p.kind)).toContain('past-the-standard');
      const facts = readEngineFacts(code, V);
      expect(facts.graph.databaseWrites.map((w) => w.table)).toEqual(['BSEG']);
      expect(facts.source).toBe(code);
      // The design names the objects the scaffold writes for it.
      expect(rapDeliveredFromSource(code, V)!.variant).toBe('managed-bo');
      expect(rapDeliveredFromSource(code, '3.9.1')!.variant).toBe('custom-entity');
      expect(titles(code, '3.9.1').some((t) => t.includes('BSEG'))).toBe(false);
    }
    // Written with FROM, the finding has nothing to say about it.
    expect(buildAbapEvidence(program('', "DELETE FROM bseg WHERE belnr = '1'."), 'ZT.abap', 'private', undefined, V).findings.find((x) => x.kind === 'standard-table-write')!.technicalDetail).not.toContain('without FROM');
  });

  test('a name the source declares, or may declare elsewhere, stays an internal table', () => {
    for (const declared of [
      'DATA bseg TYPE TABLE OF zbseg.', 'DATA: BEGIN OF bseg OCCURS 0,\n  a TYPE c,\nEND OF bseg.', 'DATA bseg LIKE bseg OCCURS 0 WITH HEADER LINE.', 'INCLUDE zt_top.',
      'CLASS a DEFINITION INHERITING FROM zcl_b.\nENDCLASS.', 'FORM x TABLES bseg STRUCTURE bseg USING a.\nENDFORM.',
    ]) expect(deletesWithoutFrom(program(declared)), declared).toEqual([]);
    expect(deletesWithoutFrom("FUNCTION z.\n*\"  TABLES\n*\"      BSEG STRUCTURE  BSEG\n  DELETE bseg WHERE a = 1.\nENDFUNCTION.\n")).toEqual([]);
    for (const statement of ['DELETE lt_rows WHERE a = 1.', 'DELETE zlog WHERE a = 1.', "WRITE 'DELETE bseg WHERE a'."]) expect(deletesWithoutFrom(program('', statement)), statement).toEqual([]);
  });

  test('FROM is written into its place, and no line moves', () => {
    expect(withFromInDeletes(program('', "DELETE: bseg WHERE a = 1, vbak WHERE vbeln = 'x', lt WHERE a = 1."))).toContain("DELETE: FROM bseg WHERE a = 1, FROM vbak WHERE vbeln = 'x', lt WHERE a = 1.");
    expect(withFromInDeletes(program('', 'DELETE bseg\n    WHERE a = 1.'))).toContain('DELETE FROM bseg\n    WHERE a = 1.');
  });
});

test.describe('a routine that only prints its list', () => {
  const program = (body: string) => `REPORT zlist.
TYPES: BEGIN OF ty_item, matkl TYPE matkl, matnr TYPE matnr, menge TYPE menge_d, END OF ty_item.
DATA: gt_item TYPE STANDARD TABLE OF ty_item, gs_item TYPE ty_item, gv_n TYPE i.
START-OF-SELECTION.
  PERFORM read.
  PERFORM show.
FORM read.
  SELECT matkl matnr menge FROM zitem INTO TABLE gt_item.
ENDFORM.
FORM show.
  LOOP AT gt_item INTO gs_item${body}
  ENDLOOP.
ENDFORM.
`;
  const show = (body: string, version = V) => {
    const source = program(body);
    const facts = readEngineFacts(source, version);
    const logic = buildRapScaffold(planUnits(source, { engineVersion: version }, facts), facts).files.find((f) => /_logic\.clas\.abap$/.test(f.path))!.content;
    const at = logic.indexOf('  METHOD show.');
    return logic.slice(at, logic.indexOf('ENDMETHOD', at));
  };
  const GROUPS = ".\n    AT NEW matkl.\n      WRITE: / 'Group', gs_item-matkl.\n    ENDAT.\n    WRITE: / gs_item-matnr, gs_item-menge.\n    AT END OF matkl.\n      SUM.\n      WRITE: / 'Total', gs_item-menge.\n    ENDAT.";
  const SOME = ' WHERE menge > 0.\n    WRITE: / gs_item-matnr.';

  test('group headings and totals are the engine\'s: no model is asked, and no row is said to be missing', () => {
    expect(show(GROUPS)).toContain('Written by the engine: the original only prints GT_ITEM here.');
    expect(show(GROUPS)).toContain('The rows are the result of the run, and the app shows them');
    expect(show(GROUPS)).not.toMatch(/@cc-fill|@cc-decision/);
    expect(show(GROUPS, '3.9.1')).toContain('@cc-fill');
  });

  test('rows the head of the loop leaves out: the body says that the list is not filtered yet, beside the open decision', () => {
    expect(show(SOME)).not.toContain('@cc-fill');
    expect(show(SOME)).toMatch(/@cc-decision WRITE OF GT_ITEM \(L\d+\): the original lists only some rows/);
    expect(show(SOME)).toContain('The list is not filtered yet');
    // Without a decision above it the engine does not write the body.
    expect(show(" WHERE menge > 0.\n    WRITE: / 'one'.")).toContain('@cc-fill');
    // A later routine may read the last row that fits.
    expect(show(SOME)).toContain('LOOP AT gt_item INTO gs_item WHERE menge > 0.\n    ENDLOOP.');
  });

  test('a condition around a row, a value or a display is not the engine\'s to drop', () => {
    const written = (body: string) => displayBody({
      statements: readStatements(`${body}\n`), isLocal: () => false, declaredAs: () => '', listShape: true,
      isGlobalTable: (n) => n === 'gt_item', isGlobal: (n) => ['gt_item', 'gs_item', 'gv_n'].includes(n),
    });
    const loop = (body: string) => `LOOP AT gt_item INTO gs_item.\n${body}\nENDLOOP.`;
    const row = 'WRITE: / gs_item-matnr.';
    expect(written(loop(row))).not.toBeNull();
    for (const body of [
      loop(`IF gs_item-menge > 0.\n${row}\nENDIF.`), loop(`CASE gs_item-matkl.\nWHEN 'A'.\n${row}\nENDCASE.`), loop(`ON CHANGE OF gs_item-matkl.\n${row}\nENDON.`),
      loop(`CHECK gs_item-menge > 0.\n${row}`), loop(`IF gs_item-menge = 0.\nCONTINUE.\nENDIF.\n${row}`), `IF gv_n > 0.\n${loop(row)}\nENDIF.`,
      `${loop(row)}\nIF gv_n > 0.\nWRITE: / gv_n.\nENDIF.`, `${loop(row)}\nIF gv_n > 0.\nCALL FUNCTION 'REUSE_ALV_GRID_DISPLAY' TABLES t_outtab = gt_item.\nENDIF.`,
    ]) expect(written(body), body).toBeNull();
    expect(written(`${loop(row)}\nIF sy-subrc <> 0.\nWRITE: / 'Nothing found'.\nENDIF.`)).not.toBeNull();
    // In the package: the routine has a region for the model, and the decision stands above it.
    const body = show('.\n    IF gs_item-menge > 0.\n      WRITE: / gs_item-matnr.\n    ELSE.\n      WRITE: / gs_item-matkl.\n    ENDIF.');
    expect(body).toContain('@cc-fill');
    expect(body).toContain('@cc-decision WRITE OF GT_ITEM');
  });

  test('another effect in the loop leaves the routine to the model', () => {
    for (const more of ['UPDATE zfoo SET a = 1.', 'gv_n = gv_n + 1.', 'lcl=>note( gs_item ).']) {
      const source = program(`.\n    AT NEW matkl.\n      ${more}\n    ENDAT.\n    WRITE: / gs_item-matnr.`);
      const facts = readEngineFacts(source, V);
      const text = buildRapScaffold(planUnits(source, { engineVersion: V }, facts), facts).files.map((f) => f.content).join('\n');
      expect(text, more).not.toContain('the original only prints');
    }
  });
});

test('no package is complete and incomplete at once', () => {
  const engine = (over: Partial<EngineLedRecord>) => ({
    path: 'engine-led' as const, fallbackReason: null, basis: [], elapsedMs: null, contextDigest: null,
    engine: {
      status: 'complete', units: 8, written: 7, repaired: 0, failing: [], notWritten: [], empty: [], checks: [], notRun: [], scaffoldFindings: [], sapIds: [],
      callsUsed: 3, budget: 6, rounds: 0, stop: 'done', scaffoldVersion: 28, scaffoldDigest: 'a'.repeat(64), planDigest: 'b'.repeat(64), ...over,
    } as unknown as EngineLedRecord,
  });
  const left = engine({ empty: [{ unitId: 'U-04', title: 'Show', comment: null }] as unknown as EngineLedRecord['empty'] });
  expect(incompleteGenerationOf(left, [])!.line).toBe('Incomplete generation - 1 of 8 units failing');
  expect(howBuiltLines(left).join('\n')).toContain('The generation is **incomplete - 1 of 8 units failing**.');
  expect(howBuiltLines(engine({ written: 8 })).join('\n')).toContain('The generation is **complete**.');
});
