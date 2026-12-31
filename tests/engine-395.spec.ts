import { test, expect } from '@playwright/test';
import { deriveBusinessRules } from '../lib/abap/business-rule-set';
import { explainBusinessRules } from '../lib/abap/business-rule-set-explain';
import { buildProcessFactsFor } from '../lib/abap/process-facts';
import { buildProcessSkeleton } from '../lib/abap/process-skeleton';
import { plainLabels } from '../lib/abap/plain-language';
import { engineReads395Apply } from '../lib/abap/engine-reads-395-gate';
import { engineCasesOfFacts } from '../lib/engine-case-provenance';
import { abapCheck } from '../lib/transformation/abap-check';
import { worksOutOnly } from '../lib/transformation/abap-engine-cases';
import { prepareEngineLed, type EngineLedPrepared } from '../lib/transformation/engine-led';
import { missingPoints } from '../lib/transformation/fill-coverage';
import { lastRowNote, lastRowsOfLists } from '../lib/transformation/last-row';
import { readEngineFacts } from '../lib/transformation/unit-plan';

/**
 * Engine 3.9.5: a step is named by what its routine does, a read and its answer are one rule, three more kinds of limit,
 * boundary cases that call a method, and the last row a folded list leaves. Every change has a source that reads
 * differently under 3.9.4, and 3.9.4 keeps its reading.
 */

const NEW = '3.9.5';
const OLD = '3.9.4';
const report = (body: string, forms = '', data = '') => `REPORT zsd_probe.
TABLES: vbak, kna1.
DATA: gt_o TYPE STANDARD TABLE OF vbak WITH HEADER LINE,
      gs_o TYPE vbak,
      gv_rate TYPE p LENGTH 5 DECIMALS 2,
      gv_color TYPE c LENGTH 1,
      gv_days TYPE i.
${data}
START-OF-SELECTION.
${body}
${forms}`;
const rulesAt = (source: string, version: string) => deriveBusinessRules(source, version).rules;
const quotes = (source: string, version: string) => rulesAt(source, version).map((r) => `${r.id} ${r.parameters.map((p) => `${p.origin}|${p.subject}|${p.operator}|${p.values.join(',')}`).join(' & ')}`);
const labelsAt = (source: string, version: string) => {
  const skeleton = buildProcessSkeleton(source, { engineVersion: version });
  return [...plainLabels(skeleton, source, { engineVersion: version }).nodes.values()];
};

test('the gate opens at 3.9.5 only', () => {
  expect([OLD, null, '3.9.5', 'v3.9.5', '4.0.0'].map((v) => engineReads395Apply(v))).toEqual([false, false, true, true, true]);
});

test.describe('names', () => {
  const FOLLOW = report('  PERFORM submit_followup.', `FORM submit_followup.
  " nightly archive of the works council
  SUBMIT zsd_next AND RETURN.
  CALL FUNCTION 'Z_SD_AFTER' STARTING NEW TASK 'T1'.
ENDFORM.`);
  test('a routine that starts a report and a parallel task says so, and never quotes a comment', () => {
    expect(labelsAt(FOLLOW, OLD).join('\n')).toContain('Run a step the code does not describe');
    const now = labelsAt(FOLLOW, NEW).join('\n');
    expect(now).not.toContain('Run a step the code does not describe');
    expect(now).not.toMatch(/works council|archive/i);
    expect(now.split('\n').pop()).toBe('Start the report “Next”');
  });
});

test('a class or a program in a namespace is not called SAP’s', () => {
  const said = labelsAt(report('  PERFORM run.', 'FORM run.\n  /acme/cl_helper=>x1( ).\n  cl_helper=>x1( ).\n  PERFORM go IN PROGRAM /acme/prog.\n  PERFORM go IN PROGRAM saplcoko.\nENDFORM.'), NEW).join('\n');
  expect(said).toContain('Run a routine of a class outside this program');
  expect(said).toContain('Run a routine of a standard SAP class');
  expect(said).toContain('Run a routine of another program');
  expect(said).toContain('Run a routine of a standard SAP program');
});

test.describe('rules', () => {
  const READ = report(`  SELECT SINGLE * FROM zsd_ctl INTO gs_ctl WHERE kunnr = vbak-kunnr AND zzart = 'A'.
  IF sy-subrc <> 0.
    MESSAGE 'Customer is not in the list' TYPE 'E'.
  ENDIF.`);
  test('a read and the question on its answer are one rule, explained with its consequence', () => {
    const old = rulesAt(READ, OLD);
    const now = rulesAt(READ, NEW);
    expect(old.length).toBe(2);
    expect(now.length).toBe(1);
    expect(now[0].id).toBe(old[0].id);
    const said = explainBusinessRules(READ, deriveBusinessRules(READ, NEW), buildProcessFactsFor(READ, NEW), NEW);
    expect(JSON.stringify(said)).toMatch(/reads only records where the type is A[^"]*for them the program stops here/);
  });

  test('a question that does not stand right behind its read stays a rule of its own', () => {
    const apart = READ.replace('  IF sy-subrc <> 0.', '  gv_days = 5.\n  PERFORM other.\n  IF sy-subrc <> 0.') + '\nFORM other.\n  gv_days = 6.\nENDFORM.';
    expect(rulesAt(apart, NEW).filter((r) => r.parameters.some((p) => p.origin === 'where') && r.parameters.length > 1)).toEqual([]);
    expect(rulesAt(apart, NEW).length).toBe(rulesAt(apart, OLD).length);
  });

  test('a rule about several reads does not take the answer of one of them', () => {
    const several = report(`  SELECT SINGLE * FROM zsd_ctl INTO gs_ctl WHERE zzart = 'A'.
  gv_days = 5.
  SELECT SINGLE * FROM zsd_log INTO gs_log WHERE zzart = 'A'.
  IF sy-subrc <> 0.
    MESSAGE 'No log' TYPE 'E'.
  ENDIF.`);
    expect(quotes(several, NEW)).toEqual(quotes(several, OLD));
  });

  for (const [what, source, line] of [
    ['a row asked for in a table of the run', report("  IF line_exists( gt_o[ vbeln = gs_o-vbeln ] ).\n    MESSAGE 'Return' TYPE 'E'.\n  ENDIF."), 'line_exists'],
    ['a lock somebody else holds', report("  CALL FUNCTION 'ENQUEUE_EVVBAKE' EXPORTING vbeln = gs_o-vbeln EXCEPTIONS foreign_lock = 1 OTHERS = 2.\n  IF sy-subrc = 1.\n    MESSAGE 'Order is locked' TYPE 'E'.\n  ENDIF."), 'sy-subrc = 1'],
    ['a cap written as nmin', report('  gv_rate = nmin( val1 = gv_days val2 = 30 ).'), 'nmin'],
  ] as const) {
    test(`${what} is a rule`, () => {
      const at = source.split('\n').findIndex((l) => l.includes(line)) + 1;
      const has = (v: string) => rulesAt(source, v).some((r) => r.parameters.some((p) => at >= p.lineStart && at <= p.lineEnd));
      expect(has(OLD)).toBe(false);
      expect(has(NEW)).toBe(true);
    });
  }

  test('a CASE that only chooses a colour is no business rule; one that decides stays', () => {
    const color = report("  CASE gv_color.\n    WHEN 'A'.\n      FORMAT COLOR 5.\n    WHEN 'B'.\n      FORMAT COLOR 6.\n  ENDCASE.");
    const decides = color.replace('FORMAT COLOR 6', 'gv_days = 60');
    expect(rulesAt(color, OLD).length).toBeGreaterThan(0);
    expect(rulesAt(color, NEW)).toEqual([]);
    expect(rulesAt(decides, NEW).length).toBeGreaterThan(0);
  });
});

const JUDGE = `REPORT zmm_judge.
CONSTANTS gc_limit TYPE p LENGTH 8 DECIMALS 2 VALUE '10.00'.
DATA: gv_gap TYPE bseg-dmbtr,
      gv_kind TYPE c LENGTH 1.
CLASS lcl_judge DEFINITION.
  PUBLIC SECTION.
    METHODS judge IMPORTING iv_gap TYPE bseg-dmbtr RETURNING VALUE(rv_state) TYPE char1.
    METHODS rank IMPORTING iv_days TYPE i RETURNING VALUE(rv_rank) TYPE char1.
    METHODS stamp IMPORTING iv_days TYPE i RETURNING VALUE(rv_mark) TYPE char1.
ENDCLASS.
CLASS lcl_judge IMPLEMENTATION.
  METHOD judge.
    rv_state = COND #( WHEN abs( iv_gap ) <= gc_limit THEN 'P' ELSE 'E' ).
  ENDMETHOD.
  METHOD rank.
    rv_rank = COND #( WHEN iv_days > 30 THEN 'L' ELSE 'S' ).
  ENDMETHOD.
  METHOD stamp.
    rv_mark = COND #( WHEN iv_days > 60 THEN 'L' ELSE gv_kind ).
  ENDMETHOD.
ENDCLASS.
DATA go_judge TYPE REF TO lcl_judge.
START-OF-SELECTION.
  CREATE OBJECT go_judge.
  gv_kind = go_judge->judge( gv_gap ).
  gv_kind = go_judge->rank( 5 ).
  gv_kind = go_judge->stamp( 5 ).
  UPDATE zmm_state SET state = gv_kind WHERE id = '1'.
`;
const prepared = (source: string, version: string): EngineLedPrepared => {
  const p = prepareEngineLed({ source, track: 'rap', program: null, decisions: [], contextText: '', project: { activeRunId: 'r', analyzerVersion: version } });
  if (!p.ok) throw new Error(p.reason);
  return p;
};
const testsOf = (p: EngineLedPrepared) => p.scaffold.files.find((f) => f.path.endsWith('testclasses.abap'))!.content;
/** The generated test method whose comment quotes `text`. */
const methodAbout = (p: EngineLedPrepared, text: string) => testsOf(p).split(/\n(?= {2}METHOD )/).find((m) => m.includes(text))!;

test.describe('boundary cases that call the method', () => {
  test('a method that only works out its value is called with the values on both sides of the limit', () => {
    const old = prepared(JUDGE, OLD);
    const now = prepared(JUDGE, NEW);
    expect(methodAbout(old, 'iv_days > 30')).toContain('cl_abap_unit_assert=>skip(');
    const rank = methodAbout(now, 'iv_days > 30');
    expect(rank).not.toContain('=>skip(');
    for (const [value, gives] of [['30', 'S'], ['31', 'L']]) expect(rank).toMatch(new RegExp(`iv_days = CONV #\\( '?${value}'? \\) \\)\\.\\s+DATA\\((\\w+)_exp\\) = \\1\\.\\s+\\1_exp = '${gives}'\\.\\s+cl_abap_unit_assert=>assert_equals\\( act = \\1 exp = \\1_exp`));
    // A body nobody has written yet fails the test; it does not pass it.
    expect(rank).toMatch(/CATCH \w+nofill\.\s+cl_abap_unit_assert=>fail\(/);
  });

  test('an amount is asked with its negative as well', () => {
    const judge = methodAbout(prepared(JUDGE, NEW), 'abs( iv_gap ) <= gc_limit');
    expect(judge).toContain("iv_gap = CONV #( '10.01' )");
    expect(judge).toContain("iv_gap = CONV #( '-10.01' )");
  });

  test('a method that reads an attribute keeps its skip', () => {
    expect(methodAbout(prepared(JUDGE, NEW), 'iv_days > 60')).toContain('cl_abap_unit_assert=>skip(');
  });

  test('the generated ABAP has no finding of its own', () => {
    const mine = (v: string) => { const c = abapCheck(prepared(JUDGE, v).scaffold.files); if (!c.ran) throw new Error(c.reason); return c.findings.filter((f) => f.path.includes('_logic')); };
    expect(mine(NEW)).toEqual(mine(OLD));
  });

  test('what counts as working out a value', () => {
    const known = new Set(['rv', 'iv_a', 'gc_max']);
    expect(worksOutOnly("rv = COND #( WHEN iv_a > gc_max THEN 'A' ELSE 'B' ).", 'rv', known)).toBe(true);
    for (const s of ["rv = COND #( WHEN gv_x > 1 THEN 'A' ).", "rv = COND #( WHEN sy-datum > iv_a THEN 'A' ).", 'rv = lo->get( iv_a ).', 'rv = gt_x[ 1 ].', 'rv = other( iv_a ).', 'rv = rv + iv_a.', 'gv_y = iv_a.']) expect(worksOutOnly(s, 'rv', known), s).toBe(false);
  });

  test('older engines hand no result to their cases', () => {
    const cases = (v: string) => JSON.stringify(engineCasesOfFacts(readEngineFacts(JUDGE, v)));
    expect(cases(OLD)).not.toContain('"result"');
    expect(cases(NEW)).toContain('"result"');
  });
});

const TAIL = `REPORT zsd_list_tail.
DATA: gt_item TYPE STANDARD TABLE OF vbak WITH DEFAULT KEY,
      gs_item TYPE vbak,
      gv_last TYPE vbak-vbeln,
      gv_sum  TYPE vbak-netwr.
PARAMETERS p_kunnr TYPE vbak-kunnr.
START-OF-SELECTION.
  PERFORM read_items.
  PERFORM close_run.
FORM read_items.
  SELECT * FROM vbak INTO TABLE gt_item WHERE kunnr = p_kunnr.
ENDFORM.
FORM close_run.
  IF gv_sum > 1000.
    gv_sum = gv_sum - 10.
  ENDIF.
  PERFORM print_items.
  gv_last = gs_item-vbeln.
  UPDATE zsd_run SET vbeln = gv_last WHERE kunnr = p_kunnr.
ENDFORM.
FORM print_items.
  LOOP AT gt_item INTO gs_item.
    WRITE: / gs_item-vbeln, gs_item-netwr.
  ENDLOOP.
ENDFORM.
`;
test.describe('the last row of a folded list', () => {
  const note = (p: EngineLedPrepared) => p.scaffold.files.find((f) => f.path.endsWith('_logic.clas.abap'))!.content.split('\n').filter((l) => l.includes('leaves its last row'));
  test('is named in the frame and asked of the body', () => {
    const now = prepared(TAIL, NEW);
    const unit = now.plan.units.find((u) => u.folded.includes('PRINT_ITEMS'))!;
    expect(note(prepared(TAIL, OLD))).toEqual([]);
    expect(note(now)).toHaveLength(1);
    expect(note(now)[0]).toContain('gs_item = gt_item[ lines( gt_item ) ]');
    // A hashed table has no index.
    expect(note(prepared(TAIL.replace('STANDARD TABLE OF vbak WITH DEFAULT KEY', 'HASHED TABLE OF vbak WITH UNIQUE KEY vbeln'), NEW))[0]).toContain('LOOP AT gt_item INTO gs_item. ENDLOOP.');
    // What the loop leaves out stays as it is written there.
    for (const only of ["WHERE vbeln = '1'", 'FROM 2 TO 5']) {
      const facts = readEngineFacts(TAIL.replace('LOOP AT gt_item INTO gs_item.', `LOOP AT gt_item INTO gs_item ${only}.`));
      const rows = lastRowsOfLists({ statements: facts.statements, blocks: facts.blocks, isGlobal: (n) => n.startsWith('g'), isLocal: () => false });
      expect(rows.map((r) => lastRowNote(r, true)).join(), only).toContain(`LOOP AT gt_item INTO gs_item ${only}. ENDLOOP.`);
    }
    const points = now.scaffold.rap!.regions[unit.id].points!.filter((p) => p.what.startsWith('the last row'));
    expect(points).toHaveLength(1);
    expect(missingPoints('gv_last = gs_item-vbeln.', points)).toHaveLength(1);
    expect(missingPoints('IF gt_item IS NOT INITIAL.\n  gs_item = gt_item[ lines( gt_item ) ].\nENDIF.\ngv_last = gs_item-vbeln.', points)).toEqual([]);
    expect(missingPoints('LOOP AT gt_item INTO gs_item.\nENDLOOP.\ngv_last = gs_item-vbeln.', points)).toEqual([]);
  });

  test('is not asked for where the row is filled again before it is read, or never read', () => {
    expect(note(prepared(TAIL.replace('  gv_last = gs_item-vbeln.', '  READ TABLE gt_item INTO gs_item INDEX 1.\n  gv_last = gs_item-vbeln.'), NEW))).toEqual([]);
    expect(note(prepared(TAIL.replace('  gv_last = gs_item-vbeln.', "  gv_last = '1'."), NEW))).toEqual([]);
  });
});

test('what a read gives is told as a clause', () => {
  const source = report(`  SELECT SINGLE * FROM zsd_ctl INTO gs_ctl WHERE kunnr = vbak-kunnr AND zzart = 'A'.
  IF sy-subrc <> 0.
    MESSAGE 'Marked' TYPE 'E'.
  ENDIF.
  READ TABLE gt_o INTO kna1 WITH KEY kunnr = vbak-kunnr.
  IF sy-subrc <> 0 AND gv_days > 5.
    MESSAGE 'Marked' TYPE 'E'.
  ENDIF.`);
  const said = (v: string) => JSON.stringify(explainBusinessRules(source, deriveBusinessRules(source, v), buildProcessFactsFor(source, v), v, null));
  expect(said(OLD)).toContain('nothing found');
  expect(said(NEW)).toContain('nothing was found');
  expect(said(NEW)).toMatch(/no [a-z ]+ was found and /);
  expect(said(NEW)).not.toMatch(/(?:where|when|When) (?:nothing|no [a-z ]+)(?<!was) found/);
});

test('3.9.4 keeps its reading', () => {
  // Written down from the engine before this release.
  const FROZEN = report(`  SELECT SINGLE * FROM zsd_ctl INTO gs_ctl WHERE kunnr = vbak-kunnr AND zzart = 'A'.
  IF sy-subrc <> 0.
    MESSAGE 'Marked' TYPE 'E'.
  ENDIF.
  gv_rate = nmin( val1 = gv_days val2 = 30 ).
  PERFORM submit_followup.`, "FORM submit_followup.\n  SUBMIT zsd_next AND RETURN.\n  CALL FUNCTION 'Z_SD_AFTER' STARTING NEW TASK 'T1'.\nENDFORM.");
  expect(quotes(FROZEN, OLD)).toEqual(['BR-001 where|zzart|=|A', 'BR-002 if|sy-subrc|<>|']);
  expect(labelsAt(FROZEN, OLD)).toEqual(['Run starts', 'Done', 'Read company-specific data', 'Nothing found', 'Stop: marked', 'Done', 'Start the report “Next”', 'After', 'Run a step the code does not describe']);
  // The same source reads differently now: without the gate the lines above would not hold.
  expect(quotes(FROZEN, NEW)).not.toEqual(quotes(FROZEN, OLD));
  expect(labelsAt(FROZEN, NEW)).not.toEqual(labelsAt(FROZEN, OLD));
});
