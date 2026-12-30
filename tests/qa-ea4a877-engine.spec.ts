import { expect, test } from '@playwright/test';
import { deriveBusinessRulesFrom } from '../lib/abap/business-rule-set';
import { explainBusinessRules } from '../lib/abap/business-rule-set-explain';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { buildProcessFactsFor } from '../lib/abap/process-facts';
import { buildProcessSkeleton, buildProcessSkeletonFrom } from '../lib/abap/process-skeleton';
import { tablesOfRun } from '../lib/abap/run-reading';
import { callGraph } from '../lib/engine4/calls';
import { readSource } from '../lib/engine4/index';
import { reach } from '../lib/engine4/reach';
import { extractDataCoupling } from '../lib/abap/code-assessment';
import { constantUsesOf } from '../lib/abap/business-rule-set-explain';
import { readKeyUserCandidates } from '../lib/abap/key-user-candidates';
import { readNoResultStates } from '../lib/abap/no-result-states';
import { readReachability } from '../lib/abap/reachability';
import { callsOfRun } from '../lib/abap/run-reading';
import { readStatements } from '../lib/abap/statement-reader';
import { guardBodyOf, normalizeBodyOf, prepareEngineLed } from '../lib/transformation/engine-led';

/** Engine 3.9.0, the readings settled in the full review of ea4a877. Server-free; nothing here measures time. */
const NEW = '3.9.0';
const src = (...lines: string[]) => lines.join('\n');
const report = (...lines: string[]) => src('REPORT zt.', 'START-OF-SELECTION.', ...lines);
const findings = (code: string, version = NEW) => buildAbapEvidence(code, 'ZT.abap', 'private', undefined, version).findings;

test('a chain of macros is read to its end, whatever its length', () => {
  const n = 5000;
  const chain = Array.from({ length: n }, (_, i) => `DEFINE m${i}.\n${i === n - 1 ? 'UPDATE vbak SET a = 1.' : `m${i + 1}.`}\nEND-OF-DEFINITION.`);
  const map = buildProcessSkeleton(report('PERFORM f.', 'FORM f.', 'm0.', 'ENDFORM.').replace('START', `${chain.join('\n')}\nSTART`), { engineVersion: NEW });
  // F has the effect of the last macro: it is a step, no helper folded away.
  expect(map.nodes.some((x) => /^f$/i.test(x.label))).toBe(true);
  const ring = Array.from({ length: n }, (_, i) => `DEFINE r${i}.\nr${(i + 1) % n}.\nEND-OF-DEFINITION.`);
  expect(() => buildProcessSkeleton(report('PERFORM f.', 'FORM f.', 'r0.', 'ENDFORM.').replace('START', `${ring.join('\n')}\nSTART`), { engineVersion: NEW })).not.toThrow();
});

test.describe('a FORM parameter is local to its FORM', () => {
  const tables = (code: string, access: string) => tablesOfRun(code, NEW, { unreachedToo: true }).dependencies.filter((d) => d.access === access).map((d) => `${d.table}@${d.line}`);

  test('it hides neither the value of a dynamic target nor a table changed elsewhere', () => {
    const unrelated = ['FORM unrelated TABLES zlog USING mara TYPE string.', 'MODIFY zlog.', 'ENDFORM.'];
    expect(tables(src('REPORT zt.', "CONSTANTS lc_tab TYPE string VALUE 'MARA'.", 'START-OF-SELECTION.', 'SELECT * FROM (lc_tab) INTO TABLE lt.', ...unrelated), 'read')).toEqual(['MARA@4']);
    expect(tables(report('MODIFY zlog FROM ls_log.', ...unrelated), 'write')).toEqual(['ZLOG@3']);
  });

  test('a name in SQL text is a table even where a variable is called like it', () => {
    expect(tables(report('DATA mara TYPE string.', 'EXEC SQL.', '  SELECT MATNR INTO :X FROM MARA', 'ENDEXEC.'), 'read')).toEqual(['MARA@5']);
  });
});

test('SY-CPROG can be another program: the call can reach the FORM and stays open', () => {
  const edges = (program: string) => {
    const r = readSource(report(`PERFORM foo IN PROGRAM ${program}.`, 'FORM foo.', 'STOP.', 'ENDFORM.'));
    return callGraph(r.statements, r.tree, { chains: true }).edges.map((e) => `${e.how} ${e.to}`);
  };
  expect(edges('sy-cprog')).toEqual(['dynamic null', 'dynamic FORM FOO']);
  expect(edges('sy-repid')).toEqual(['static FORM FOO']);
  const after = (program: string) => { const r = readSource(report(`PERFORM foo IN PROGRAM ${program}.`, "WRITE 'x'.", 'FORM foo.', 'STOP.', 'ENDFORM.')); return reach(r.statements, r.tree).dead.filter(Boolean).length; };
  expect([after('sy-cprog'), after('sy-repid')]).toEqual([0, 1]);
});

test.describe('an arm of a CASE that compares with data', () => {
  const explained = (...body: string[]) => {
    const code = src('REPORT zt.', "CONSTANTS gc_open TYPE c VALUE 'A'.", 'DATA: gs TYPE vbap, gv_a TYPE vbap-abgru, gv_b TYPE vbap-abgru, gv_ok TYPE sy-ucomm.', 'START-OF-SELECTION.', ...body, 'FORM g.', 'UPDATE vbap SET a = 1.', 'ENDFORM.');
    const facts = buildProcessFactsFor(code, NEW);
    const set = deriveBusinessRulesFrom(code, facts, buildProcessSkeletonFrom(facts, { engineVersion: NEW }), NEW);
    const { rules } = explainBusinessRules(code, set, facts, NEW);
    expect(rules).toHaveLength(set.rules.length);
    return set.rules.map((rule, i) => ({ rule, said: rules[i].protects.text })).filter((r) => !/VALUE/.test(r.rule.label));
  };
  const read = (...body: string[]) => explained(...body).map((r) => r.rule);

  test('is the rule the same IF is', () => {
    const [rule] = read('CASE gs-abgru.', 'WHEN gv_a OR gv_b.', 'PERFORM g.', 'ENDCASE.');
    expect(rule.label).toBe('gs-abgru = gv_a OR gs-abgru = gv_b');
    expect(rule.parameters.map((p) => [p.subject, p.values, p.lineStart])).toEqual([['gs-abgru', [], 6]]);
  });

  test('ends the flow where its arm does', () => {
    expect(read('CASE gs-abgru.', 'WHEN gv_a.', "MESSAGE e001(zx).", 'ENDCASE.')[0].type).toBe('control');
  });

  test('does not say that every other case stops where another arm goes on', () => {
    const said = (...more: string[]) => explained('CASE gs-abgru.', 'WHEN gv_a.', 'PERFORM g.', ...more, 'WHEN OTHERS.', 'MESSAGE e001(zx).', 'ENDCASE.').map((r) => r.said);
    const two = said('WHEN gv_b.', 'PERFORM g.');
    expect(two).toHaveLength(2);
    for (const text of two) expect(text).toMatch(/^It gives cases where .+ their own handling\.$/);
    expect(said()[0]).toMatch(/every other case stops here/);
  });

  test('a fixed value keeps its own reading; a return code and a button stay out', () => {
    expect(read('CASE gs-abgru.', 'WHEN gc_open OR gv_a.', 'PERFORM g.', 'ENDCASE.').map((r) => r.label)).toEqual(["CASE gs-abgru: 'A'"]);
    expect(read('CASE sy-subrc.', 'WHEN gv_a.', 'PERFORM g.', 'ENDCASE.', 'CASE gv_ok.', 'WHEN gv_b.', 'PERFORM g.', 'ENDCASE.')).toEqual([]);
  });
});

test.describe('schemas of native SQL', () => {
  const sql = (...lines: string[]) => ['EXEC SQL.', ...lines, 'ENDEXEC.'];
  const accesses = (code: string) => findings(code).filter((f) => /^Direct /.test(f.title)).map((f) => `${f.title} @${f.lineStart}`);

  test('a Z table in a foreign schema is a table of that schema', () => {
    const hits = findings(report(...sql('UPDATE DWH.ZORDERS SET A = 1')));
    const write = hits.find((f) => f.objectName === 'ZORDERS')!;
    expect(write.title).toBe('Direct Write to Table ZORDERS of Database Schema DWH');
    // A SQL comment names no schema.
    expect(findings(report(...sql('UPDATE ZORDERS SET A = 1 -- FROM DWH.ZORDERS'))).map((f) => f.title).join()).not.toContain('Schema DWH');
    expect(write.technicalDetail).toContain('no custom table of the ABAP dictionary');
    // In a schema of SAP's own it is the customer's table.
    expect(accesses(report(...sql('UPDATE SAPHANADB.ZORDERS SET A = 1')))).toEqual(['Direct Write to Custom Table ZORDERS @4']);
  });

  test('two tables of one name keep their schemas, also in one statement; ABAP SQL has none', () => {
    expect(accesses(report(
      ...sql('SELECT A INTO :X FROM SCHEMA_A.ITEM'), ...sql('SELECT A INTO :X FROM SCHEMA_B.ITEM'),
      ...sql('INSERT INTO DWH.ZCOPY SELECT * FROM ZCOPY'), 'SELECT * FROM zcopy INTO TABLE lt.',
    ))).toEqual([
      'Direct Read from Table ITEM of Database Schema SCHEMA_A @4', 'Direct Read from Table ITEM of Database Schema SCHEMA_B @7',
      'Direct Write to Table ZCOPY of Database Schema DWH @10', 'Direct Read from Custom Table ZCOPY @10', 'Direct Read from Custom Table ZCOPY @12',
    ]);
  });
});

test('a method chain of any length is resolved link by link', () => {
  const edges = (call: string) => {
    const r = readSource(src(
      'REPORT zt.', 'CLASS lcl DEFINITION.', 'PUBLIC SECTION.', 'METHODS m RETURNING VALUE(r) TYPE REF TO lcl.', 'DATA d TYPE REF TO lcl.', 'ENDCLASS.',
      'CLASS lcl IMPLEMENTATION.', 'METHOD m.', 'ENDMETHOD.', 'ENDCLASS.', 'START-OF-SELECTION.', 'DATA o TYPE REF TO lcl.', call,
    ));
    return callGraph(r.statements, r.tree, { chains: true }).edges.filter((e) => e.to === 'METHOD LCL=>M').length;
  };
  expect(edges(`o->m( )${'->m( )'.repeat(20_000)}.`)).toBe(20_001);
  expect(edges(`o${'->d'.repeat(20_000)}->m( ).`)).toBe(1);
  expect(edges('o->m( )->d->m( )->m( ).')).toBe(3);
});

test('a FORM that ends in STOP ends its callers, through any number of FORMs', () => {
  const dead = (n: number, last: string) => {
    const r = readSource(report('PERFORM f0.', "WRITE 'x'.", ...Array.from({ length: n }, (_, i) => `FORM f${i}.\n${i === n - 1 ? last : `PERFORM f${i + 1}.`}\nENDFORM.`)));
    return reach(r.statements, r.tree).dead.flatMap((d, i) => (d ? [r.statements[i].start.row] : []));
  };
  for (const n of [2, 9, 12, 3000]) expect(dead(n, 'STOP.'), String(n)).toEqual([4]);
  expect(dead(12, 'CHECK lv = 1.\nSTOP.')).toEqual([]);
  // A ring that only performs itself is not said to end.
  expect(dead(3, 'PERFORM f0.')).toEqual([]);
});

test.describe('FOR ALL ENTRIES: which IF guards the read', () => {
  const FAE = 'SELECT matnr FROM mara INTO TABLE lt_m FOR ALL ENTRIES IN lt WHERE matnr = lt-matnr.';
  const risks = (...body: string[]) => findings(report(...body)).filter((f) => /^FOR ALL ENTRIES/.test(f.title)).length;

  test('one that lets the empty table through does not', () => {
    for (const open of [
      ['IF lt IS NOT INITIAL.', 'SORT lt.', 'ENDIF.', FAE],
      ['IF lt[] IS NOT INITIAL AND lv = 1.', 'PERFORM p.', 'ENDIF.', FAE],
      ['IF lines( lt ) > 0.', FAE, 'ENDIF.', FAE],
      ['IF lt IS INITIAL.', "WRITE 'none'.", 'ELSE.', 'SORT lt.', 'ENDIF.', FAE],
      ['IF lt IS INITIAL.', "MESSAGE 'none' TYPE 'S'.", 'ENDIF.', FAE],
      ['SELECT matnr FROM marc INTO TABLE lt.', 'IF sy-subrc = 0.', 'SORT lt.', 'ENDIF.', FAE],
      [FAE, 'IF sy-subrc <> 0.', 'RETURN.', 'ENDIF.'],
    ]) expect(risks(...open), open.join(' ')).toBe(1);
  });

  test('one that may keep it away, in any way, does', () => {
    for (const guarded of [
      ['IF lt IS INITIAL.', 'RETURN.', 'ENDIF.', FAE],
      ['IF lt IS INITIAL.', "MESSAGE 'none' TYPE 'E'.", 'ENDIF.', FAE],
      ['IF lt IS INITIAL.', "MESSAGE 'none' TYPE 'S' DISPLAY LIKE 'E'.", 'PERFORM leave.', 'ENDIF.', FAE],
      ['IF lt IS INITIAL.', 'APPEND ls TO lt.', 'ENDIF.', FAE],
      ['IF lt IS INITIAL.', 'lt = VALUE #( ( ) ).', 'ENDIF.', FAE],
      ['IF lt IS NOT INITIAL.', "lv_ok = 'X'.", 'ENDIF.', "IF lv_ok = 'X'.", FAE, 'ENDIF.'],
      ['IF lt IS NOT INITIAL.', "lv_ok = 'X'.", 'ENDIF.', "CHECK lv_ok = 'X'.", FAE],
      ['IF lt IS NOT INITIAL.', 'SORT lt.', 'ELSE.', 'EXIT.', 'ENDIF.', FAE],
      ['IF lv = 1 OR lt IS INITIAL.', 'RETURN.', 'ENDIF.', FAE],
      ['IF sy-subrc = 0 AND lt IS INITIAL.', 'RETURN.', 'ENDIF.', FAE],
      ['IF NOT ( lv = 1 AND lt IS NOT INITIAL AND lx = 1 ).', 'RETURN.', 'ENDIF.', FAE],
      ['SELECT matnr FROM marc INTO TABLE lt.', 'IF sy-subrc = 0.', 'SORT lt.', 'ENDIF.', 'IF sy-subrc <> 0.', 'RETURN.', 'ENDIF.', FAE],
    ]) expect(risks(...guarded), guarded.join(' ')).toBe(0);
  });

  test('a lock on the document keeps the finding on its items away: what a lock object covers is not in the source', () => {
    const items = ["CALL FUNCTION 'ENQUEUE_EVVBAKE'.", 'SELECT SINGLE * FROM vbap INTO ls WHERE vbeln = lv.', "UPDATE vbap SET abgru = 'X' WHERE vbeln = lv."];
    expect(findings(report(...items)).filter((f) => /without a lock/.test(f.title))).toEqual([]);
    expect(findings(report(...items.slice(1))).filter((f) => /without a lock/.test(f.title))).toHaveLength(1);
  });
});

test.describe('several statements on one line', () => {
  test('each is reached or not by itself: tables, calls and findings', () => {
    const code = report('IF 1 = 2. SELECT * FROM mara INTO TABLE gt. ENDIF.', "IF 1 = 2. UPDATE vbak SET a = 1. CALL FUNCTION 'Z_A'. ENDIF. CALL FUNCTION 'Z_B'. UPDATE vbap SET a = 1.");
    expect(tablesOfRun(code, NEW).dependencies.map((d) => d.table)).toEqual(['VBAP']);
    expect(callsOfRun(code, NEW).functionModules.map((f) => f.name)).toEqual(['Z_B']);
    const marked = (table: string) => findings(code).filter((f) => f.objectName === table).map((f) => !!f.unreachable);
    expect([marked('MARA'), marked('VBAK'), marked('VBAP')]).toEqual([[true], [true], [false]]);
    // The same statement twice, one of them reached: the line reads as reached.
    expect(tablesOfRun(report('IF 1 = 2. UPDATE vbak SET a = 1. ENDIF. UPDATE vbak SET a = 1.'), NEW).dependencies.length).toBeGreaterThan(0);
  });

  test('a WHERE rule is told from its own statement', () => {
    const code = src('REPORT zt.', 'DATA gt TYPE TABLE OF vbak.', 'START-OF-SELECTION.', "SELECT * FROM vbak INTO TABLE gt WHERE auart = 'ZOR'. DELETE FROM zlog WHERE vkorg = '1000'.");
    const facts = buildProcessFactsFor(code, NEW);
    const said = explainBusinessRules(code, deriveBusinessRulesFrom(code, facts, buildProcessSkeletonFrom(facts, { engineVersion: NEW }), NEW), facts, NEW).rules.map((r) => r.protects.text);
    expect(said).toEqual([expect.stringMatching(/^The program reads only records/), expect.stringMatching(/^The program deletes only records/)]);
  });
});

test('PERFORM IN PROGRAM (name): the own program, another one, or one the source does not show', () => {
  const titles = (...lines: string[]) => findings(src('REPORT zt.', 'DATA lv TYPE program.', 'START-OF-SELECTION.', ...lines, 'FORM foo.', 'CLEAR lv.', 'ENDFORM.')).map((f) => f.title).filter((t) => t.startsWith('Subroutine'));
  expect(titles("lv = 'ZT'.", 'PERFORM foo IN PROGRAM (lv).')).toEqual([]);
  expect(titles("lv = 'ZOTHER'.", 'PERFORM foo IN PROGRAM (lv).')).toEqual(['Subroutine of another program (PERFORM … IN PROGRAM)']);
  for (const p of ['(lv)', '(sy-cprog)', 'sy-cprog']) expect(titles(`PERFORM foo IN PROGRAM ${p}.`), p).toEqual(['Subroutine of a program named at run time (PERFORM … IN PROGRAM)']);
});

test('a FORM only a macro names is reached where the macro is used', () => {
  const routines = (use: string, ...defs: string[]) => readReachability(src('REPORT zt.', 'DEFINE m.', '  PERFORM f.', 'END-OF-DEFINITION.', ...defs, 'START-OF-SELECTION.', use, 'FORM f.', 'UPDATE vbak SET a = 1.', 'ENDFORM.')).routines.map((r) => r.name);
  expect(routines('SELECT * FROM mara INTO TABLE gt.')).toEqual(['F']);
  expect(routines('m.')).toEqual([]);
  expect(routines('n.', 'DEFINE n.', '  m.', 'END-OF-DEFINITION.')).toEqual([]);
  expect(routines('SELECT * FROM mara INTO TABLE gt.', 'DEFINE n.', '  m.', 'END-OF-DEFINITION.')).toEqual(['F']);
  expect(routines('IF 1 = 2. m. ENDIF.')).toEqual(['F']);
  // A pool of FORMs: another program may perform what nothing here uses.
  expect(readReachability(src('DEFINE m.', '  PERFORM f.', 'END-OF-DEFINITION.', 'FORM f.', 'UPDATE vbak SET a = 1.', 'ENDFORM.')).routines).toEqual([]);
});

test('a constant in a range comparison chooses the data; it is not the value the data has', () => {
  const use = (op: string) => constantUsesOf(readStatements(src('REPORT zt.', "CONSTANTS gc TYPE i VALUE 5.", 'START-OF-SELECTION.', `SELECT * FROM vbap INTO TABLE gt WHERE netwr ${op} gc.`)), 'gc', 2, { reached: () => true, changes: new Set() }).map((u) => u.kind);
  expect(['=', 'EQ', '>=', '<=', '<>'].map((op) => use(op)[0])).toEqual(['filter', 'filter', 'selects', 'selects', 'selects']);
});

test('a constant set in a block is said of the line, not of every case', () => {
  const code = src('REPORT zt.', "CONSTANTS gc_open TYPE c VALUE 'A'.", 'DATA: gv_state TYPE c, gv_x TYPE c.', 'START-OF-SELECTION.', 'LOOP AT gt INTO gs.', 'gv_state = gc_open.', 'ENDLOOP.', 'WRITE gv_state.');
  const facts = buildProcessFactsFor(code, NEW);
  const examples = explainBusinessRules(code, deriveBusinessRulesFrom(code, facts, buildProcessSkeletonFrom(facts, { engineVersion: NEW }), NEW), facts, NEW).rules.map((r) => r.example?.text ?? '');
  expect(examples.filter((t) => /^Where line 6 runs, /.test(t))).toHaveLength(1);
  expect(examples.join(' ')).not.toContain('whatever the case');
});

test('a table of a foreign schema and SAP\'s table of the same name are weighed apart', () => {
  const entry = (...lines: string[]) => { const e = extractDataCoupling(report(...lines), NEW)[0]; return [e.accessType, e.isStandard, e.isCustom, e.riskLevel]; };
  const foreign = (sql: string) => ['EXEC SQL.', sql, 'ENDEXEC.'];
  expect(entry(...foreign('SELECT a FROM dwh.bkpf'), 'UPDATE bkpf SET a = 1.')).toEqual(['Read/Write', true, false, 'High']);
  expect(entry(...foreign('UPDATE dwh.bkpf SET a = 1'))).toEqual(['Write', false, false, 'Medium']);
  expect(entry(...foreign('UPDATE dwh.bkpf SET a = 1'), 'SELECT * FROM bkpf INTO TABLE gt.')).toEqual(['Read/Write', true, false, 'Medium']);
  expect(entry(...foreign('SELECT a FROM dwh.zorders'))).toEqual(['Read', false, false, 'Low']);
});

test('key user: an attribute is no call, and a method of an exception class is one', () => {
  const blockers = (line: string) => {
    const code = src('REPORT zt.', 'DATA: lo TYPE REF TO zcl_ext, lx TYPE REF TO zcx_err, gt TYPE TABLE OF vbak, gs TYPE vbak.', 'START-OF-SELECTION.', 'SELECT * FROM vbak INTO TABLE gt.', 'LOOP AT gt INTO gs.', line, 'WRITE gs-vbeln.', 'ENDLOOP.');
    return readKeyUserCandidates({ code, fileName: 'zt.abap', findings: [], coverageGaps: [], engineVersion: NEW } as unknown as Parameters<typeof readKeyUserCandidates>[0]);
  };
  const logic = (line: string) => JSON.stringify(blockers(line)).includes('logic-not-in-source');
  for (const line of ['WRITE lo->value.', 'gs-vbeln = lx->get_text( ).', 'RAISE EXCEPTION NEW zcx_err( ).', 'WRITE zcx_err=>text_id.']) expect(logic(line), line).toBe(false);
  for (const line of ['lo->run( ).', 'CALL METHOD lo->run.', 'CALL METHOD lo->run EXPORTING iv = gs.', 'zcx_err=>run( ).', 'CREATE_ERR = NEW zcx_err( ).', 'CALL METHOD zcx_err=>run.', 'lx->write_log( ).']) expect(logic(line), line).toBe(true);
});

test('sy-subrc IS INITIAL is read as sy-subrc = 0', () => {
  const kinds = (...lines: string[]) => readNoResultStates(report('SELECT SINGLE * FROM vbak INTO gs.', ...lines), NEW).map((s) => s.kind);
  expect(kinds('CHECK sy-subrc IS INITIAL.')).toEqual(['no-candidate']);
  expect(kinds('CHECK sy-subrc IS NOT INITIAL.')).toEqual([]);
  expect(kinds('IF sy-subrc IS NOT INITIAL.', 'RETURN.', 'ENDIF.')).toEqual(['no-candidate']);
  expect(kinds('IF sy-subrc IS INITIAL.', 'RETURN.', 'ENDIF.')).toEqual([]);
  expect(kinds('CHECK gt IS NOT INITIAL.')).toEqual(['no-candidate']);
});

test.describe('RAP: what a generated body stands for', () => {
  const prepared = (source: string) => { const p = prepareEngineLed({ source, track: 'rap', program: null, decisions: [], contextText: 'x' }); if (!p.ok) throw new Error(p.reason); return p; };

  test('one call for several effects is an open decision at its place, never a refusal', () => {
    const p = prepared(src('REPORT zt.', 'PARAMETERS p_a TYPE c LENGTH 1.', 'START-OF-SELECTION.', 'PERFORM run.', 'FORM run.', "CALL FUNCTION 'Z_POST' EXPORTING iv_a = '1'.", "CALL FUNCTION 'Z_POST' EXPORTING iv_a = '2'.", "CALL FUNCTION 'Z_POST' EXPORTING iv_a = '3'.", 'ENDFORM.'));
    const region = Object.entries(p.scaffold.rap!.regions).find(([, r]) => r.checklist?.length === 3)![0];
    const call = (n: number) => `mo_access->call_z_post( iv_a = '${n}' ).`;
    const said = (body: string) => normalizeBodyOf(p)(region, body).split('\n').filter((l) => l.includes('@cc-decision') && l.includes('check that every place'));
    expect(said(call(1))).toEqual(['" @cc-decision L6 call_z_post: the original does this at 3 places (L6, L7, L8), this method calls it once - check that every place is covered.']);
    expect(said([1, 2, 3].map(call).join('\n'))).toEqual([]);
    expect(said(`" @cc-omitted L7 the second one is not wanted any more\n${call(1)}\n${call(3)}`)).toEqual([]);
    const once = normalizeBodyOf(p)(region, call(1));
    expect(normalizeBodyOf(p)(region, once)).toBe(once);
    expect(guardBodyOf(p)(region, once, []) ?? '').not.toContain('neither does nor marks');
    // A file is opened, written and closed in one call of its method: nothing is merged there.
    const f = prepared(src('REPORT zt.', 'PARAMETERS p_file TYPE string.', 'START-OF-SELECTION.', 'PERFORM run.', 'FORM run.', 'OPEN DATASET p_file FOR OUTPUT IN TEXT MODE ENCODING UTF-8.', "TRANSFER 'A' TO p_file.", 'CLOSE DATASET p_file.', 'ENDFORM.'));
    const [file, contract] = Object.entries(f.scaffold.rap!.regions).find(([, r]) => (r.checklist?.length ?? 0) >= 2)!;
    const write = `mo_access->${contract.checklist![0].method}( it_lines = VALUE #( ( \`A\` ) ) ).`;
    expect(normalizeBodyOf(f)(file, write)).not.toContain('@cc-decision');
    // The sentence accounts for nothing: without the call it goes, and the effects are missing again.
    expect(guardBodyOf(p)(region, normalizeBodyOf(p)(region, once.replace(call(1), "p_a = 'X'.")), [])).toContain('neither does nor marks');
  });

  test('a value read from the session before the run stores it stays a decision, whatever routine it is in', () => {
    const logic = (first: string, second: string) => prepared(src('REPORT zt.', 'DATA: gv_a TYPE c LENGTH 4, gv_b TYPE c LENGTH 4.', 'START-OF-SELECTION.', `PERFORM ${first}.`, `PERFORM ${second}.`,
      'FORM keep.', "EXPORT gv_x = gv_a TO MEMORY ID 'X'.", 'ENDFORM.', 'FORM take.', "IMPORT gv_x = gv_b FROM MEMORY ID 'X'.", 'ENDFORM.')).scaffold.files.find((f) => f.path.endsWith('_logic.clas.abap'))!.content;
    expect(logic('keep', 'take')).toContain('mem_gv_x');
    const other = logic('take', 'keep');
    expect(other).not.toContain('mem_gv_x');
    expect(other).toMatch(/@cc-decision IMPORT GV_X FROM MEMORY ID 'X' \(L\d+\): the value was left by another program/);
  });
});
