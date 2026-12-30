import { test, expect } from '@playwright/test';
import { abapCheck } from '../lib/transformation/abap-check';
import { guardBodyOf, prepareEngineLed, type EngineLedPrepared } from '../lib/transformation/engine-led';

/**
 * Release 3.9.0, scaffold version 28 — a ROLLBACK the run goes on after. The writes of a run wait for the save phase,
 * so a body that leaves the ROLLBACK out would save what the original takes back.
 */

function prepared(source: string): EngineLedPrepared {
  const p = prepareEngineLed({ source, track: 'rap', program: null, decisions: [], contextText: 'PLATFORM KNOWLEDGE (test)' });
  if (!p.ok) throw new Error(p.reason);
  return p;
}
const ending = (p: EngineLedPrepared, end: string) => p.scaffold.files.find((f) => f.path.endsWith(end))!.content;
const methodsOf = (p: EngineLedPrepared) => [...ending(p, '_access.intf.abap').matchAll(/^ {2}METHODS (\w+)/gm)].map((m) => m[1]);
const activatable = (p: EngineLedPrepared) => {
  const r = abapCheck(p.scaffold.files);
  expect(r.ran && r.activation.activatable, JSON.stringify(r.ran ? r.findings.slice(0, 5) : r)).toBe(true);
};
const unitAt = (p: EngineLedPrepared, source: string, text: string) => {
  const line = source.split('\n').findIndex((l) => l.includes(text)) + 1;
  return p.plan.units.find((u) => u.abap.some((a) => line >= a.lineStart && line <= a.lineEnd))!.id;
};

const REPORT = (middle: string) => `REPORT z_undo.
PARAMETERS: p_belnr TYPE belnr_d, p_mode TYPE c LENGTH 1.
DATA: gt_pay TYPE STANDARD TABLE OF bseg, gs_pay TYPE bseg, gv_msg TYPE string.
START-OF-SELECTION.
  PERFORM read_items.
  PERFORM change_items.
FORM read_items.
  SELECT bukrs belnr gjahr buzei FROM bseg INTO CORRESPONDING FIELDS OF TABLE gt_pay WHERE belnr = p_belnr.
ENDFORM.
FORM change_items.
  LOOP AT gt_pay INTO gs_pay.
    UPDATE bseg SET xblnr = p_belnr WHERE bukrs = gs_pay-bukrs AND belnr = gs_pay-belnr.
${middle}
  ENDLOOP.
ENDFORM.`;

const UNDO = REPORT(`    IF p_mode = 'X'.
      ROLLBACK WORK.
      gv_msg = 'taken back'.
    ELSE.
      COMMIT WORK.
    ENDIF.`);

test('the access layer takes the writes back, and a COMMIT before it keeps its own', () => {
  const p = prepared(UNDO);
  expect(methodsOf(p)).toEqual(expect.arrayContaining(['discard_writes', 'keep_writes']));
  const pool = ending(p, '.locals_imp.abap');
  const body = (name: string) => new RegExp(`METHOD zif_\\w+~${name}\\.([\\s\\S]*?)ENDMETHOD`).exec(pool)![1];
  expect(body('discard_writes')).toContain('DELETE mt_writes FROM mv_kept_writes + 1.');
  expect(body('discard_writes')).toContain('DELETE mt_records FROM mv_kept_records + 1.');
  expect(body('keep_writes')).toContain('mv_kept_writes = lines( mt_writes ).');
  // Neither is a call somebody has to connect, and neither raises.
  const access = ending(p, '_access.clas.abap');
  expect(/~discard_writes\.([\s\S]*?)ENDMETHOD/.exec(access)![1]).not.toMatch(/RAISE|@cc-open/);
  expect(p.scaffold.files.map((f) => f.content).join('\n')).not.toMatch(/@cc-omitted (?:ROLLBACK|COMMIT) WORK/);
  activatable(p);
});

/**
 * Runs the generated methods of `lcl_save_buffer` as they stand: the few statement forms they are made of, any other
 * is an error. There is no ABAP system here; what reaches the access layer in the save phase is what this observes.
 */
function saveBuffer(pool: string) {
  const session = { gt_confirmed: [] as string[] };
  const methodOf = new Map<string, string>();
  const own = { mt_writes: [] as string[], mt_records: [] as string[], mv_kept_writes: 0, mv_kept_records: 0 } as Record<string, string[] | number>;
  const lists = (name: string) => (name === 'gt_confirmed' ? session.gt_confirmed : (own[name] as string[]));
  const set = (name: string, value: string[]) => { if (name === 'gt_confirmed') session.gt_confirmed = value; else own[name] = value; };
  const body = (name: string) => {
    const found = new RegExp(`METHOD (?:zif_\\w+~)?${name}\\.\\n([\\s\\S]*?)\\n  ENDMETHOD\\.`).exec(pool.slice(pool.indexOf('CLASS lcl_save_buffer IMPLEMENTATION')));
    if (!found) throw new Error(`no method ${name}`);
    return found[1].split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('"'));
  };
  const run = (name: string) => {
    for (const line of body(name)) {
      let m: RegExpExecArray | null;
      if ((m = /^DELETE (\w+) FROM (\w+) \+ 1\.$/.exec(line))) set(m[1], lists(m[1]).slice(0, own[m[2]] as number));
      else if ((m = /^(mv_\w+) = lines\( (\w+) \)\.$/.exec(line))) own[m[1]] = lists(m[2]).length;
      else if ((m = /^APPEND LINES OF (\w+) TO (\w+)\.$/.exec(line))) set(m[2], [...lists(m[2]), ...lists(m[1])]);
      else if ((m = /^CLEAR (\w+)\.$/.exec(line))) set(m[1], []);
      else throw new Error(`not read: ${line}`);
    }
  };
  /** An access method that waits for the save: what it appends, under the name of the write. */
  const write = (method: string, what: string) => {
    const lines = body(method);
    if (!lines.includes('APPEND ls_write TO mt_writes.') || lines.some((l) => l.startsWith('mo_access->'))) throw new Error(`${method} does not wait for the save`);
    set('mt_writes', [...lists('mt_writes'), what]);
    methodOf.set(what, /VALUE ty_write\( method = '(\w+)' \)/.exec(lines.join('\n'))![1]);
  };
  /** The save phase: `save_modified` flushes, the framework cleans up. Returns what reached the access layer. */
  const save = () => {
    const flush = body('flush');
    expect(flush.slice(flush.findIndex((l) => l.startsWith('DATA(lt_writes)'))).slice(0, 3)).toEqual(['DATA(lt_writes) = gt_confirmed.', 'CLEAR gt_confirmed.', 'LOOP AT lt_writes INTO DATA(ls_write).']);
    // Each branch of the loop: the method it stands for and the call it makes. One that calls nothing loses the write.
    const loop = flush.slice(flush.findIndex((l) => l.startsWith('LOOP AT')) + 1);
    expect([loop[0], ...loop.slice(-2)]).toEqual(['CASE ls_write-method.', 'ENDCASE.', 'ENDLOOP.']);
    // Every line of a branch runs: values bound, then the call, no condition around it.
    for (const l of loop.slice(1, -2)) expect(l).toMatch(/^(?:WHEN '\w+'\.|ASSIGN ls_write-\w+->\* TO <\w+>\.|io_access->\w+\(.*\)\.)$/);
    const calls = new Map(loop.join('\n').split(/^WHEN /m).slice(1).map((w) => [/^'(\w+)'/.exec(w)![1], /^io_access->(\w+)\(/m.exec(w)?.[1]]));
    const out = session.gt_confirmed.filter((what) => calls.get(methodOf.get(what)!) === methodOf.get(what));
    session.gt_confirmed = [];
    return out;
  };
  return { run, write, save, cleanup: () => run('forget') };
}

test('what a run writes after its last COMMIT and takes back does not reach the save; what it committed does', () => {
  const p = prepared(UNDO);
  const pool = ending(p, '.locals_imp.abap');
  const update = methodsOf(p).find((m) => m.startsWith('update_bseg'))!;
  const b = saveBuffer(pool);
  b.write(update, 'committed');
  b.run('keep_writes');
  b.write(update, 'taken back');
  b.run('discard_writes');
  b.write(update, 'after the rollback');
  b.run('confirm');
  expect(b.save()).toEqual(['committed', 'after the rollback']);
  expect(b.save()).toEqual([]);
});

test('a transaction the framework rolls back leaves nothing for the next save of the session', () => {
  const p = prepared(UNDO);
  const pool = ending(p, '.locals_imp.abap');
  const update = methodsOf(p).find((m) => m.startsWith('update_bseg'))!;
  expect(pool).toMatch(/CLASS lsc_rec DEFINITION INHERITING FROM cl_abap_behavior_saver\.\n {2}PROTECTED SECTION\.\n {4}METHODS save_modified REDEFINITION\.\n {4}METHODS cleanup REDEFINITION\./);
  // A managed business object lets the saver redefine `cleanup` only with the addition `and cleanup`.
  const bdef = ending(p, '_r.bdef.asbdef');
  expect(bdef.split('\n')[0]).toMatch(/^managed with (?:unmanaged|additional) save and cleanup implementation in class \w+ unique;$/);
  expect(/CLASS lsc_rec IMPLEMENTATION[\s\S]*?METHOD cleanup\.([\s\S]*?)ENDMETHOD/.exec(pool)![1]).toContain('lcl_save_buffer=>forget( ).');
  const b = saveBuffer(pool);
  b.write(update, 'abandoned');
  b.run('confirm');
  b.cleanup();
  b.write(update, 'next transaction');
  b.run('confirm');
  expect(b.save()).toEqual(['next transaction']);
  activatable(p);
});

test('a body that leaves the ROLLBACK out is refused, one that calls the method is not', () => {
  const p = prepared(UNDO);
  const unit = unitAt(p, UNDO, 'ROLLBACK WORK');
  const update = ending(p, '_access.intf.abap').match(/METHODS (update_bseg\w*)/)![1];
  const body = (undo: string) => `LOOP AT gt_pay INTO gs_pay.
  mo_access->${update}( iv_set_xblnr = p_belnr iv_bukrs = gs_pay-bukrs iv_belnr = gs_pay-belnr ).
  IF p_mode = 'X'.
    ${undo}
    gv_msg = 'taken back'.
  ELSE.
    mo_access->keep_writes( ).
  ENDIF.
ENDLOOP.`;
  expect(guardBodyOf(p)(unit, body(''), [])).toMatch(/discard_writes|ROLLBACK/);
  expect(guardBodyOf(p)(unit, body('mo_access->discard_writes( ).'), []) ?? '').not.toMatch(/discard_writes|ROLLBACK/);
});

test('without a ROLLBACK nothing changes: the save sequence commits, and the frame says so', () => {
  const p = prepared(REPORT('    COMMIT WORK.'));
  expect(methodsOf(p)).not.toEqual(expect.arrayContaining(['keep_writes']));
  expect(p.scaffold.files.map((f) => f.content).join('\n')).toMatch(/@cc-omitted COMMIT WORK/);
});

test('a CLEAR the original does not make is refused; one that stands for INTO is not', () => {
  const p = prepared(UNDO);
  const why = (text: string, body: string) => guardBodyOf(p)(unitAt(p, UNDO, text), body, []) ?? '';
  expect(why('ROLLBACK WORK', 'CLEAR gv_msg.')).toContain('CLEAR of gv_msg');
  expect(why('SELECT bukrs', 'CLEAR gt_pay.')).not.toContain('CLEAR of');
});

test('LEAVE TO TRANSACTION ends the program, and the decision says so', () => {
  const p = prepared(REPORT("    IF p_mode = 'Q'.\n      LEAVE TO TRANSACTION 'FB03'.\n    ENDIF."));
  expect(ending(p, '_access.clas.abap')).toContain('decide whether the run ends here');
});

test('a method CL_ABAP_CONTEXT_INFO does not have is refused, and the ones it has are not', () => {
  const p = prepared(UNDO);
  const guard = (body: string) => guardBodyOf(p)(unitAt(p, UNDO, 'SELECT bukrs'), body, []) ?? '';
  expect(guard('gv_msg = cl_abap_context_info=>get_user_mandt( ).')).toMatch(/has no method get_user_mandt/);
  expect(guard('gv_msg = cl_abap_context_info=>get_user_technical_name( ).')).not.toMatch(/has no method/);
});
