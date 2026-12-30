import { test, expect } from '@playwright/test';
import { abapCheck } from '../lib/transformation/abap-check';
import { abaplintCheckEntries, abaplintPackageCheck, withAbaplint } from '../lib/transformation/abaplint-check';
import { checksTable } from '../lib/transformation/checks-table';
import { assembleEngineLed, candidateFiles, guardBodyOf, originalCheckOf, prepareEngineLed, type EngineLedPrepared } from '../lib/transformation/engine-led';
import { missingPoints } from '../lib/transformation/fill-coverage';
import { generationRecordOf, type GenerationRecord } from '../lib/transformation/generation-record';
import { runGeneration, type FillModel, type GenerationRunResult } from '../lib/transformation/orchestrator';
import { createRunnerVerifier } from '../lib/transformation/verify';
import { incompleteGenerationOf } from '../lib/generation-completeness';
import { abapOpenReasons, finishDeliveryPackage, howBuiltLines, type DeliveryFacts } from '../lib/delivery-package';
import { deliveryFactsOf, ruleFactsFromSource } from '../lib/delivery-facts';
import type { HandoverProject } from '../lib/handover';
import { beforeWriteLines } from '../lib/transformation/before-write';

/**
 * Release 3.9.3 — what a generated package may call complete: numbers stay numbers, a call through a local interface
 * keeps its implementations apart, and a body that leaves out a line of its ABAP is not done.
 */

const SOURCE = `REPORT zmm_scale_check.
TYPES: BEGIN OF ty_item,
         ebeln  TYPE ekpo-ebeln,
         netwr  TYPE ekpo-netwr,
         paid   TYPE bseg-wrbtr,
         rate   TYPE bkpf-kursf,
         factor TYPE zmm_ctl-factor,
         score  TYPE ekko-kwsco,
         state  TYPE c LENGTH 1,
         note   TYPE ekpo-txz01,
       END OF ty_item.
CONSTANTS gc_limit TYPE p LENGTH 8 DECIMALS 2 VALUE '10.00'.
DATA: gt_item TYPE STANDARD TABLE OF ty_item WITH DEFAULT KEY,
      gs_item TYPE ty_item,
      gv_gap  TYPE bseg-dmbtr,
      gv_name TYPE string,
      gv_open TYPE i.
PARAMETERS p_ebeln TYPE ekpo-ebeln.
INTERFACE lif_judge.
  METHODS judge IMPORTING iv_gap TYPE bseg-dmbtr RETURNING VALUE(rv_state) TYPE char1.
ENDINTERFACE.
CLASS lcl_strict DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_judge.
ENDCLASS.
CLASS lcl_strict IMPLEMENTATION.
  METHOD lif_judge~judge.
    rv_state = COND #( WHEN abs( iv_gap ) <= gc_limit THEN 'P' ELSE 'E' ).
  ENDMETHOD.
ENDCLASS.
CLASS lcl_loose DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_judge.
ENDCLASS.
CLASS lcl_loose IMPLEMENTATION.
  METHOD lif_judge~judge.
    rv_state = COND #( WHEN abs( iv_gap ) <= gc_limit * 2 THEN 'P' ELSE 'E' ).
  ENDMETHOD.
ENDCLASS.
DATA go_judge TYPE REF TO lif_judge.
DATA go_dyn TYPE REF TO object.

START-OF-SELECTION.
  gv_name = 'LCL_STRICT'.
  CREATE OBJECT go_judge TYPE (gv_name).
  PERFORM read_items.
  PERFORM settle_items.
  PERFORM call_dynamic.
  PERFORM show.

FORM read_items.
  SELECT ebeln netwr FROM ekpo INTO CORRESPONDING FIELDS OF TABLE gt_item WHERE ebeln = p_ebeln.
  IF sy-subrc <> 0.
    MESSAGE 'No items' TYPE 'E'.
  ENDIF.
ENDFORM.

FORM settle_items.
  DATA lv_count TYPE i.
  LOOP AT gt_item INTO gs_item.
    gv_gap = gs_item-netwr - gs_item-paid * gs_item-rate.
    ASSERT gs_item-rate > 0.
    DATA(lv_half) = gv_gap / 2.
    gs_item-state = go_judge->judge( gv_gap ).
    IF gs_item-state = 'E'.
      lv_count = lv_count + 1.
      MESSAGE 'Gap found' TYPE 'I'.
    ENDIF.
    gs_item-factor = gs_item-factor * lv_half.
    gs_item-score = gs_item-score + 1.
    MODIFY gt_item FROM gs_item.
  ENDLOOP.
  gv_open = lv_count.
ENDFORM.

FORM call_dynamic.
  DATA lv_meth TYPE string.
  lv_meth = 'POST'.
  CALL METHOD go_dyn->(lv_meth).
ENDFORM.

FORM show.
  LOOP AT gt_item INTO gs_item.
    WRITE: / gs_item-ebeln, gs_item-state.
  ENDLOOP.
ENDFORM.
`;
const lineOf = (text: string) => SOURCE.split('\n').findIndex((l) => l.includes(text)) + 1;

function prepared(source: string): EngineLedPrepared {
  const p = prepareEngineLed({ source, track: 'rap', program: null, decisions: [], contextText: 'PLATFORM KNOWLEDGE (test)' });
  if (!p.ok) throw new Error(p.reason);
  return p;
}
const prep = prepared(SOURCE);
const logicOf = (p: EngineLedPrepared) => p.scaffold.files.find((f) => f.path.endsWith('_logic.clas.abap'))!.content;
const logic = logicOf(prep);
const unitOf = (routine: string, p = prep) => p.plan.units.find((u) => u.routine?.toUpperCase() === routine)!;
const region = (id: string, p = prep) => p.scaffold.rap!.regions[id];

/** The class the package raises where the original refuses. */
const REFUSED = /(\w+)\.clas\.abap$/.exec(prep.scaffold.files.find((f) => /Where [^\n]* refuses its input/.test(f.content))!.path)![1];

/** What a faithful body of `settle_items` looks like; another way of writing it than the original's. */
const SETTLE = `LOOP AT gt_item ASSIGNING FIELD-SYMBOL(<ls_item>).
  gv_gap = <ls_item>-netwr - <ls_item>-paid * <ls_item>-rate.
  IF <ls_item>-rate <= 0.
    RAISE EXCEPTION NEW ${REFUSED}( guard = '' text = 'ASSERT failed' ).
  ENDIF.
  CASE go_judge_class.
    WHEN 'LCL_STRICT'.
      <ls_item>-state = lif_judge_judge( gv_gap ).
    WHEN 'LCL_LOOSE'.
      <ls_item>-state = lif_judge_judge_2( gv_gap ).
    WHEN OTHERS.
      RAISE EXCEPTION NEW ${REFUSED}( guard = '' text = |Unknown class { go_judge_class }| ).
  ENDCASE.
  IF <ls_item>-state = 'E'.
    gv_open += 1.
    APPEND 'Gap found' TO mt_messages.
  ENDIF.
  <ls_item>-factor *= gv_gap / 2.
  <ls_item>-score += 1.
ENDLOOP.`;
const DYNAMIC_LINE = lineOf('CALL METHOD go_dyn->(lv_meth)');
const RUN = `go_judge_class = 'LCL_STRICT'.
gv_name = 'LCL_STRICT'.
read_items( ).
settle_items( ).
" @cc-decision L${DYNAMIC_LINE} which class and method does the old dynamic call stand for?`;

test.describe('numbers stay numbers (F-30)', () => {
  test('amounts and rates have their known packed type, a number the code calculates with is a derived one, text is text', () => {
    for (const [field, type] of [['netwr', 'p LENGTH 12 DECIMALS 2'], ['paid', 'p LENGTH 12 DECIMALS 2'], ['rate', 'p LENGTH 5 DECIMALS 5'], ['score', 'decfloat34'], ['factor', 'decfloat34'], ['note', 'string'], ['ebeln', 'string']]) {
      expect(logic, field).toMatch(new RegExp(`^ {4}TYPES ${field} TYPE ${type}\\.`, 'm'));
    }
    expect(logic).toContain('DATA gv_gap TYPE p LENGTH 12 DECIMALS 2.');
    // A type the engine derived says so where it stands.
    expect(logic).toMatch(/" score: [^\n]*decfloat34, derived: the code calculates with it/);
    expect(logic).not.toMatch(/(?:netwr|paid|rate|score|factor|gv_gap) TYPE string/);
  });

  test('the frame passes the syntax check, with the customer structure before the type that names it', () => {
    const r = abapCheck(prep.scaffold.files);
    expect(r.ran && r.activation.activatable, JSON.stringify(r.ran ? r.findings.filter((f) => f.kind !== 'lint').slice(0, 4) : r)).toBe(true);
    expect(logic.indexOf('TYPES BEGIN OF zmm_ctl.')).toBeLessThan(logic.indexOf('TYPES BEGIN OF ty_item.'));
  });
});

test.describe('a call through the program\'s own interface (F-31)', () => {
  test('the class of the object is held where it is created and asked where it is called', () => {
    expect(logic).toMatch(/^ {4}DATA go_judge_class TYPE string\./m);
    const settle = region(unitOf('SETTLE_ITEMS').id).checklist!.find((i) => i.by === 'dispatch')!;
    expect(settle.object).toBe('lif_judge_judge lif_judge_judge_2');
    expect(settle.call).toContain("CASE go_judge_class. WHEN 'LCL_STRICT'. lif_judge_judge( ... ). WHEN 'LCL_LOOSE'. lif_judge_judge_2( ... ). WHEN OTHERS. raise the refusal");
    const created = region('U00').checklist!.find((i) => i.object === 'go_judge_class')!;
    expect(created.call).toContain('go_judge_class = to_upper( gv_name ).');
  });

  test('a body that calls one implementation only is refused', () => {
    const guard = guardBodyOf(prep);
    const id = unitOf('SETTLE_ITEMS').id;
    expect(guard(id, SETTLE, []) ?? '').not.toMatch(/neither does nor marks/);
    expect(guard(id, SETTLE.replace('lif_judge_judge_2(', 'lif_judge_judge('), []) ?? '').toMatch(/neither does nor marks/);
  });

  test('attributes of a class: the constructor, a copy of the reference and a table of objects', () => {
    const p = prepared(`REPORT zsd_mix.
CLASS lcl_base DEFINITION ABSTRACT.
  PUBLIC SECTION.
    METHODS price ABSTRACT IMPORTING iv_qty TYPE i RETURNING VALUE(rv_price) TYPE i.
ENDCLASS.
CLASS lcl_a DEFINITION INHERITING FROM lcl_base.
  PUBLIC SECTION.
    METHODS price REDEFINITION.
ENDCLASS.
CLASS lcl_a IMPLEMENTATION.
  METHOD price.
    rv_price = iv_qty * 2.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_b DEFINITION INHERITING FROM lcl_base.
  PUBLIC SECTION.
    METHODS price REDEFINITION.
ENDCLASS.
CLASS lcl_b IMPLEMENTATION.
  METHOD price.
    rv_price = iv_qty * 3.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_run DEFINITION.
  PUBLIC SECTION.
    METHODS constructor.
    METHODS go.
  PRIVATE SECTION.
    DATA mo_price TYPE REF TO lcl_base.
    DATA mt_all TYPE STANDARD TABLE OF REF TO lcl_base.
ENDCLASS.
DATA gv_sum TYPE i.
CLASS lcl_run IMPLEMENTATION.
  METHOD constructor.
    IF sy-uname = 'X'.
      mo_price = NEW lcl_a( ).
    ELSE.
      mo_price = NEW lcl_b( ).
    ENDIF.
  ENDMETHOD.
  METHOD go.
    DATA(lo_copy) = mo_price.
    gv_sum = lo_copy->price( 5 ).
    LOOP AT mt_all INTO DATA(lo_x).
      gv_sum = gv_sum + lo_x->price( 1 ).
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA(go_run) = NEW lcl_run( ).
  go_run->go( ).
`);
    const of = (id: string) => region(id, p).checklist!.map((i) => i.call ?? '');
    expect(of('U00').join('\n')).toContain('the constructor the original runs here');
    const ctor = p.plan.units.find((u) => u.routine?.toUpperCase() === 'CONSTRUCTOR')!.id;
    expect(of(ctor).map((c) => c.split('.')[0])).toEqual(["mo_price_class = 'LCL_A'", "mo_price_class = 'LCL_B'"]);
    const go = of(p.plan.units.find((u) => u.routine?.toUpperCase() === 'GO')!.id);
    expect(go[0]).toContain('lo_copy_class = mo_price_class.');
    expect(go[1]).toMatch(/^CASE lo_copy_class\. WHEN 'LCL_A'\. \w+\( \.\.\. \)\. WHEN 'LCL_B'\./);
    expect(go[2]).toContain('does not say which class the object is');
    const r = abapCheck(p.scaffold.files);
    expect(r.ran && r.activation.activatable, JSON.stringify(r.ran ? r.findings.filter((f) => f.kind === 'syntax') : r)).toBe(true);
  });

  test('where the source does not say the class, it is an open decision that keeps the unit open', () => {
    const p = prepared(SOURCE.replace('  PERFORM settle_items.', '  PERFORM settle_items USING go_judge.').replace('FORM settle_items.', 'FORM settle_items USING io_judge TYPE REF TO lif_judge.').replace('go_judge->judge( gv_gap )', 'io_judge->judge( gv_gap )'));
    const id = unitOf('SETTLE_ITEMS', p).id;
    const line = lineOf('go_judge->judge( gv_gap )');
    expect(logicOf(p)).toMatch(new RegExp(`" @cc-decision DISPATCH OF JUDGE \\(L${line}\\): .*does not say which class it is here`));
    const left = missingPoints(`" @cc-decision L${line} which class is the judge here?\n${SETTLE}`, region(id, p).points!);
    expect(left.map((x) => [x.line, x.kind])).toEqual([[line, 'dispatch']]);
  });
});

/** A generation with these bodies by routine, through the page's own verifier hook. */
async function generate(bodyOf: (unitId: string) => string): Promise<{ result: GenerationRunResult; prompts: string[] }> {
  const prompts: string[] = [];
  const model: FillModel = async (prompt) => {
    prompts.push(prompt);
    const ids = prep.fillUnits.map((u) => u.unitId).filter((id) => prompt.includes(`"unitId": "${id}"`) || prompt.includes(`"unitId":"${id}"`));
    return JSON.stringify({ units: ids.map((unitId) => ({ unitId, body: bodyOf(unitId), guards: {}, needs: [] })) });
  };
  const verify = createRunnerVerifier({ track: 'rap', candidate: (b) => candidateFiles(prep, b), units: prep.fillUnits.map((u) => ({ unitId: u.unitId, rules: [] })), original: originalCheckOf(prep) });
  const result = await runGeneration({ units: prep.fillUnits, plan: prep.plan.units, bundleOptions: { track: 'rap', program: prep.plan.program, context: 'TEST' }, model, guardBody: () => null, verify, budget: 48, sleep: async () => {} });
  return { result, prompts };
}
const good = (unitId: string): string => {
  const u = prep.plan.units.find((x) => x.id === unitId)!;
  if (unitId === 'U00') return RUN;
  if (u.routine === 'SETTLE_ITEMS') return SETTLE;
  if (u.kind === 'method') return `rv_state = COND #( WHEN abs( iv_gap ) <= gc_limit${u.rapName!.endsWith('_2') ? ' * 2' : ''} THEN 'P' ELSE 'E' ).`;
  return `mo_access->read_ekpo_by_ebeln( EXPORTING iv_ebeln = p_ebeln CHANGING ct_rows = gt_item ).\nIF when_g${String(lineOf("IF sy-subrc <> 0")).padStart(4, '0')}( iv_sy_subrc = COND #( WHEN gt_item IS NOT INITIAL THEN 0 ELSE 4 ) ) = abap_true.\n  RAISE EXCEPTION NEW ${REFUSED}( guard = '' text = 'No items' ).\nENDIF.`;
};

test.describe('a body is compared with its ABAP (F-29)', () => {
  test('a faithful body passes, written another way than the original', () => {
    const guard = guardBodyOf(prep);
    expect(prep.fillUnits.map((u) => guard(u.unitId, good(u.unitId), [])).filter(Boolean)).toEqual([]);
    const candidate = abapCheck(candidateFiles(prep, new Map(prep.fillUnits.map((u) => [u.unitId, good(u.unitId)]))));
    expect(candidate.ran && candidate.activation.activatable, JSON.stringify(candidate.ran ? candidate.findings.filter((f) => f.kind === 'syntax' || f.kind === 'parser') : candidate)).toBe(true);
    const o = originalCheckOf(prep)!(new Map(prep.fillUnits.map((u) => [u.unitId, good(u.unitId)])));
    expect(o.failures).toEqual([]);
    expect(o.count).toMatchObject({ kind: 'original', failed: 0, notRun: 0 });
    expect(o.count.passed).toBeGreaterThanOrEqual(4);
  });

  test('each point left out is named with its line: the calculation, the ASSERT, the decision, the message, the call', () => {
    const points = region(unitOf('SETTLE_ITEMS').id).points!;
    const without = (from: RegExp, to = '') => missingPoints(SETTLE.replace(from, to), points).map((p) => p.line);
    expect(without(/ {2}gv_gap = [^\n]*\n/)).toEqual([lineOf('gv_gap = gs_item-netwr')]);
    expect(without(/ {2}IF <ls_item>-rate[\s\S]*?ENDIF\.\n/)).toEqual([lineOf('ASSERT gs_item-rate')]);
    expect(without(/ {4}APPEND 'Gap found'[^\n]*\n/)).toEqual([lineOf("MESSAGE 'Gap found'")]);
    expect(without(/ {2}<ls_item>-factor [^\n]*\n/)).toContain(lineOf('gs_item-factor = '));
    // Two IFs on the state and nothing else, as in the reviewed package.
    const thin = "LOOP AT gt_item INTO gs_item.\n  IF gs_item-state = 'E'.\n    APPEND 'Gap found' TO mt_messages.\n  ENDIF.\nENDLOOP.";
    expect(missingPoints(thin, points).map((p) => p.line)).toEqual(expect.arrayContaining([lineOf('gv_gap = gs_item-netwr'), lineOf('ASSERT gs_item-rate'), lineOf('gs_item-factor = '), lineOf('gs_item-score = ')]));
    const run = region('U00').points!;
    expect(missingPoints(RUN.replace('settle_items( ).\n', ''), run).map((p) => [p.kind, p.method])).toEqual([['call', 'settle_items']]);
  });

  test('a call named at run time is a marked decision or a gap, never a comment alone', () => {
    const run = region('U00').points!;
    const comment = RUN.replace(/" @cc-decision L\d+ .*$/, '" Dynamic dispatch replaced by the logic');
    expect(missingPoints(RUN, run)).toEqual([]);
    expect(missingPoints(comment, run).map((p) => [p.line, p.kind])).toEqual([[DYNAMIC_LINE, 'dynamic']]);
    // An omission is not enough for a calculation, a call or a dynamic target.
    expect(missingPoints(RUN.replace('@cc-decision', '@cc-omitted'), run)).toHaveLength(1);
  });

  test('a generation with a gap goes back with the lines, and is partial with the lines named when it stays', async () => {
    const id = unitOf('SETTLE_ITEMS').id;
    const { result, prompts } = await generate((u) => (u === id ? SETTLE.replace(/ {2}gv_gap = [^\n]*\n/, '') : good(u)));
    const line = lineOf('gv_gap = gs_item-netwr');
    expect(prompts.some((p) => p.includes(`L${line} of the ABAP: not in the body and not marked`)), 'the repair round names the line').toBe(true);
    const pkg = assembleEngineLed(prep, result, { checks: [], budget: 48 });
    expect(pkg.summary.status).toBe('partial');
    expect(pkg.summary.failing).toEqual([{ unitId: id, title: expect.any(String), failure: expect.stringMatching(new RegExp(`^original: L${line} of the ABAP: not in the body`)) }]);
    expect(howBuiltLines({ ...(generationRecordOf({ path: 'engine-led', engine: pkg.summary, basis: [] }) as GenerationRecord), contextDigest: null }).join('\n'), 'STATUS.md names the line').toMatch(new RegExp(`Written, a check still fails: \`${id}\`[^\\n]*L${line} of the ABAP: not in the body`));
    // The server's own check of the stored package does not call it complete again.
    const lint = abaplintPackageCheck(pkg.files);
    expect(withAbaplint({ ...pkg.summary, status: 'not-activatable' as string, checks: [], notRun: [] }, { ...lint, activation: { ...lint.activation!, activatable: true } }).status).toBe('partial');
    const record = generationRecordOf({ path: 'engine-led', engine: pkg.summary, basis: [] }) as GenerationRecord;
    expect(incompleteGenerationOf(record, pkg.files)?.line).toBe(`Incomplete generation - 1 of ${prep.fillUnits.length} units failing`);
    const table = checksTable({ state: 'stored', abap: true, record: { ...record, engine: { ...record.engine!, checks: [{ kind: 'original', total: 5, passed: 4, failed: 1, notRun: 0, scope: 'fills' }] } }, lints: 0, lintLine: '', literals: 0, handTotal: 0, handOpen: 0 });
    expect(table.rows.find((r) => r.key === 'engine-original')).toMatchObject({ outcome: 'failed', says: expect.stringContaining(`Left out: ${id} L${line}.`) });
  });

  test('a generation without a gap stays complete', async () => {
    const { result } = await generate(good);
    const pkg = assembleEngineLed(prep, result, { checks: [], budget: 48 });
    expect(pkg.summary.failing).toEqual([]);
    expect(pkg.summary.status).toBe('complete');
  });

  test('a body of comments only is never a complete generation', async () => {
    const id = unitOf('LIF_JUDGE~JUDGE').id;
    const { result } = await generate(good);
    const units = result.units.map((u) => (u.unitId === id ? { ...u, body: '" The state is set by the logic' } : u));
    const pkg = assembleEngineLed(prep, { ...result, units }, { checks: [], budget: 48 });
    expect(pkg.summary.empty?.map((e) => e.unitId)).toEqual([id]);
    expect(pkg.summary.status).toBe('partial');
  });
});

/** A failed call that sets a state, a macro that writes a row and counts, a loop through a field symbol, a folded routine. */
const QUIET = `REPORT zmm_quiet_gaps.
TYPES: BEGIN OF ty_row,
         matnr TYPE mara-matnr,
         menge TYPE mseg-menge,
         price TYPE ekpo-netpr,
         state TYPE c LENGTH 1,
         score TYPE i,
       END OF ty_row.
DATA: gt_row   TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY,
      gs_row   TYPE ty_row,
      gt_trail TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY,
      gv_worth TYPE bseg-dmbtr,
      gv_text  TYPE string,
      gv_seen  TYPE i,
      gv_meth  TYPE string.
DEFINE note_row.
  APPEND VALUE #( matnr = &1 state = 'N' ) TO gt_trail.
  ADD 1 TO gv_seen.
END-OF-DEFINITION.
INTERFACE lif_rater.
  METHODS rate IMPORTING iv_worth TYPE bseg-dmbtr RETURNING VALUE(rv_state) TYPE char1 RAISING cx_static_check.
ENDINTERFACE.
CLASS lcl_rater DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_rater.
ENDCLASS.
CLASS lcl_rater IMPLEMENTATION.
  METHOD lif_rater~rate.
    rv_state = COND #( WHEN iv_worth > 100 THEN 'H' ELSE 'G' ).
  ENDMETHOD.
ENDCLASS.
DATA go_rater TYPE REF TO lif_rater.
DATA go_any TYPE REF TO object.
PARAMETERS p_matnr TYPE mara-matnr.

START-OF-SELECTION.
  go_rater = NEW lcl_rater( ).
  PERFORM read_rows.
  PERFORM rate_rows.
  PERFORM score_rows.
  PERFORM run_any.

FORM read_rows.
  SELECT matnr FROM mara INTO CORRESPONDING FIELDS OF TABLE gt_row WHERE matnr = p_matnr.
ENDFORM.

FORM rate_rows.
  LOOP AT gt_row INTO gs_row.
    gv_worth = gs_row-price * gs_row-menge.
    ASSERT gs_row-menge > 0.
    TRY.
        gs_row-state = go_rater->rate( gv_worth ).
      CATCH cx_static_check INTO DATA(lx_failed).
        gs_row-state = 'F'.
        gv_text = lx_failed->get_text( ).
    ENDTRY.
    IF gs_row-state = 'H'.
      note_row gs_row-matnr.
    ENDIF.
    MODIFY gt_row FROM gs_row.
  ENDLOOP.
ENDFORM.

FORM score_rows.
  DATA lv_at TYPE i.
  DO lines( gt_row ) TIMES.
    lv_at = sy-index.
    ASSIGN gt_row[ lv_at ] TO FIELD-SYMBOL(<row>).
    IF sy-subrc = 0.
      <row>-score = COND #( WHEN <row>-state = 'H' THEN 3 ELSE 1 ).
    ENDIF.
  ENDDO.
ENDFORM.

FORM run_any.
  gv_meth = 'POST'.
  TRY.
      CALL METHOD go_any->(gv_meth) EXPORTING iv_worth = gv_worth.
    CATCH cx_sy_dyn_call_error.
      gv_text = 'No such method'.
  ENDTRY.
ENDFORM.
`;

test.describe('a gap no statement of the draft points at (F-29)', () => {
  const p = prepareEngineLed({ source: QUIET, track: 'rap', program: null, decisions: [], contextText: '' }) as EngineLedPrepared & { ok: true };
  const at = (text: string) => QUIET.split('\n').findIndex((l) => l.includes(text)) + 1;
  const pointsAt = (line: number) => Object.values(p.scaffold.rap!.regions).find((r) => r.points?.some((x) => x.line === line))?.points ?? [];
  const lines = (body: string, points: ReturnType<typeof pointsAt>) => [...new Set(missingPoints(body, points).map((x) => x.line))];
  const RATED = `LOOP AT gt_row INTO gs_row.
  gv_worth = gs_row-price * gs_row-menge.
  ASSERT gs_row-menge > 0.
  TRY.
      gs_row-state = lif_rater_rate( gv_worth ).
    CATCH cx_static_check INTO DATA(lx_failed).
      gs_row-state = 'F'.
      gv_text = lx_failed->get_text( ).
  ENDTRY.
  IF gs_row-state = 'H'.
    APPEND VALUE #( matnr = gs_row-matnr state = 'N' ) TO gt_trail.
    gv_seen += 1.
  ENDIF.
  MODIFY gt_row FROM gs_row.
ENDLOOP.`;

  test('a state set where a call fails, and the text of the exception, are named when they are left out', () => {
    const points = pointsAt(at("gs_row-state = 'F'"));
    expect(lines(RATED, points)).toEqual([]);
    // A question about the value is not the value set.
    expect(lines(RATED.replace("gs_row-state = 'F'.", '').replace("state = 'H'.", "state = 'H' OR gs_row-state = 'F'."), points)).toEqual([at("gs_row-state = 'F'")]);
    expect(lines(RATED.replace(/ {6}gv_text = [^\n]*\n/, ''), points)).toEqual([at('gv_text = lx_failed')]);
  });

  test('what a macro writes and counts is compared at the line that calls it, and the function is told what it stands for', () => {
    const line = at('  note_row gs_row-matnr');
    const points = pointsAt(line);
    expect(lines(RATED.replace("state = 'N'", 'state = gs_row-state'), points)).toEqual([line]);
    expect(lines(RATED.replace('gv_seen += 1.', ''), points)).toEqual([line]);
    const unit = p.plan.units.find((u) => u.abap.some((a) => line >= a.lineStart && line <= a.lineEnd))!;
    expect(p.scaffold.rap!.unitTypes[unit.id]).toMatch(new RegExp(`L${line} APPEND VALUE #\\( matnr = gs_row-matnr state = 'N' \\) TO gt_trail\\. ADD 1 TO gv_seen`));
  });

  test('a call named at run time in a routine that runs inside the main one is a gap when nothing says it', () => {
    const line = at('CALL METHOD go_any');
    expect(lines('read_rows( ).', pointsAt(line))).toContain(line);
  });

  test('a loop through a field symbol raises nothing', () => {
    const points = pointsAt(at('<row>-score = COND')).filter((x) => x.line >= at('FORM score_rows') && x.line <= at('<row>-score = COND'));
    expect(points.length).toBeGreaterThan(0);
    expect(lines(`DO lines( gt_row ) TIMES.
  ASSIGN gt_row[ sy-index ] TO FIELD-SYMBOL(<row>).
  IF sy-subrc = 0.
    <row>-score = COND #( WHEN <row>-state = 'H' THEN 3 ELSE 1 ).
  ENDIF.
ENDDO.`, points)).toEqual([]);
  });
});

test.describe('what is not checked and not finished is named', () => {
  test('files abaplint has no parser for are counted by format, each with its reason (F-08)', () => {
    const files = [...prep.scaffold.files, { path: 'src/zr_a.bdef.asbdef', content: 'managed;' }, { path: 'src/zr_b.bdef.asbdef', content: 'managed;' }, { path: 'src/zr_a.dcls.asdcls', content: 'define role zr_a { }' }];
    const said = abaplintCheckEntries(abaplintPackageCheck(files)).notRun.find((n) => n.kind === 'abaplint-unread')!.reason;
    expect(said).toContain('so nothing here checked them');
    for (const [format, why] of [['bdef.asbdef', 'only the entity names'], ['dcls.asdcls', 'no parser for access controls'], ['srvd.srvdsrv', 'no parser for service definitions']]) {
      expect(said).toMatch(new RegExp(`\\d+ ${format.replace('.', '\\.')} \\([^)]*${why}`));
    }
  });

  test('every method that only raises or is empty is named, one that is empty on purpose is not (F-16)', () => {
    const names = Array.from({ length: 9 }, (_, i) => `read_t${i}`);
    const cls = [
      'CLASS zcl_x IMPLEMENTATION.',
      ...names.flatMap((n) => [`  METHOD ${n}.`, '    RAISE EXCEPTION NEW zcx_x( ).', '  ENDMETHOD.']),
      '  METHOD convert.', '    " to do', '  ENDMETHOD.',
      '  METHOD keep_writes.', '    " Nothing to connect: in a run of the business object lcl_save_buffer does it.', '  ENDMETHOD.',
      'ENDCLASS.',
    ].join('\n');
    const reasons = abapOpenReasons('src/zcl_x.clas.abap', cls, null).join(' ');
    for (const n of names) expect(reasons).toContain(n);
    expect(reasons).toContain('1 method has an empty body and does nothing yet (convert)');
    expect(reasons).not.toContain('keep_writes');
  });
});

test.describe('before SAP data is written: interface, authorization, lock, save', () => {
  const program = (body: string) => `REPORT zmm_touch.\nPARAMETERS p_ebeln TYPE ekpo-ebeln.\nDATA gs_po TYPE ekpo.\nSTART-OF-SELECTION.\n  PERFORM touch.\nFORM touch.\n${body}\nENDFORM.\n`;
  const scaffolded = (source: string) => {
    const made = prepareEngineLed({ source, track: 'rap', program: null, decisions: [], contextText: '' });
    if (!made.ok) throw new Error(made.reason);
    return made.scaffold.files;
  };
  const accessOf = (files: ReturnType<typeof scaffolded>) => files.find((f) => f.path.endsWith('_access.clas.abap') && f.path.includes('zcl_'))!.content;
  const LOCKED = program(`  AUTHORITY-CHECK OBJECT 'M_BEST_EKO' ID 'ACTVT' FIELD '02'.
  SELECT SINGLE FOR UPDATE * FROM ekpo INTO gs_po WHERE ebeln = p_ebeln.
  UPDATE ekpo SET loekz = 'L' WHERE ebeln = p_ebeln.
  DELETE FROM eket WHERE ebeln = p_ebeln.
  COMMIT WORK AND WAIT.
  IF sy-subrc <> 0.
    ROLLBACK WORK.
  ENDIF.`);
  const at = (source: string, text: string) => source.split('\n').findIndex((l) => l.includes(text)) + 1;

  test('STATUS.md has a row for each writing method, with the lines of the original', () => {
    const facts = deliveryFactsOf({ id: 'p', name: 'ZMM_TOUCH', legacyCode: LOCKED } as unknown as HandoverProject, {
      phases: [], rules: ruleFactsFromSource(LOCKED, undefined, 'v3.9.0'),
      score: { signed: null, edition: null, rule: 'custom-writes-charged', engineVersion: null, model: null, unread: null },
      generatedAt: '2026-12-30T00:00:00Z', appVersion: 'v3.9.3', referenceSection: '', documentationFromEngine: true,
    });
    const out = finishDeliveryPackage({ entries: scaffolded(LOCKED), facts: { ...facts, route: 'abap-cloud' } as DeliveryFacts, layout: 'package' });
    const status = out.files.find((f) => f.path === 'STATUS.md')!.content;
    const rows = status.slice(status.indexOf('## Before SAP data is written')).split('\n## ')[0].split('\n').filter((l) => l.startsWith('| `'));
    expect(rows).toHaveLength(2);
    const change = rows.find((r) => r.includes('changes EKPO'))!;
    const line = at(LOCKED, 'UPDATE ekpo');
    expect(change).toContain(`changes EKPO, L${line} |`);
    expect(change).toContain('A released interface that makes this change.');
    expect(change).toContain(`AUTHORITY-CHECK at L${at(LOCKED, 'AUTHORITY-CHECK')}: decide whether it covers this change`);
    expect(change).toContain(`The original locks EKPO (SELECT ... FOR UPDATE at L${at(LOCKED, 'FOR UPDATE')})`);
    expect(change).toContain(`COMMIT WORK AND WAIT at L${at(LOCKED, 'COMMIT')}, ROLLBACK WORK at L${at(LOCKED, 'ROLLBACK')}`);
    // A lock on one table is not said of another.
    expect(rows.find((r) => r.includes('deletes from EKET'))).toContain('The original takes no lock on EKET.');
  });

  test('the lock stands in the writing methods and in the read that takes it', () => {
    const methods = accessOf(scaffolded(LOCKED)).split(/^ {2}METHOD /m).slice(1);
    expect(methods.filter((m) => m.includes('@cc-open LOCK:')).map((m) => /~(read|update|delete|write)/.exec(m)![1]).sort()).toEqual(['delete', 'read', 'update']);
    for (const l of methods.join('').split('\n')) expect(l.length).toBeLessThanOrEqual(255);
    expect(abapCheck(scaffolded(LOCKED))).toMatchObject({ ran: true, activation: { activatable: true } });
  });

  test('no lock and no check in the original is said, a lock object is named and not matched to the table', () => {
    const bare = program("  UPDATE ekpo SET loekz = 'L' WHERE ebeln = p_ebeln.");
    const said = beforeWriteLines(scaffolded(bare), []).join('\n');
    expect(said).toContain('Not checked in the original: decide.');
    expect(said).toContain('The original takes no lock on EKPO.');
    expect(said).toContain('no COMMIT WORK or ROLLBACK WORK of its own');
    const enqueued = program("  CALL FUNCTION 'ENQUEUE_EMEKKOE' EXPORTING ebeln = p_ebeln.\n  UPDATE ekpo SET loekz = 'L' WHERE ebeln = p_ebeln.");
    expect(beforeWriteLines(scaffolded(enqueued), []).join('\n')).toContain(`takes a lock with ENQUEUE_EMEKKOE at L${at(enqueued, 'ENQUEUE')}. Check that it covers EKPO`);
  });

  test('a program that writes no SAP data has no section, nor has a package from before', () => {
    expect(beforeWriteLines(scaffolded(program('  SELECT SINGLE * FROM ekpo INTO gs_po WHERE ebeln = p_ebeln.')), [])).toEqual([]);
    const older = scaffolded(LOCKED).map((f) => ({ ...f, content: f.content.replace(/^.*@cc-open LOCK:.*\n/gm, '') }));
    expect(beforeWriteLines(older, [])).toEqual([]);
  });

  test('a view that only reads is never offered for a change', () => {
    const files = scaffolded(LOCKED).map((f) => ({ ...f, content: f.content.replace(/( *)" @cc-open LOCK:/g, "$1\" Clean-Core.io's catalog names I_PurchaseOrderItem (OData API) for this data: confirm.\n$1\" @cc-open LOCK:") }));
    expect(beforeWriteLines(files, []).join('\n')).toContain('A released interface that makes this change. I_PurchaseOrderItem only reads.');
  });
});

test.describe('a call by a name the program fixes, and a list with a click block', () => {
  const program = (type: string, name: string, extra = '') => `REPORT zfi_named.
DATA: gt_item TYPE STANDARD TABLE OF ekpo, gs_item TYPE ekpo, gv_state TYPE char1.
INTERFACE lif_judge.
  METHODS judge IMPORTING iv_gap TYPE i RETURNING VALUE(rv_state) TYPE char1.
ENDINTERFACE.
CLASS lcl_one DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_judge.${extra}
ENDCLASS.
CLASS lcl_one IMPLEMENTATION.
  METHOD lif_judge~judge.
    rv_state = COND #( WHEN iv_gap > 10 THEN 'B' ELSE 'P' ).
  ENDMETHOD.
ENDCLASS.
DATA go_one TYPE REF TO ${type}.

START-OF-SELECTION.
  CREATE OBJECT go_one TYPE lcl_one.
  PERFORM named.
  PERFORM show.
  PERFORM after.

FORM named.
  DATA lv_meth TYPE string.
  lv_meth = ${name}.
  CALL METHOD go_one->(lv_meth) EXPORTING iv_gap = 11 RECEIVING rv_state = gv_state.
ENDFORM.

FORM show.
  LOOP AT gt_item INTO gs_item.
    AT NEW ebeln.
      ULINE.
    ENDAT.
    WRITE: / gs_item-ebelp.
  ENDLOOP.
  AT HOTSPOT.
    WRITE: / 'Details', gs_item-ebeln.
  ENDAT.
ENDFORM.

FORM after.
  DELETE FROM zfi_done WHERE ebeln = gs_item-ebeln.
ENDFORM.
`;
  const at = (src: string) => src.split('\n').findIndex((l) => l.includes('CALL METHOD go_one->')) + 1;
  const unitWith = (p: EngineLedPrepared, line: number) => p.plan.units.find((u) => p.scaffold.rap!.regions[u.id] && u.abap.some((a) => line >= a.lineStart && line <= a.lineEnd))!;

  test('the name is known: the function is told which method it is', () => {
    for (const src of [program('lif_judge', "'JUDGE'"), program('lcl_one', "'LIF_JUDGE~JUDGE'"), program('lcl_one', "'JUDGE'", '\n    ALIASES judge FOR lif_judge~judge.')]) {
      const p = prepared(src);
      const item = region(unitWith(p, at(src)).id, p).checklist!.find((i) => i.line === at(src));
      expect(item?.call, src.slice(0, 40)).toContain('lif_judge_judge( ... )');
      expect(logicOf(p)).not.toContain('CALL BY NAME');
    }
  });

  test('a class that has the method only through its interface: the call cannot work, and the frame says so with the decision', () => {
    const src = program('lcl_one', "'JUDGE'");
    const p = prepared(src);
    expect(logicOf(p)).toMatch(new RegExp(`@cc-decision CALL BY NAME \\(L${at(src)}\\): call lif_judge_judge\\( \\) here, or leave it out\\? The name is always 'JUDGE' .* only as LIF_JUDGE~JUDGE: .* CX_SY_DYN_CALL_ILLEGAL_METHOD`));
    expect((region(unitWith(p, at(src)).id, p).points ?? []).filter((x) => x.kind === 'dynamic')).toEqual([]);
  });

  test('a name the program does not fix stays a gap', () => {
    const src = program('lcl_one', 'sy-uname');
    const p = prepared(src);
    expect(logicOf(p)).not.toContain('CALL BY NAME');
    expect((region(unitWith(p, at(src)).id, p).points ?? []).map((x) => x.kind)).toContain('dynamic');
  });

  test('a list with groups and a click block is written by the engine, and keeps the last row for the next step', () => {
    const p = prepared(program('lif_judge', "'JUDGE'").replace('    WRITE: / gs_item-ebelp.\n', Array.from({ length: 12 }, () => '    WRITE: / gs_item-ebelp.\n').join('')));
    const body = new RegExp(`METHOD ${unitOf('SHOW', p).rapName ?? 'show'}\\.([\\s\\S]*?)ENDMETHOD\\.`).exec(logicOf(p))![1];
    expect(body).toContain('Written by the engine');
    expect(body).toContain('gs_item = gt_item[ lines( gt_item ) ].');
    expect(body).toMatch(/what a click in the list shows/);
    expect(p.fillUnits.map((u) => u.unitId)).not.toContain(unitOf('SHOW', p).id);
  });
});
