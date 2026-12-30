import { expect, test } from '@playwright/test';
import { buildProcessFactsFor } from '../lib/abap/process-facts';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { deriveBusinessRules, type BusinessRule } from '../lib/abap/business-rule-set';
import { explainBusinessRules } from '../lib/abap/business-rule-set-explain';
import { joinIncludeSources, type IncludeSource } from '../lib/abap/include-resolution';
import { gapsOfRun } from '../lib/abap/gaps-of-run';
import { patternPredicate, patternPredicateNot } from '../lib/abap/plain-language';
import { deriveEngineCasesFor } from '../lib/engine-case-provenance';
import { findingsOfWorklistItem, NOT_REACHED, reachedCell, reachNote, REACH_NOT_RECORDED } from '../lib/finding-reach';
import { findingsWorklist } from '../lib/findings-worklist';
import { generateFindingsCsv } from '../lib/audit-pack';
import { handoverFindings } from '../lib/analysis-handover';
import type { Project } from '../lib/types';

/**
 * Engine 3.9.1 — the findings of a test on delivery packages (F-20 to F-23, F-25). Every case is a small ABAP of its
 * own; what an engine before 3.9.1 reads is asserted beside what changed.
 */

const NEW = '3.9.1';
const OLD = '3.9.0';
const abap = (body: string) => `REPORT zt.\n${body.trim()}\n`;
const rulesAt = (source: string, version = NEW) => deriveBusinessRules(source, version).rules;
const labels = (source: string, version = NEW) => rulesAt(source, version).map((r) => r.label);
const explain = (source: string, version = NEW) => explainBusinessRules(source, deriveBusinessRules(source, version), buildProcessFactsFor(source, version), version);
const casesOf = (source: string, version = NEW) => deriveEngineCasesFor(source, rulesAt(source, version), version);
const caseOf = (source: string, rule: BusinessRule) => casesOf(source).cases.find((c) => c.name.startsWith(`${rule.id}:`));

/* ------------------------------------------------------------------- F-20 */

const TOLERANCES = abap(`
CONSTANTS: gc_eur TYPE waers VALUE 'EUR', gc_tol_eur TYPE p DECIMALS 2 VALUE '100.00', gc_tol_usd TYPE p DECIMALS 2 VALUE '120.00'.
DATA: gs_item TYPE bseg, lv_diff TYPE p DECIMALS 2.
START-OF-SELECTION.
  PERFORM settle.
FORM settle.
  IF gs_item-waers = gc_eur AND lv_diff > gc_tol_eur AND gs_item-kursf > 0.
    PERFORM post_rounding.
  ELSEIF gs_item-waers = 'USD' AND lv_diff > gc_tol_usd AND gs_item-kursf > 0.
    PERFORM post_rounding.
  ENDIF.
ENDFORM.
FORM post_rounding.
  UPDATE zrounding SET amount = lv_diff WHERE belnr = gs_item-belnr.
ENDFORM.`);

test.describe('F-20: a branch that tests another value is a rule of its own', () => {
  test('two branches of one IF chain are two rules, each with its question and its case', () => {
    const rules = rulesAt(TOLERANCES);
    const eur = rules.find((r) => r.label.includes('gc_tol_eur'))!;
    const usd = rules.find((r) => r.label.includes('gc_tol_usd'))!;
    expect(eur.id).not.toBe(usd.id);
    expect(eur.parameters.flatMap((p) => p.values)).not.toContain('120.00');
    expect(usd.parameters.flatMap((p) => p.values)).not.toContain('100.00');
    const said = explain(TOLERANCES);
    expect(said.questions.filter((q) => q.ruleIds.includes(eur.id)).map((q) => q.ruleIds)).toEqual([[eur.id]]);
    expect(said.questions.find((q) => q.ruleIds.includes(usd.id))!.statement.text).toContain('USD');
    expect(said.rules.find((r) => r.id === eur.id)!.protects.text).toContain('currency EUR, difference above');
    expect(said.rules.find((r) => r.id === eur.id)!.where.text).toBe('In the step “Settlement”.');
    expect(caseOf(TOLERANCES, eur)).toBeDefined();
    expect(caseOf(TOLERANCES, usd)).toBeDefined();
  });

  test('the same test written twice stays one rule, also through a constant', () => {
    const twice = abap(`
CONSTANTS gc_open TYPE c VALUE 'O'.
PARAMETERS p_stat TYPE c.
START-OF-SELECTION.
  IF p_stat = gc_open.
    PERFORM a.
  ENDIF.
  IF p_stat = gc_open.
    PERFORM a.
  ENDIF.
FORM a.
  WRITE 'x'.
ENDFORM.`);
    expect(labels(twice)).toEqual(['p_stat = gc_open']);
    // Filters that share a fixed value are one selection.
    const filters = abap(`
CONSTANTS gc_versn TYPE versn VALUE '000'.
DATA: gt TYPE TABLE OF cosp, p_kokrs TYPE kokrs.
START-OF-SELECTION.
  SELECT * FROM cosp INTO TABLE gt WHERE versn = gc_versn AND objnr = p_kokrs.
  SELECT * FROM coss INTO TABLE gt WHERE versn = gc_versn AND gjahr = '2020'.`);
    expect(labels(filters)).toHaveLength(1);
  });

  test('a rule keeps the number 3.9.0 gave it, the split ones come after all others', () => {
    const before = rulesAt(TOLERANCES, OLD);
    const joined = before.find((r) => r.label.includes('gc_tol_eur'))!;
    expect(joined.parameters.flatMap((p) => p.values)).toContain('120.00');
    const after = rulesAt(TOLERANCES);
    expect(after.find((r) => r.label === joined.label)!.id).toBe(joined.id);
    expect(after.find((r) => r.label.includes('gc_tol_usd'))!.id > before[before.length - 1].id).toBe(true);
  });

  test('a screen condition that also asks for a business value is a rule, one that only sets up the screen is none', () => {
    const screen = abap(`
PARAMETERS p_stat TYPE c.
AT SELECTION-SCREEN OUTPUT.
  LOOP AT SCREEN.
    IF screen-group1 = 'VAL' AND p_stat <> 'N'.
      screen-input = 0.
    ENDIF.
    IF screen-name = 'P_STAT'.
      screen-input = 1.
    ENDIF.
    MODIFY SCREEN.
  ENDLOOP.`);
    expect(labels(screen)).toEqual(["screen-group1 = 'VAL' AND p_stat <> 'N'"]);
    expect(labels(screen, OLD)).toEqual([]);
  });

  test('a branch that only chooses a class says which', () => {
    const chooses = abap(`
PARAMETERS p_land TYPE land1.
DATA go_partner TYPE REF TO zif_partner.
START-OF-SELECTION.
  CASE p_land.
    WHEN 'CH'.
      CREATE OBJECT go_partner TYPE lcl_partner_ch.
    WHEN OTHERS.
      CREATE OBJECT go_partner TYPE lcl_partner_std.
  ENDCASE.`);
    const holds = (v: string) => explain(chooses, v).rules[0].sides!.holds.text;
    expect(holds(NEW)).toContain('uses the class LCL_PARTNER_CH');
    expect(explain(chooses).rules[0].sides!.otherwise.text).toContain('uses the class LCL_PARTNER_STD');
    expect(holds(OLD)).toContain('nothing a business reader would see');
  });
});

/* ------------------------------------------------------------------- F-21 */

const EXTRACT = abap(`
DATA: gt TYPE TABLE OF bseg WITH HEADER LINE, c1 TYPE cursor, lv_n TYPE i.
START-OF-SELECTION.
  OPEN CURSOR c1 FOR SELECT * FROM bseg WHERE bukrs = 'DE01'.
  LOOP AT gt WHERE gsber BETWEEN '1000' AND '1999'.
    lv_n = 1.
  ENDLOOP.
  DELETE gt WHERE blart LIKE 'Z_%'.
  SELECT * FROM bkpf INTO TABLE gt WHERE blart IN ( 'KR', 'KG' ).`);

test.describe('F-21: a rule in a filter has an engine case', () => {
  const stepsOf = (part: string) => {
    const rule = rulesAt(EXTRACT).find((r) => r.label.includes(part))!;
    return caseOf(EXTRACT, rule)!.engineCase!.examples!;
  };

  test('a matching and a non-matching record, with what the statement does with each', () => {
    const cursor = stepsOf('bukrs');
    expect(cursor.map((e) => e.input)).toEqual(["BUKRS = 'DE01'", "BUKRS = 'XXXX'"]);
    expect(cursor[0].expected).toContain('the original reads the record');
    expect(cursor[1].expected).toContain('leaves it out');
    const loop = stepsOf('gsber');
    expect(loop[0]).toEqual({ input: "GSBER = '0999'", expected: expect.stringContaining('the loop runs no pass for it') });
    expect(loop.some((e) => e.expected.includes('runs a pass'))).toBe(true);
    const deleted = stepsOf('blart LIKE');
    expect(deleted[0]).toEqual({ input: "BLART = 'ZX'", expected: expect.stringContaining('the original deletes the record') });
    expect(stepsOf('blart IN').map((e) => e.input)).toEqual(["BLART = 'KR'", "BLART = 'XX'"]);
  });

  test('no rule of a filter is told that nothing reads it; a constant nothing reads still is', () => {
    expect(casesOf(EXTRACT).rulesWithoutCase).toEqual([]);
    const unused = abap(`CONSTANTS gc_land TYPE land1 VALUE 'CH'.\nSTART-OF-SELECTION.\n  WRITE 'x'.`);
    expect(casesOf(unused).rulesWithoutCase!.map((r) => r.reason).join()).toContain('no condition of the original reads it');
    const expression = abap(`PARAMETERS p_land TYPE land1.\nDATA lv_rate TYPE i.\nSTART-OF-SELECTION.\n  lv_rate = COND #( WHEN p_land = 'DE' THEN 19 ELSE 0 ).`);
    expect(casesOf(expression).rulesWithoutCase!.map((r) => r.reason).join()).toContain('decides a value inside an expression');
  });

  test('3.9.0 gives the reason it gave', () => {
    expect(casesOf(EXTRACT, OLD).rulesWithoutCase!.length).toBe(rulesAt(EXTRACT, OLD).length);
    expect(casesOf(EXTRACT, OLD).rulesWithoutCase![0].reason).toContain('no condition of the original reads it');
  });
});

/* ------------------------------------------------------------------- F-22 */

const RANGE = abap(`
TABLES bseg.
DATA gt TYPE TABLE OF bseg.
RANGES r_belnr FOR bseg-belnr.
START-OF-SELECTION.
  r_belnr-sign = 'I'.
  r_belnr-option = 'CP'.
  r_belnr-low = '+1234'.
  APPEND r_belnr.
  SELECT * FROM bseg INTO TABLE gt WHERE belnr IN r_belnr.`);

const filled = (fill: string, decl = 'DATA r_x TYPE RANGE OF bukrs.') => abap(`
DATA gt TYPE TABLE OF bseg.
${decl}
START-OF-SELECTION.
${fill}
  SELECT * FROM bseg INTO TABLE gt WHERE bukrs IN r_x.`);

test.describe('F-22: a range the code fills with fixed values is a rule', () => {
  test('the header line of RANGES, with its pattern in words, its lines and its case', () => {
    const [rule, ...more] = rulesAt(RANGE);
    expect(more).toEqual([]);
    expect(rule.label).toBe("belnr CP '+1234'");
    const fill = rule.sentences.find((s) => s.key === 'range-filled')!;
    expect(fill.text).toContain('r_belnr');
    expect(fill.anchors.map((a) => [a.lineStart, a.lineEnd])).toEqual([[6, 9]]);
    expect(explain(RANGE).rules[0].protects.text).toContain('the document number is any one character followed by 1234');
    expect(caseOf(RANGE, rule)!.engineCase!.examples!.map((e) => e.input)).toEqual(["BELNR = 'X1234'", "BELNR = 'XXXXX'"]);
    expect(rulesAt(RANGE, OLD)).toEqual([]);
  });

  test('every way to write the rows', () => {
    const cases: Array<[string, string, string?]> = [
      ["  r_x = VALUE #( ( sign = 'I' option = 'EQ' low = '1000' ) ).", "bukrs = '1000'"],
      ["  r_x = VALUE #( sign = 'I' option = 'EQ' ( low = '1000' ) ( low = '2000' ) ).", "bukrs IN ( '1000', '2000' )"],
      ["  r_x = VALUE #( ( sign = 'I' option = 'BT' low = '1000' high = '1999' ) ).", "bukrs BETWEEN '1000' AND '1999'"],
      ["  APPEND VALUE #( sign = 'E' option = 'EQ' low = '9999' ) TO r_x.", "bukrs <> '9999'"],
      ["  ls-sign = 'I'. ls-option = 'EQ'. ls-low = '1000'. APPEND ls TO r_x.\n  ls-sign = 'E'. ls-option = 'CP'. ls-low = '9*'. INSERT ls INTO TABLE r_x.", "bukrs = '1000' AND bukrs NP '9*'", "DATA: r_x TYPE RANGE OF bukrs, ls LIKE LINE OF r_x."],
      ["  r_x = 'IEQ1000'. APPEND r_x.", "bukrs = '1000'", 'RANGES r_x FOR bseg-bukrs.'],
      ["  r_x(3) = 'IEQ'. r_x-low = gc_de. APPEND r_x.", 'bukrs = gc_de', "CONSTANTS gc_de TYPE bukrs VALUE 'DE01'.\nRANGES r_x FOR bseg-bukrs."],
    ];
    for (const [fill, label, decl] of cases) expect(labels(filled(fill, decl)), fill).toEqual([label]);
  });

  test('a range filled anew holds only its last rows; one filled under a condition says so', () => {
    expect(labels(filled("  r_x = VALUE #( ( sign = 'I' option = 'EQ' low = '1000' ) ).\n  CLEAR r_x.\n  r_x = VALUE #( ( sign = 'I' option = 'EQ' low = '2000' ) )."))).toEqual(["bukrs = '2000'"]);
    const maybe = filled("  IF p_x = 'X'.\n    r_x = VALUE #( ( sign = 'I' option = 'EQ' low = '1000' ) ).\n  ENDIF.", 'PARAMETERS p_x AS CHECKBOX.\nDATA r_x TYPE RANGE OF bukrs.');
    const rule = rulesAt(maybe).find((r) => r.label === "bukrs = '1000'")!;
    expect(rule.sentences.find((s) => s.key === 'range-filled')!.text).toContain('only under the condition on line 6');
    expect(explain(maybe).rules.find((r) => r.id === rule.id)!.protects.text).toContain('only when the condition on line 6 holds');
  });

  test('what the user enters or data fills is no rule; what is excluded in the code still is', () => {
    expect(labels(filled('  WRITE sy-datum.', 'TABLES bseg.\nSELECT-OPTIONS r_x FOR bseg-bukrs.'))).toEqual([]);
    expect(labels(filled("  r_x = VALUE #( ( sign = 'I' option = 'EQ' low = p_b ) ).", 'PARAMETERS p_b TYPE bukrs.\nDATA r_x TYPE RANGE OF bukrs.'))).toEqual([]);
    expect(labels(filled("  r_x = VALUE #( ( sign = 'I' option = 'EQ' low = '1000' ) ).\n  SELECT 'I' 'EQ' bukrs FROM t001 APPENDING TABLE r_x."))).toEqual([]);
    expect(labels(filled("  SELECT 'I' 'EQ' bukrs FROM t001 INTO TABLE r_x.\n  APPEND VALUE #( sign = 'E' option = 'EQ' low = '9999' ) TO r_x."))).toEqual(["bukrs IN r_x AND bukrs <> '9999'"]);
  });

  test('patterns in words', () => {
    const said = { '+1234': 'is any one character followed by 1234', 'Z9*': 'starts with Z9', '*X': 'ends with X', '*DUMMY*': 'contains DUMMY', 'A++': 'is A followed by any 2 characters', '#+1*': 'starts with +1', RE: 'is RE' };
    for (const [pattern, words] of Object.entries(said)) expect(patternPredicate(pattern)).toBe(words);
    expect(patternPredicateNot('Z*')).toBe('does not start with Z');
    expect(patternPredicateNot('+1')).toBe('is not any one character followed by 1');
  });
});

/* ------------------------------------------------------------------- F-23 */

const MAIN = { name: 'zmain.abap', content: 'REPORT zmain INCLUDES zmain_sub zmain_top.\nSTART-OF-SELECTION.\n  PERFORM a.\n' };
const SUB = { name: 'zmain_sub.abap', content: 'FORM a.\n  add_log 1.\nENDFORM.\n' };
const TOP = { name: 'zmain_top.abap', content: 'DEFINE add_log.\n  gv_n = gv_n + &1.\nEND-OF-DEFINITION.\nDATA gv_n TYPE i.\n' };

test.describe('F-23: files nobody names are joined declarations first', () => {
  const macroGaps = (source: string, version = NEW) => gapsOfRun(source, version);

  const join = (...files: Array<{ name: string; content: string }>) => {
    const sources = files.map((x) => ({ object: x.name.replace('.abap', '').toUpperCase(), file: x.name, text: x.content }) as IncludeSource);
    return joinIncludeSources(sources[0], new Map(sources.map((s) => [s.object, s])), sources.slice(1));
  };

  test('declarations stand before the routines, everything else in upload order', () => {
    const joined = join(MAIN, SUB, TOP);
    expect(joined.source.indexOf('DEFINE add_log')).toBeLessThan(joined.source.indexOf('\nFORM a'));
    const forms = join(MAIN, { name: 'b.abap', content: 'FORM b.\nENDFORM.\n' }, { name: 'a.abap', content: 'FORM a.\nENDFORM.\n' });
    expect(forms.source.indexOf('\nFORM b')).toBeLessThan(forms.source.indexOf('\nFORM a'));
    expect(JSON.stringify(macroGaps(joined.source))).not.toMatch(/macro/i);
  });

  test('a macro used before its definition is not called undefined; one defined nowhere is', () => {
    const late = `${MAIN.content}${SUB.content}${TOP.content}`;
    expect(JSON.stringify(macroGaps(late))).toContain('Macro used before its definition');
    expect(JSON.stringify(macroGaps(late))).not.toContain('Macro not defined');
    expect(JSON.stringify(macroGaps(late, OLD))).toContain('Macro not defined in this source');
    expect(JSON.stringify(macroGaps(`${MAIN.content}${SUB.content}`))).toContain('Macro not defined in this source');
  });
});

/* ------------------------------------------------------------------- F-25 */

const DEAD = abap(`
DATA gs TYPE bseg.
START-OF-SELECTION.
  MODIFY zown FROM gs.
FORM never.
  UPDATE bseg FROM gs.
ENDFORM.`);

test.describe('F-25: a list of findings says which stand in code no run reaches', () => {
  const evidence = buildAbapEvidence(DEAD, 'zt.abap', 'private', undefined, OLD).findings;
  const worklist = findingsWorklist(evidence, 'zt.abap');
  const project = (engineVersion: string, list: unknown = evidence) =>
    ({ worklist, evidenceReport: list, dataCoupling: [], auditMetadata: { modelCard: { engineVersion } } }) as unknown as Project;

  test('the findings file of the package has a column for it, at the end', () => {
    const [head, ...rows] = generateFindingsCsv(project(OLD)).trim().split('\n');
    expect(head).toBe('Kind,Item,Severity,Location,Access Type,Is Custom,Recommendation,Reached by a run');
    const dead = rows.find((r) => r.includes('BSEG'))!;
    expect(dead).toContain('No: code no run reaches');
    expect(rows.find((r) => r.includes('ZOWN'))!).toMatch(/"Yes"$/);
  });

  test('a run signed before the engine read this says so instead of yes', () => {
    const plain = evidence.map(({ uncalled: _u, unreachable: _v, ...f }) => f);
    const rows = generateFindingsCsv(project('3.0.9', plain)).trim().split('\n').slice(1);
    expect(rows.every((r) => r.endsWith(`"${REACH_NOT_RECORDED}"`))).toBe(true);
  });

  test('a row that stands for several places names the lines, and the report carries the remark', () => {
    const at = (lineStart: number, dead: boolean) => ({ lineStart, ...(dead ? { uncalled: { routine: 'X' } } : {}) });
    expect(reachedCell([at(3, false), at(9, true)], NEW)).toBe('In part: line 9 in code no run reaches');
    expect(reachedCell([at(9, true)], NEW)).toBe(NOT_REACHED);
    expect(reachNote([at(3, false)])).toBe('');
    const row = handoverFindings(evidence, OLD).find((r) => r.object === 'BSEG')!;
    expect([row.reached, row.reachNote]).toEqual([NOT_REACHED, 'code no run reaches']);
    for (const item of worklist) expect(findingsOfWorklistItem(item, evidence).length).toBeGreaterThan(0);
  });
});
