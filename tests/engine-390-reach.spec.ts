import { test, expect } from '@playwright/test';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { buildProcessSkeleton } from '../lib/abap/process-skeleton';
import { reachedSource, readReachability } from '../lib/abap/reachability';
import { callsOfRun, tablesOfRun } from '../lib/abap/run-reading';
import { reachedFindings } from '../lib/abap/reached-findings';
import { buildBusinessStatements } from '../lib/abap/business-statement';
import { deriveBusinessRules } from '../lib/abap/business-rule-set';
import { explainBusinessRules } from '../lib/abap/business-rule-set-explain';
import { buildProcessFactsFor } from '../lib/abap/process-facts';
import { buildRequirementSet } from '../lib/functional-requirements';
import { buildNfrSet } from '../lib/non-functional-requirements';
import { programSummaryFactsOf } from '../lib/program-summary-facts';
import { programSummary } from '../lib/program-summary-text';
import { rapSaveOf } from '../lib/transformation/rap-save';
import { accessPointsOf } from '../lib/transformation/access-layer';
import { readEngineFacts } from '../lib/transformation/unit-plan';

/**
 * Engine 3.9.0 (ADR-151), what a run reaches, reads and writes — and that every part of the product says the same about
 * it. Every reading is gated: a run of 3.8.0 keeps its output. Own minimal ABAP; server-free.
 */

const src = (...lines: string[]) => lines.join('\n') + '\n';
const deadRoutines = (source: string) => readReachability(source).routines.map((r) => r.name.toUpperCase()).sort();
const drawn = (source: string, engineVersion: string) => buildProcessSkeleton(source, { engineVersion }).nodes.map((n) => n.label).join(' | ');
const tables = (source: string, engineVersion: string, access: 'read' | 'write') =>
  [...new Set(tablesOfRun(source, engineVersion).dependencies.filter((d) => d.access === access && !d.possibleTargetOf).map((d) => d.table))].sort();

/** Only `POST_OLD` stands behind the switch; `WRITE_OLD` only it performs. */
const GATED = src(
  'REPORT zgate.',
  "CONSTANTS gc_old TYPE c VALUE ' '.",
  'DATA gs_new TYPE zorder_new.',
  'DATA gs_old TYPE zorder_old.',
  'START-OF-SELECTION.',
  '  SELECT SINGLE * FROM zorder_new INTO gs_new.',
  "  IF gc_old = 'X'.",
  '    PERFORM post_old.',
  '  ENDIF.',
  '  PERFORM post_new.',
  'FORM post_new.',
  '  UPDATE zorder_new FROM gs_new.',
  'ENDFORM.',
  'FORM post_old.',
  '  PERFORM write_old.',
  'ENDFORM.',
  'FORM write_old.',
  '  UPDATE vbak SET vkorg = gs_old-vkorg WHERE vbeln = gs_old-vbeln.',
  'ENDFORM.',
);

test.describe('what a run reaches', () => {
  test('a routine called only behind a closed switch is unreached, with everything only it calls', () => {
    expect(deadRoutines(GATED)).toEqual(['POST_OLD', 'WRITE_OLD']);
    expect(readReachability(GATED).at(18)).toMatchObject({ kind: 'routine', routine: 'WRITE_OLD' });
    expect(readReachability(GATED).at(8)).toMatchObject({ kind: 'gate', line: 7, constants: ['GC_OLD'] });
    expect(readReachability(GATED).at(12)).toBeNull();
    expect(drawn(GATED, '3.9.0')).not.toMatch(/VBAK/i);
    expect(drawn(GATED, '3.8.0')).toMatch(/VBAK/i);
    const write = buildAbapEvidence(GATED, 'zgate.abap', 'private', undefined, '3.9.0').findings.filter((f) => f.objectName === 'VBAK');
    expect(write.length).toBeGreaterThan(0);
    expect(write.every((f) => f.uncalled?.routine.toUpperCase() === 'WRITE_OLD')).toBe(true);
    expect(reachedFindings(write, '3.9.0')).toEqual([]);
    expect(reachedFindings(write, '3.8.0')).toEqual(write);
  });

  test('a switch the program can turn on is no closed switch', () => {
    const open = GATED.replace("CONSTANTS gc_old TYPE c VALUE ' '.", 'PARAMETERS gc_old TYPE c.');
    expect(deadRoutines(open)).toEqual([]);
    expect(drawn(open, '3.9.0')).toMatch(/VBAK/i);
  });

  test('a second call outside the switch keeps the routine', () => {
    expect(deadRoutines(GATED.replace('  PERFORM post_new.\n', '  PERFORM post_new.\n  PERFORM write_old.\n'))).toEqual(['POST_OLD']);
  });

  test('code after a statement that always leaves is unreached; after a conditional one it is not', () => {
    const after = src('REPORT zafter.', 'START-OF-SELECTION.', '  PERFORM a.', 'FORM a.', '  RETURN.', '  DELETE FROM zlog.', 'ENDFORM.');
    expect(readReachability(after).at(6)).toMatchObject({ kind: 'after', line: 5 });
    const cond = after.replace('  RETURN.', '  CHECK sy-subrc = 0.');
    expect(readReachability(cond).at(6)).toBeNull();
  });

  test('a decision nothing in which runs leaves no gap in the map', () => {
    const loop = src(
      'REPORT zloop.', 'DATA gt TYPE TABLE OF mara.', 'DATA gs TYPE mara.', 'START-OF-SELECTION.', '  SELECT * FROM mara INTO TABLE gt.',
      '  LOOP AT gt INTO gs.', '    WRITE / gs-matnr.', '    IF 1 = 2.', '      PERFORM x.', '    ENDIF.', '  ENDLOOP.', 'FORM x.', '  DELETE FROM zlog.', 'ENDFORM.',
    );
    const sk = buildProcessSkeleton(loop, { engineVersion: '3.9.0' });
    const node = sk.nodes.find((n) => n.kind === 'loop')!;
    const end = sk.nodes.find((n) => n.id === sk.edges.find((e) => e.from === node.id && e.kind === 'sequence')?.to);
    expect(end?.label).toMatch(/START-OF-SELECTION/);
    expect(sk.notDrawn.unreached.map((u) => u.name)).toEqual(['X']);
    expect(reachedSource(loop, '3.9.0').split('\n').slice(7, 10).join('').trim()).toBe('');
  });
});

test.describe('nothing is called dead that a dynamic call can mean', () => {
  const dynamic = (...body: string[]) => src('REPORT zdyn.', 'DATA gv_form TYPE string.', 'DATA gv_key TYPE c LENGTH 2.', 'DATA gt_forms TYPE TABLE OF string.', 'START-OF-SELECTION.', ...body,
    'FORM check_a.', "  WRITE 'a'.", 'ENDFORM.', 'FORM check_b.', "  WRITE 'b'.", 'ENDFORM.', 'FORM other.', "  WRITE 'c'.", 'ENDFORM.');

  test('names a table filled in the source holds', () => {
    const dead = deadRoutines(dynamic("  APPEND 'CHECK_A' TO gt_forms.", "  APPEND 'CHECK_B' TO gt_forms.", '  LOOP AT gt_forms INTO gv_form.', '    PERFORM (gv_form) IN PROGRAM zdyn.', '  ENDLOOP.'));
    expect(dead).not.toContain('CHECK_A');
    expect(dead).not.toContain('CHECK_B');
  });

  test('a name put together from a fixed beginning', () => {
    expect(deadRoutines(dynamic('  SELECT SINGLE kind FROM zcust INTO gv_key.', "  CONCATENATE 'CHECK_' gv_key INTO gv_form.", '  PERFORM (gv_form) IN PROGRAM zdyn.'))).toEqual(['OTHER']);
  });

  test('a name the source leaves open keeps every routine', () => {
    expect(deadRoutines(dynamic('  SELECT SINGLE form FROM zcust INTO gv_form.', '  PERFORM (gv_form) IN PROGRAM zdyn.'))).toEqual([]);
  });

  test('IN PROGRAM: this program by its name is a local call; a program the statement leaves open is none, and keeps the FORM', () => {
    const inProgram = (p: string) => src('REPORT zp.', 'DATA lv TYPE string.', 'START-OF-SELECTION.', `  PERFORM foo IN PROGRAM ${p}.`, 'FORM foo.', '  DELETE FROM zlog.', 'ENDFORM.', 'FORM bar.', "  WRITE 'y'.", 'ENDFORM.');
    for (const own of ['sy-repid', 'sy-cprog', '(sy-repid)']) {
      expect(callsOfRun(inProgram(own), '3.9.0').edges.map((e) => e.to), own).toEqual(['FOO']);
      expect(deadRoutines(inProgram(own)), own).toEqual(['BAR']);
    }
    expect(drawn(inProgram('sy-repid'), '3.9.0')).toMatch(/ZLOG/);
    expect(callsOfRun(inProgram('(lv)'), '3.9.0').edges).toEqual([]);
    expect(deadRoutines(inProgram('(lv)'))).toEqual(['BAR']);
    expect(deadRoutines(inProgram('zother'))).toEqual(['BAR', 'FOO']);
  });

  test('with an include missing nothing is called dead, and that no call stands here is still said', () => {
    const missing = src('REPORT zinc.', 'INCLUDE zinc_f01.', 'START-OF-SELECTION.', "  WRITE 'a'.", 'FORM foo.', "  WRITE 'b'.", 'ENDFORM.');
    expect(deadRoutines(missing)).toEqual([]);
    expect(buildProcessSkeleton(missing, { engineVersion: '3.9.0' }).notDrawn.unreached.map((u) => u.name)).toEqual(['FOO']);
  });

  test('a part of a program and the handler of a behaviour are entered from outside', () => {
    expect(deadRoutines(src('FORM userexit_save.', '  PERFORM a.', 'ENDFORM.', 'FORM a.', "  WRITE 'x'.", 'ENDFORM.'))).toEqual([]);
    expect(deadRoutines(src(
      'CLASS lhc_order DEFINITION INHERITING FROM cl_abap_behavior_handler.', '  PRIVATE SECTION.', '    METHODS check FOR VALIDATE ON SAVE IMPORTING keys FOR order~check.', 'ENDCLASS.',
      'CLASS lhc_order IMPLEMENTATION.', '  METHOD check.', '    SELECT SINGLE matnr FROM mara INTO @DATA(lv).', '  ENDMETHOD.', 'ENDCLASS.',
    ))).toEqual([]);
  });
});

test.describe('what it reads and writes', () => {
  test('native SQL names the table behind the schema, for every statement', () => {
    const native = src(
      'REPORT znative.', 'START-OF-SELECTION.', '  EXEC SQL.', "    UPDATE SAPHANADB.VBAK SET VKORG = '1000'", '  ENDEXEC.', '  EXEC SQL.', '    INSERT INTO SAPHANADB.ZLOG VALUES ( 1 )', '  ENDEXEC.',
      '  EXEC SQL.', '    OPEN C1 FOR SELECT MATNR FROM SAPHANADB.MARA', '  ENDEXEC.',
    );
    expect(tables(native, '3.9.0', 'write')).toEqual(['VBAK', 'ZLOG']);
    expect(tables(native, '3.9.0', 'read')).toEqual(['MARA']);
  });

  test('EXPORT TO DATABASE writes INDX; MODIFY of a table with header line writes nothing', () => {
    const store = src(
      'REPORT zindx.', 'DATA itab TYPE TABLE OF mara WITH HEADER LINE.', 'START-OF-SELECTION.', "  EXPORT tab = itab TO DATABASE indx(zz) ID 'KEY'.", '  MODIFY itab INDEX 1.', '  MODIFY itab.',
    );
    expect(tables(store, '3.9.0', 'write')).toEqual(['INDX']);
  });

  test('a FROM, a CALL FUNCTION and a DESTINATION whose value the source closes', () => {
    const closed = src(
      'REPORT zclosed.', 'DATA gv_tab TYPE string.', 'DATA gv_fm TYPE string.', 'DATA gv_dest TYPE string.', 'DATA gt TYPE TABLE OF mara.', 'START-OF-SELECTION.',
      "  gv_tab = 'MARA'.", '  SELECT * FROM (gv_tab) INTO TABLE gt.', "  gv_fm = 'BAPI_MATERIAL_SAVEDATA'.", "  gv_dest = 'PRD100'.", '  CALL FUNCTION gv_fm DESTINATION gv_dest.',
    );
    expect(tables(closed, '3.9.0', 'read')).toEqual(['MARA']);
    expect(callsOfRun(closed, '3.9.0').functionModules[0]).toMatchObject({ name: 'BAPI_MATERIAL_SAVEDATA', dynamic: false, destination: 'PRD100' });
    // Two values: which one runs is open.
    const two = closed.replace("  gv_tab = 'MARA'.", "  gv_tab = 'MARA'.\n  SELECT SINGLE name FROM zcust INTO gv_tab.");
    expect(tables(two, '3.9.0', 'read')).not.toContain('MARA');
  });
});

test.describe('every part of the product says the same', () => {
  test('unreached code speaks nowhere: summary, statements, requirements, RAP save, access layer', () => {
    const line = (l: number) => [8, 15, 18].includes(l);
    const facts = programSummaryFactsOf(GATED, { engineVersion: '3.9.0' });
    expect(facts.writes.map((w) => w.name)).toEqual(['ZORDER_NEW']);
    expect(programSummaryFactsOf(GATED, { engineVersion: '3.8.0' }).writes.map((w) => w.name)).toContain('VBAK');
    expect(programSummary(facts).lines.map((l) => l.text).join(' ')).not.toMatch(/VBAK/);
    expect(buildBusinessStatements(GATED, { engineVersion: '3.9.0' }).some((s) => s.anchors.some((a) => line(a.lineStart)))).toBe(false);
    const fr = buildRequirementSet({ source: GATED, engineVersion: '3.9.0' });
    expect(fr.requirements.some((r) => r.anchors.some((a) => line(a.lineStart)))).toBe(false);
    // Said once, marked.
    expect(fr.open.filter((o) => o.topic === 'unreached-code').map((o) => o.question).join(' ')).toMatch(/POST_OLD.*in code no run reaches/);
    const nfr = buildNfrSet({ source: GATED, engineVersion: '3.9.0' });
    expect(nfr.requirements.some((r) => r.anchors.some((a) => line(a.lineStart)))).toBe(false);
    expect(nfr.categories.flatMap((c) => c.unreached).some((u) => u.line === 18 && u.routine === 'WRITE_OLD')).toBe(true);
    expect(rapSaveOf(readEngineFacts(GATED, '3.9.0')).kind).toBe('managed');
    expect(rapSaveOf(readEngineFacts(GATED, '3.8.0')).kind).toBe('unmanaged-save');
    expect(accessPointsOf(readEngineFacts(GATED, '3.9.0'), { customerWrites: true }).points.map((p) => p.object)).not.toContain('VBAK');
  });

  test('a rule only locked code asks is marked, and stays in the register', () => {
    const rule = src(
      'REPORT zrule.', "CONSTANTS gc_off TYPE c VALUE ' '.", 'DATA gs TYPE vbak.', 'START-OF-SELECTION.', '  SELECT SINGLE * FROM vbak INTO gs.', "  IF gc_off = 'X'.",
      "    IF gs-auart = 'ZOLD'.", "      MESSAGE 'Old order type' TYPE 'E'.", '    ENDIF.', '  ENDIF.', '  WRITE gs-vbeln.',
    );
    const of = (v: string) => deriveBusinessRules(rule, v).rules.find((r) => r.label.includes('ZOLD') || r.parameters.some((p) => p.literal.includes('ZOLD')));
    expect(of('3.9.0')?.withoutProcessElement).toMatchObject({ reason: 'unreached' });
    expect(of('3.9.0')?.withoutProcessElement?.detail).toMatch(/condition on line 6 never lets it/);
    expect(of('3.8.0')?.withoutProcessElement?.reason ?? null).not.toBe('unreached');
  });
});

test.describe('"writes X into what it creates or changes" needs the way there', () => {
  const said = (source: string, engineVersion: string) => {
    const set = deriveBusinessRules(source, engineVersion);
    const rule = explainBusinessRules(source, set, buildProcessFactsFor(source, engineVersion), engineVersion).rules.find((r) => set.rules.find((x) => x.id === r.id)?.parameters[0]?.subject?.toUpperCase() === 'GC_TYPE');
    return rule?.protects.text ?? '';
  };
  const program = (...body: string[]) => src('REPORT zval.', "CONSTANTS gc_type TYPE c LENGTH 4 VALUE 'ZX01'.", 'DATA gs TYPE zorder.', 'DATA gt TYPE TABLE OF zorder.', 'DATA gv_title TYPE string.', 'START-OF-SELECTION.', ...body);

  test('the value reaches the write through a table and a FORM', () => {
    const through = program('  gs-otype = gc_type.', '  APPEND gs TO gt.', '  PERFORM save TABLES gt.') + src('FORM save TABLES pt STRUCTURE zorder.', '  MODIFY zorder FROM TABLE pt.', 'ENDFORM.');
    expect(said(through, '3.9.0')).toMatch(/into what it creates or changes/);
  });

  test('the value reaches a call', () => {
    expect(said(program('  gs-otype = gc_type.', "  CALL FUNCTION 'Z_ORDER_CREATE' EXPORTING is_order = gs."), '3.9.0')).toMatch(/into what it creates or changes/);
  });

  test('a value only shown, or beside the component that is written, is not', () => {
    const shown = program('  gv_title = gc_type.', '  WRITE / gv_title.', '  gs-okind = 1.', '  UPDATE zorder FROM gs.');
    expect(said(shown, '3.8.0')).toMatch(/into what it creates or changes/);
    expect(said(shown, '3.9.0')).toMatch(/does not show the value in anything it creates or changes/);
    const beside = program('  gs-otype = gc_type.', '  UPDATE zorder SET okind = gs-okind WHERE id = 1.');
    expect(said(beside, '3.9.0')).not.toMatch(/writes .* into what it creates/);
  });
});

test('a method called on what a factory returns is drawn', () => {
  const oo = src(
    'REPORT zoo.', 'CLASS lcl DEFINITION.', '  PUBLIC SECTION.', '    CLASS-METHODS get RETURNING VALUE(ro) TYPE REF TO lcl.', '    METHODS run.', 'ENDCLASS.',
    'CLASS lcl IMPLEMENTATION.', '  METHOD get.', '    CREATE OBJECT ro.', '  ENDMETHOD.', '  METHOD run.', '    DELETE FROM zlog.', '  ENDMETHOD.', 'ENDCLASS.', 'START-OF-SELECTION.', '  lcl=>get( )->run( ).',
  );
  expect(drawn(oo, '3.9.0')).toMatch(/ZLOG/);
  expect(drawn(oo, '3.8.0')).not.toMatch(/ZLOG/);
});

test('a byte-order mark hides no program head: a FORM nothing performs in a report is unreached', () => {
  const source = src('REPORT zbom.', 'START-OF-SELECTION.', "  WRITE / 'x'.", 'FORM old_step.', '  DELETE FROM zlog.', 'ENDFORM.');
  expect(deadRoutines(source)).toEqual(['OLD_STEP']);
  expect(deadRoutines(`\uFEFF${source}`)).toEqual(['OLD_STEP']);
  // Without a program head another include may perform it.
  expect(deadRoutines(src('FORM old_step.', '  DELETE FROM zlog.', 'ENDFORM.', 'FORM other.', '  PERFORM old_step.', 'ENDFORM.'))).toEqual([]);
});

test('an engine before 3.9.0 reads the source as before', () => {
  expect(reachedSource(GATED, '3.8.0')).toBe(GATED);
  expect(tables(GATED, '3.8.0', 'write')).toEqual(['VBAK', 'ZORDER_NEW']);
  expect(callsOfRun(GATED, '3.8.0').unreachable).toEqual([]);
  expect(buildAbapEvidence(GATED, 'zgate.abap', 'private', undefined, '3.8.0').findings.some((f) => f.uncalled)).toBe(false);
});
