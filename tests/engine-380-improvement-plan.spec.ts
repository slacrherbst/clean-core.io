import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { routeDrivers, routeExtensibility } from '../lib/abap/extensibility-router';
import { deriveBusinessRules } from '../lib/abap/business-rule-set';
import { buildProcessFacts } from '../lib/abap/process-facts';
import { withoutNativeSchemas } from '../lib/abap/input-hygiene';
import { ENGINE_READS_380_FROM, engineReads380Apply } from '../lib/abap/engine-reads-380-gate';
import { REACHED_CODE_ONLY_FROM, scoreRuleFor } from '../lib/score-rule';
import { scoreBreakdown } from '../lib/clean-core-score';
import { buildNfrSet, nfrSetIsCurrent } from '../lib/non-functional-requirements';
import { scoreHeroModel } from '../lib/score-hero';

/** The four readings of engine 3.8.0 (`lib/abap/engine-reads-380-gate.ts`), each against 3.7.2, which keeps its own. */
const NEW = ENGINE_READS_380_FROM;
const OLD = '3.7.2';

const evidenceOf = (source: string, engine: string) => buildAbapEvidence(source, 'z.abap', 'private', undefined, engine);
const routeOf = (source: string, engine: string) => routeExtensibility(evidenceOf(source, engine), 'private', engine);
const writesOf = (source: string, engine: string) =>
  evidenceOf(source, engine).findings.filter((f) => f.kind.endsWith('-table-write')).map((f) => `${f.kind} ${f.objectName}`);
/** The constants the register calls unused. */
const unusedOf = (source: string, engine: string) =>
  deriveBusinessRules(source, engine).rules
    .filter((r) => r.typeBasis.length > 0 && r.typeBasis.every((t) => t.basis === 'declaration-only'))
    .flatMap((r) => r.parameters.map((p) => (p.subject ?? '').toUpperCase()));

test('the gate opens at 3.8.0, for the readings and the score alike', () => {
  expect(engineReads380Apply('v3.8.0')).toBe(true);
  for (const v of [OLD, null, undefined]) expect(engineReads380Apply(v)).toBe(false);
  expect(REACHED_CODE_ONLY_FROM).toBe(NEW);
  expect(scoreRuleFor('private', OLD)).toBe('own-custom-writes-free');
  expect(scoreRuleFor('private', NEW)).toBe('own-custom-writes-free-reached');
  expect(scoreRuleFor('public', NEW)).toBe('custom-writes-charged-reached');
});

test.describe('a constant a condition reads is never "not used"', () => {
  const program = (condition: string) => `REPORT z.
CONSTANTS: gc_tol TYPE p DECIMALS 2 VALUE '5.00',
           gc_max TYPE i VALUE 3,
           gc_none TYPE i VALUE 9.
DATA: gv_net TYPE p, gv_ref TYPE p, gv_cnt TYPE i.
START-OF-SELECTION.
  IF ${condition}.
    PERFORM block.
  ENDIF.
FORM block.
  UPDATE zorders SET blocked = 'X' WHERE id = gv_cnt.
ENDFORM.
`;
  for (const [name, condition, read] of [
    ['behind a calculation', '( gv_net - gv_ref ) / gv_ref * 100 > gc_tol', 'GC_TOL'],
    ['behind a calculation, on a continuation line', 'gv_ref > 0\n     AND ( gv_net - gv_ref ) / gv_ref * 100 > gc_tol', 'GC_TOL'],
    ['against a literal', 'gv_net > 1 AND gc_max >= 3', 'GC_MAX'],
    ['against a counter', 'gv_cnt >= gc_max', 'GC_MAX'],
    ['as a term of a calculation', 'gv_net > gv_ref * gc_tol / 100', 'GC_TOL'],
  ] as const) {
    test(name, () => {
      expect(unusedOf(program(condition), OLD)).toContain(read);
      expect(unusedOf(program(condition), NEW)).not.toContain(read);
      expect(unusedOf(program(condition), NEW), 'a constant nothing reads still says so').toContain('GC_NONE');
    });
  }

  test('a comparison keeps its sense when the constant stands on the right of the literal', () => {
    const read = (condition: string) => deriveBusinessRules(program(condition), NEW).rules
      .filter((r) => r.typeBasis.some((t) => t.basis !== 'declaration-only')).flatMap((r) => r.parameters)
      .filter((p) => p.subject?.toUpperCase() === 'GC_MAX' && p.operator !== 'VALUE').map((p) => p.operator);
    for (const [written, turned] of [['<', '>'], ['>', '<'], ['<=', '>='], ['>=', '<='], ['=', '='], ['<>', '<>'], ['LT', 'GT'], ['GE', 'LE']]) {
      expect(read(`3 ${written} gc_max`), `3 ${written} gc_max`).toEqual([turned]);
      expect(read(`gc_max ${written} 3`), `gc_max ${written} 3`).toEqual([written]);
    }
  });

  test('two rules are not joined by a constant one of them only calculates with', () => {
    const source = program('gv_net > gc_max').replace('  ENDIF.', '  ELSEIF ( gv_net - gc_max ) / gc_max * 100 > gc_tol.\n    PERFORM block.\n  ENDIF.');
    const rules = deriveBusinessRules(source, NEW).rules.filter((r) => r.typeBasis.some((t) => t.basis !== 'declaration-only'));
    expect(rules).toHaveLength(2);
  });

  test('no example source has a register that contradicts its own conditions', () => {
    const cases = 'tests/korpus/cases';
    const files = [
      ...readdirSync('public/starter-examples').filter((f) => f.endsWith('.abap')).map((f) => join('public/starter-examples', f)),
      ...readdirSync(cases).map((c) => join(cases, c, 'source.abap')).filter((f) => existsSync(f)),
    ];
    expect(files.length).toBeGreaterThan(10);
    const contradictions: string[] = [];
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      const conditions = buildProcessFacts(source).control.branches
        .flatMap((b) => b.arms.map((a) => a.condition ?? ''))
        .map((c) => c.replace(/'(?:[^']|'')*'|`[^`]*`|\|[^|]*\|/g, "''").toUpperCase());
      for (const name of unusedOf(source, NEW)) {
        const named = new RegExp(`(?<![\\w\\-~>/])${name.replace(/[^\w]/g, '\\$&')}(?![\\w/-])`);
        if (name && conditions.some((c) => named.test(c))) contradictions.push(`${file}: ${name}`);
      }
    }
    expect(contradictions).toEqual([]);
  });
});

test('the non-functional list is read again for another source and for another engine', () => {
  const source = 'REPORT z.\r\nSTART-OF-SELECTION.\r\n  UPDATE vbak SET lifsk = space.\r\n';
  const set = buildNfrSet({ source, engineVersion: NEW });
  expect(nfrSetIsCurrent(set, NEW, source, NEW)).toBe(true);
  expect(nfrSetIsCurrent(set, NEW, source.replace(/\r\n/g, '\n'), NEW), 'line ends are transport').toBe(true);
  expect(nfrSetIsCurrent(set, OLD, source, NEW), 'the engine changed, the source did not').toBe(false);
  expect(nfrSetIsCurrent(set, null, source, NEW)).toBe(false);
  expect(nfrSetIsCurrent(set, NEW, `${source}* changed`, NEW)).toBe(false);
  // The component asks this function and nothing else.
  expect(readFileSync('components/design/NonFunctionalRequirements.tsx', 'utf8')).toContain('lib.nfrSetIsCurrent(set, setEngine, source, engineVersion)');
});

test.describe('a schema in native SQL is no table', () => {
  const program = (sql: string) => `REPORT z.\nSTART-OF-SELECTION.\n  EXEC SQL.\n    ${sql}\n  ENDEXEC.\n`;
  test('the object is the table behind the dot', () => {
    const source = program("UPDATE SAPSR3.ZSD_LOG SET STATUS = 'X'");
    expect(writesOf(source, OLD)).toEqual(['standard-table-write SAPSR3']);
    expect(writesOf(source, NEW)).toEqual(['custom-table-write ZSD_LOG']);
    expect(writesOf(program("UPDATE SAPSR3.VBAK SET LIFSK = 'X'"), NEW)).toEqual(['standard-table-write VBAK']);
    expect(evidenceOf(source, NEW).findings.some((f) => f.kind === 'native-sql'), 'the native SQL stays a finding').toBe(true);
  });
  test('only native SQL changes, and no offset moves', () => {
    const source = program(`INSERT INTO "SAPHANADB"."ZLOG" VALUES ('FROM A.B')`) + "* UPDATE A.B\nWRITE 'UPDATE A.B'.\n";
    const read = withoutNativeSchemas(source);
    expect(read).toHaveLength(source.length);
    expect(read).toContain(`INSERT INTO ${' '.repeat(12)}"ZLOG" VALUES ('FROM A.B')`);
    expect(read).toContain("* UPDATE A.B\nWRITE 'UPDATE A.B'.");
  });
});

test.describe('code no run reaches costs no points', () => {
  const program = (perform = '') => `REPORT z.
DATA: gv_form TYPE char30, gv_prog TYPE program.
START-OF-SELECTION.
  UPDATE vbak SET lifsk = 'X' WHERE vbeln = '1'.
${perform}
FORM never_called.
  UPDATE kna1 SET aufsd = 'X' WHERE kunnr = '1'.
ENDFORM.
`;
  test('the finding stays, marked, and the breakdown says what it would add', () => {
    const { findings } = evidenceOf(program(), NEW);
    expect(findings.find((f) => f.objectName === 'KNA1')?.uncalled).toEqual({ routine: 'NEVER_CALLED' });
    const was = scoreBreakdown(findings, 0, scoreRuleFor('private', OLD));
    const now = scoreBreakdown(findings, 0, scoreRuleFor('private', NEW));
    expect(was.unreached).toBeUndefined();
    expect(now.score).toBe(was.score + 3);
    expect(now.unreached).toEqual([{ kind: 'standard-table-write', label: 'Direct writes to SAP standard tables', count: 1, points: 3 }]);
    const hero = scoreHeroModel(now, findings, [], scoreRuleFor('private', NEW));
    expect(hero.deductions[0]).toMatchObject({ count: 1, lines: [4], unreachable: null });
    expect(hero.unreached).toMatchObject([{ objects: ['KNA1'], lines: [7] }]);
    // The router signs the same figures the breakdown explains.
    expect(routeOf(program(), NEW).cleanCoreScore).toBe(now.score);
    expect(routeOf(program(), OLD).cleanCoreScore).toBe(was.score);
    expect(routeOf(program(), NEW).rationale).toContain('1 finding(s) stand in code no run reaches (from line 7)');
  });
  test('a dynamic PERFORM keeps it certain only where the source closes the target', () => {
    const dead = (perform: string, engine: string) => evidenceOf(program(perform), engine).findings.some((f) => f.uncalled);
    const closed = "  gv_form = 'CALC'.\n  gv_prog = 'Z_OTHER'.\n  PERFORM (gv_form) IN PROGRAM (gv_prog) IF FOUND.";
    expect(dead(closed, OLD)).toBe(false);
    expect(dead(closed, NEW)).toBe(true);
    expect(dead('  PERFORM (gv_form) IN PROGRAM (gv_prog) IF FOUND.', NEW), 'open target').toBe(false);
    expect(dead("  gv_form = 'NEVER_CALLED'.\n  PERFORM (gv_form) IN PROGRAM sy-repid.", NEW), 'its own FORM').toBe(false);
  });
  test('no routine is unreached where something outside the source can call it', () => {
    const write = "  UPDATE kna1 SET aufsd = 'X' WHERE kunnr = '1'.\nENDFORM.\n";
    const run = "REPORT z.\nSTART-OF-SELECTION.\n  UPDATE vbak SET lifsk = 'X' WHERE vbeln = '1'.\n";
    const cases: Record<string, string> = {
      'a user exit of the standard program': `${run}FORM userexit_save_document.\n${write}`,
      'a routine of output control': `${run}FORM entry USING return_code us_screen.\n${write}`,
      'a pool that runs nothing itself': `PROGRAM zrggbs000.\nTABLES kna1.\nFORM u100 USING b_result.\n${write}`,
      'an include that was not uploaded': `REPORT z.\nINCLUDE z_other.\nSTART-OF-SELECTION.\n  WRITE 'x'.\nFORM helper.\n${write}`,
    };
    for (const [what, source] of Object.entries(cases)) {
      expect(evidenceOf(source, NEW).findings.filter((f) => f.uncalled), what).toEqual([]);
      const was = evidenceOf(source, OLD).findings;
      expect(scoreBreakdown(evidenceOf(source, NEW).findings, 0, scoreRuleFor('private', NEW)).score, `${what}: charged as before`)
        .toBe(scoreBreakdown(was, 0, scoreRuleFor('private', OLD)).score);
    }
    // Implicit START-OF-SELECTION is an entry of its own.
    expect(evidenceOf(`REPORT z.\nWRITE 'x'.\nFORM helper.\n${write}`, NEW).findings.some((f) => f.uncalled)).toBe(true);
  });
});

test('an RFC to another system chooses no route, and the rationale says what happens to it', () => {
  const source = "REPORT z.\nSTART-OF-SELECTION.\n  UPDATE reguh SET zlsch = 'B' WHERE laufi = '1'.\n  CALL FUNCTION 'Z_CREDIT_DAYS' DESTINATION 'CREDIT_BW'.\n";
  expect(routeOf(source, OLD).recommendedRoute).toContain('Side-by-Side');
  const route = routeOf(source, NEW);
  expect(route.recommendedRoute).toContain('In-App');
  expect(route.rationale).toContain('an integration to externalize');
  expect(route.rationale).toMatch(/direct write/i);
  for (const edition of ['private', 'public'] as const) expect(routeDrivers(evidenceOf(source, NEW), edition, NEW)).toEqual([]);
  expect(route.comparativeAnalysis.inAppABAPCloud.technicalFeasibility).not.toBe('Highly Compatible');
});
