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
