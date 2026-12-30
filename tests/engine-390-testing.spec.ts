import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { expect, test } from '@playwright/test';
import { deriveBusinessRules } from '../lib/abap/business-rule-set';
import { ENGINE_READS_390_FROM, engineReads390Apply } from '../lib/abap/engine-reads-390-gate';
import { engineCasesWithoutVerdict, engineVerdicts, mergeEngineVerdicts, planEngineRun, unknownGuardError } from '../lib/engine-case-run';
import { deriveEngineCasesFor, engineCaseProvenance, engineCasesOfFacts } from '../lib/engine-case-provenance';
import { behaviourTested, ruleRegisterFromSource, ruleRowWords, type RuleTestInput } from '../lib/rule-register';
import { countEngineCases, deriveEngineCases, type EngineCaseDerivation, type EngineTestCase } from '../lib/testing-engine-cases';
import { buildNodeScaffold, planUnits, readEngineFacts, type PlanInput, type ScaffoldFile } from '../lib/transformation';
import { ENGINE_OUTCOME_MARKER, collectEngineCase, contractLiteralOf } from '../scripts/acceptance/child/engine-cases-core.mjs';
import { ROOT, writePackage } from './helpers/transformation-scaffold';

/**
 * The testing part of engine 3.9.0 (improvement plan of 29.12.2026, items 4.1 and 4.2): one definition of the checks
 * for the cases and the package, a run that ends on a check the package does not know, and a case — or a reason — for
 * every rule and for every external call that can fail unnoticed. Server-free.
 */
const NEW = ENGINE_READS_390_FROM;
const OLD = '3.8.0';

const deriveAt = (source: string, version = NEW): EngineCaseDerivation => deriveEngineCasesFor(source, deriveBusinessRules(source, version).rules, version);
const of = (d: EngineCaseDerivation, kind: string) => d.cases.filter((c) => c.engineCase.kind === kind);
const caseOfRule = (d: EngineCaseDerivation, subject: RegExp) => of(d, 'rule-boundary').find((c) => subject.test(c.engineCase.trace.quote ?? ''))!;
const io = (c: EngineTestCase) => c.engineCase.examples.map((e) => [e.input, e.expected] as const);

/** A check in a routine nothing performs, beside one the run reaches. */
const DEAD_CHECK = `REPORT zstock.
PARAMETERS p_qty TYPE i.
START-OF-SELECTION.
  PERFORM book.
FORM book.
  IF p_qty > 500.
    MESSAGE e001(zst).
  ENDIF.
ENDFORM.
FORM old_listing.
  IF p_qty = 7.
    MESSAGE e002(zst).
  ENDIF.
  CALL FUNCTION 'Z_OLD_READ' EXCEPTIONS OTHERS = 1.
ENDFORM.
`;

/** A tolerance behind a limit, with the reference from a routine that may not exist. */
const TOLERANCE = `REPORT zpay.
CONSTANTS: gc_limit TYPE p DECIMALS 2 VALUE '2000.00',
           gc_tol   TYPE p DECIMALS 2 VALUE '4.00',
           gc_never TYPE i VALUE 12.
TYPES: BEGIN OF ty_inv,
         inv    TYPE c LENGTH 10,
         amount TYPE p LENGTH 8 DECIMALS 2,
       END OF ty_inv.
DATA: gt_inv TYPE STANDARD TABLE OF ty_inv,
      gs_inv TYPE ty_inv,
      gv_ref TYPE p LENGTH 8 DECIMALS 2,
      gv_ok  TYPE c LENGTH 1.
START-OF-SELECTION.
  LOOP AT gt_inv INTO gs_inv.
    PERFORM last_price IN PROGRAM zprices
      USING gs_inv-inv CHANGING gv_ref IF FOUND.
    IF gs_inv-amount <= gc_limit.
      gv_ok = 'X'.
    ELSEIF gv_ref > 0
       AND ( gs_inv-amount - gv_ref ) / gv_ref * 100 > gc_tol.
      gv_ok = ' '.
    ELSE.
      gv_ok = 'X'.
    ENDIF.
    WRITE: / gs_inv-inv, gv_ok.
  ENDLOOP.
`;

function packageOf(source: string, version = NEW, input: PlanInput = {}) {
  const facts = readEngineFacts(source, version);
  const plan = planUnits(source, { ...input, engineVersion: version }, facts);
  const cases = engineCasesOfFacts(facts);
  return { plan, cases, files: buildNodeScaffold(plan, facts, { cases }).files };
}
const contentOf = (files: readonly ScaffoldFile[], p: string) => files.find((f) => f.path === p)!.content;
const contractOf = (files: readonly ScaffoldFile[]) => contractLiteralOf(contentOf(files, 'srv/engine-contract.ts')) as { guards?: { carried: string[]; notApplicable: Record<string, string> } };
const verifiedOf = (d: EngineCaseDerivation) => engineCaseProvenance(d.cases as unknown as Array<Record<string, unknown>>, d).verified;
/** The package as if it had been built from another reading: one check is in neither list of its contract. */
const withoutGuard = (files: readonly ScaffoldFile[], id: string): ScaffoldFile[] =>
  files.map((f) => (f.path === 'srv/engine-contract.ts' ? { ...f, content: f.content.replace(new RegExp(`"${id}"`), '"G-9999"') } : f));

test('the gate opens at 3.9.0; an older engine keeps its cases byte for byte', () => {
  for (const v of ['3.9.0', 'v3.9.0', '3.10.0']) expect(engineReads390Apply(v)).toBe(true);
  for (const v of [OLD, null, undefined, 'x']) expect(engineReads390Apply(v)).toBe(false);
  for (const source of [DEAD_CHECK, TOLERANCE]) {
    expect(JSON.stringify(deriveAt(source, OLD))).toBe(JSON.stringify(deriveEngineCases(source, deriveBusinessRules(source, OLD).rules)));
    expect(Object.keys(deriveAt(source, OLD))).toEqual(['cases', 'limits', 'notCovered']);
  }
  // The cases an older run had keep their ids: what is new comes after them.
  const [before, after] = [deriveAt(TOLERANCE, OLD).cases, deriveAt(TOLERANCE).cases];
  expect(after.slice(0, before.length)).toEqual(before);
  expect(after.length).toBeGreaterThan(before.length);
});

test.describe('4.1 the checks come from one definition', () => {
  test('a check in a routine nothing reaches makes no case, and is named with its reason', () => {
    const old = deriveAt(DEAD_CHECK, OLD);
    expect(old.cases.filter((c) => c.engineCase.trace.lines[0]?.start === 11)).toHaveLength(2);
    const d = deriveAt(DEAD_CHECK);
    expect(d.cases.filter((c) => c.engineCase.trace.lines[0]?.start === 11)).toHaveLength(0);
    expect(d.cases.filter((c) => c.engineCase.family === 'guard').length).toBe(2);
    expect(d.notApplicable).toEqual([expect.objectContaining({ guard: 'G-0011', line: 11, reason: expect.stringContaining('FORM OLD_LISTING (L10–L15) is reached by no call') })]);
    // Nor does the dead routine's call: said, not silent.
    expect(of(d, 'dependency-failure')).toEqual([]);
    expect(d.limits.join(' ')).toContain('Z_OLD_READ (L14)');
  });

  test('the package declares every check of the plan, and every check a case asks is among them', () => {
    const { plan, cases, files } = packageOf(DEAD_CHECK);
    const declared = contractOf(files).guards!;
    expect(declared.carried).toEqual(['G-0006']);
    expect(Object.keys(declared.notApplicable)).toEqual(['G-0011']);
    expect(plan.guards.map((g) => g.id).sort()).toEqual([...declared.carried, ...Object.keys(declared.notApplicable)].sort());
    const asked = cases.cases.flatMap((c) => c.engineCase.examples.flatMap((e) => (e.call?.check ? [e.call.check.guard] : [])));
    expect([...new Set(asked)]).toEqual(['G-0006']);
    expect(contractOf(packageOf(DEAD_CHECK, OLD).files).guards).toBeUndefined();
  });

  test('a scaffold whose cases ask a check the plan does not have is not built', () => {
    const facts = readEngineFacts(DEAD_CHECK, NEW);
    const plan = planUnits(DEAD_CHECK, { engineVersion: NEW }, facts);
    const foreign = deriveAt(DEAD_CHECK.replace('PARAMETERS p_qty TYPE i.', 'PARAMETERS p_qty TYPE i.\n*'));
    expect(() => buildNodeScaffold(plan, facts, { cases: foreign })).toThrow(/ask checks this plan does not know: .*G-0007/);
  });

  test('an unknown check ends the plan of a run, before anything runs or is stored', () => {
    const { cases, files } = packageOf(DEAD_CHECK);
    expect(planEngineRun(verifiedOf(cases), files, null).kind).toBe('planned');
    const outcome = planEngineRun(verifiedOf(cases), withoutGuard(files, 'G-0006'), null);
    expect(outcome).toMatchObject({ kind: 'unknown-guard', guards: ['G-0006'] });
    expect((outcome as { reason: string }).reason).toMatch(/ended before any result was recorded.*G-0006.*TC_ENG_01, TC_ENG_02/);
  });

  test('the route answers the unknown check before the slot, the runner and every write', () => {
    const route = fs.readFileSync(path.join(ROOT, 'app/api/run-tests/route.ts'), 'utf8').replace(/\r\n/g, '\n');
    const post = route.slice(route.indexOf('export async function POST'), route.indexOf('async function verifyCandidateResponse'));
    const stop = post.indexOf("enginePlanOutcome.kind === 'unknown-guard'");
    const afterRun = post.indexOf('unknownGuardError(engineResults');
    expect(stop).toBeGreaterThan(0);
    expect(post.slice(stop, stop + 700)).toContain('status: 422');
    // The runner, the receipt and the verdicts all come later than the stop.
    for (const later of ['executeSandboxRun(', 'testRunReceipt: receipt']) {
      expect(post.indexOf(later), later).toBeGreaterThan(stop);
    }
    expect(afterRun).toBeGreaterThan(stop);
    expect(post.indexOf('testRunReceipt: receipt')).toBeGreaterThan(afterRun);
  });

  test('the command-line runner ends with an error and writes no report', () => {
    const { files } = packageOf(DEAD_CHECK);
    const run = (list: readonly ScaffoldFile[]) => {
      const dir = writePackage(list, 'cc-390-');
      try {
        let code = 0;
        let err = '';
        try {
          execFileSync(process.execPath, [path.join(ROOT, 'scripts/acceptance/engine-cases.mjs'), dir, '--trusted-fixture'], { encoding: 'utf8', stdio: 'pipe' });
        } catch (e) {
          code = (e as { status: number }).status;
          err = String((e as { stderr: string }).stderr);
        }
        return { code, err, report: fs.existsSync(path.join(dir, 'engine-cases-report')) };
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    };
    const bad = run(withoutGuard(files, 'G-0006'));
    expect(bad.code).toBe(2);
    expect(bad.err).toContain('does not know G-0006');
    expect(bad.report).toBe(false);
    expect(run(files).report).toBe(true);
  });

  test("the package's own test run fails on an unknown check instead of skipping its cases", () => {
    const { files } = packageOf(DEAD_CHECK);
    const run = (list: readonly ScaffoldFile[]) => {
      const dir = writePackage(list, 'cc-390-');
      try {
        return execFileSync(process.execPath, ['--test', '--test-reporter=tap', 'test/engine-cases.test.mjs'], { cwd: dir, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, NODE_TEST_CONTEXT: undefined } });
      } catch (e) {
        return `FAILED ${(e as { stdout: string }).stdout}`;
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    };
    const bad = run(withoutGuard(files, 'G-0006'));
    expect(bad).toMatch(/^FAILED/);
    expect(bad).toContain('does not know G-0006');
    expect(run(files)).not.toContain('does not know G-');
  });

  /** What the runner reports for one case against a contract that answers every call, as an outcome line. */
  const outcomeOf = async (kase: EngineTestCase, guards?: object) => {
    const contract = {
      CONTRACT: { version: 1, baseRequest: { qty: '1' }, fields: { P_QTY: guards ? 'qty' : null }, ...(guards ? { guards } : {}) },
      validate: (r: unknown) => ({ ok: true, errors: [], normalized: r }),
      simulate: () => ({ ok: true, runId: 'r', records: 1, errors: [], complete: true, notFilled: [] }),
      getRun: () => null,
      compute: () => '0',
      check: () => ({ known: false }),
    };
    return ENGINE_OUTCOME_MARKER + JSON.stringify({ id: kase.id, collected: await collectEngineCase(contract, { id: kase.id, examples: kase.engineCase.examples }) });
  };

  test('a check of a dropped rule is not applicable with its reason, and the model\'s test is no verdict for it', async () => {
    const rule = deriveBusinessRules(DEAD_CHECK, NEW).rules.find((r) => r.parameters.some((p) => p.lineStart === 6))!;
    const { cases, files } = packageOf(DEAD_CHECK, NEW, { decisions: [{ id: rule.id, answer: 'drop', note: null }] });
    const why = contractOf(files).guards!.notApplicable['G-0006'];
    expect(why).toContain(`${rule.id} was decided "not carried over"`);
    const planned = planEngineRun(verifiedOf(cases), files, null);
    if (planned.kind !== 'planned') throw new Error(planned.kind);
    const kase = of(cases, 'guard-breaks-one')[0];
    const line = await outcomeOf(kase, contractOf(files).guards);
    const verdicts = engineVerdicts(line, planned.plan.cases, []);
    const mine = verdicts.find((r) => r.id === kase.id)!;
    expect(mine).toMatchObject({ status: 'Skipped', cause: 'not-applicable', message: expect.stringMatching(/^Not applicable: G-0006: BR-/) });
    const merged = mergeEngineVerdicts([{ id: kase.id, name: kase.id, status: 'Passed' } as never], verdicts);
    expect(merged.results.find((r) => r.id === kase.id)!.status).toBe('Skipped');
    expect(merged.viaContract).not.toContain(kase.id);
    // Every generated case is in the result: with a verdict, or listed with its reason.
    const listed = engineCasesWithoutVerdict(merged.results);
    expect(listed.map((x) => x.id)).toEqual(cases.cases.map((c) => c.id));
    expect(listed.every((x) => x.reason.length > 0)).toBe(true);
  });

  test('a package without a declared list still ends the run when its contract answers "unknown"', async () => {
    const { cases, files } = packageOf(DEAD_CHECK);
    const planned = planEngineRun(verifiedOf(cases), files, null);
    if (planned.kind !== 'planned') throw new Error(planned.kind);
    const kase = of(cases, 'guard-breaks-one')[0];
    const line = await outcomeOf(kase);
    expect(unknownGuardError(engineVerdicts(line, planned.plan.cases, []), planned.plan.cases)).toContain('does not know G-0006');
    expect(unknownGuardError(engineVerdicts('', planned.plan.cases, []), planned.plan.cases)).toBeNull();
  });
});

test.describe('4.2 a case at the boundary of every rule', () => {
  test('a tolerance behind arithmetic: solved exactly, past the earlier arm', () => {
    const c = caseOfRule(deriveAt(TOLERANCE), /ELSEIF gv_ref/);
    expect(io(c)).toEqual([
      ['GS_INV-AMOUNT = 10399.99, GV_REF = 10000', expect.stringMatching(/does not hold: .*ELSE branch instead — L23: gv_ok = 'X'/)],
      ['GS_INV-AMOUNT = 10400.00, GV_REF = 10000', expect.stringContaining('does not hold')],
      ['GS_INV-AMOUNT = 10400.01, GV_REF = 10000', expect.stringMatching(/holds: the original runs the branch — L21: gv_ok = ' '/)],
    ]);
    expect(c.derivedFrom?.kind).toBe('rule');
    expect(c.engineCase.examples.some((e) => e.call)).toBe(false);
  });

  test('a limit: below, at and above, and where the flow goes on', () => {
    const c = caseOfRule(deriveAt(TOLERANCE), /<= gc_limit/);
    expect(io(c).map(([input]) => input)).toEqual(['GS_INV-AMOUNT = 1999.99', 'GS_INV-AMOUNT = 2000.00', 'GS_INV-AMOUNT = 2000.01']);
    expect(io(c)[1][1]).toContain('holds');
    expect(io(c)[2][1]).toContain('goes on to the next test at L19');
  });

  test('a country in a CASE, a flag beside an OR, a date, a whole number', () => {
    const source = `REPORT zland.
PARAMETERS: p_land TYPE c LENGTH 2, p_all TYPE c LENGTH 1, p_date TYPE d, p_days TYPE i.
SELECT-OPTIONS s_cust FOR p_land.
START-OF-SELECTION.
  CASE p_land.
    WHEN 'AT' OR 'IT'.
      WRITE 'south'.
    WHEN 'SE'.
      WRITE 'north'.
    WHEN OTHERS.
      WRITE 'rest'.
  ENDCASE.
  IF p_land = 'FR' AND ( p_all = 'X' OR s_cust[] IS NOT INITIAL ).
    WRITE 'france'.
  ENDIF.
  IF p_date > '20240228'.
    WRITE 'new law'.
  ENDIF.
  IF p_days >= 30.
    WRITE 'late'.
  ENDIF.
`;
    const d = deriveAt(source);
    expect(io(caseOfRule(d, /WHEN 'SE'/))).toEqual([
      ["P_LAND = 'SE'", expect.stringContaining("L9: WRITE 'north'")],
      [expect.stringMatching(/^P_LAND = '(?!SE)/), expect.stringContaining('WHEN OTHERS')],
    ]);
    const france = io(caseOfRule(d, /'FR'/));
    expect(france[0]).toEqual([expect.stringContaining("P_LAND = 'FR'"), expect.stringContaining('holds')]);
    expect(france.some(([, e]) => e.includes('does not hold'))).toBe(true);
    expect(io(caseOfRule(d, /p_date/)).map(([i]) => i)).toEqual(["P_DATE = '20240227'", "P_DATE = '20240228'", "P_DATE = '20240229'"]);
    expect(io(caseOfRule(d, /p_days/)).map(([i]) => i)).toEqual(['P_DAYS = 29', 'P_DAYS = 30', 'P_DAYS = 31']);
  });

  test('every rule has a case or a reason, and never both', () => {
    for (const source of [DEAD_CHECK, TOLERANCE, ...['co-shape', 'pp-shape', 'sd-shape'].map((n) => fs.readFileSync(path.join(ROOT, 'tests/fixtures/transformation', `${n}.abap`), 'utf8'))]) {
      const d = deriveAt(source);
      const withCase = new Set(d.cases.map((c) => c.engineCase.trace.ruleId).filter(Boolean));
      const without = new Map(d.rulesWithoutCase!.map((r) => [r.ruleId, r.reason]));
      for (const r of deriveBusinessRules(source, NEW).rules) {
        expect(withCase.has(r.id) || (without.get(r.id) ?? '').length > 10, `${r.id} ${r.label}`).toBe(true);
      }
      for (const id of without.keys()) expect(of(d, 'rule-boundary').some((c) => c.engineCase.trace.ruleId === id)).toBe(false);
    }
    const reasons = deriveAt(TOLERANCE).rulesWithoutCase!.map((r) => r.reason);
    expect(reasons).toEqual([expect.stringContaining('no condition of the original reads it')]);
    expect(deriveAt(DEAD_CHECK).rulesWithoutCase!.map((r) => r.reason)).toEqual([expect.stringContaining('only in code the rebuild leaves out: FORM OLD_LISTING')]);
  });

  test('a pattern: a matching and a non-matching value, consistent with the tests around it', () => {
    const d = deriveAt(`REPORT zp.
PARAMETERS p_ref TYPE c LENGTH 20.
START-OF-SELECTION.
  IF p_ref IS INITIAL.
    WRITE 'none'.
  ELSEIF p_ref CP 'TEST*' OR p_ref CP '#+A+'.
    WRITE 'odd'.
  ENDIF.
  IF p_ref CO 'AB' AND p_ref = 'AB'.
    WRITE 'both'.
  ENDIF.
`);
    const cases = of(d, 'rule-boundary').filter((c) => /p_ref CP/.test(c.engineCase.trace.quote ?? ''));
    const examples = cases.flatMap(io);
    expect(examples).toContainEqual(["P_REF = 'TEST'", expect.stringContaining('holds: the original runs the branch')]);
    expect(examples).toContainEqual(["P_REF = '+AX'", expect.stringContaining('holds: the original runs the branch')]);
    expect(examples.filter(([, e]) => e.includes('does not hold')).length).toBeGreaterThan(0);
    // Which characters a field holds depends on the blanks behind it: no value is claimed, the reason is.
    expect(d.rulesWithoutCase!.map((r) => r.reason).join()).toContain('which characters the same field holds');
  });

  test('a quotient the engine cannot tell the rounding of gets a reason, not a guess', () => {
    const d = deriveAt(`REPORT zq.
PARAMETERS: p_a TYPE i, p_b TYPE i.
START-OF-SELECTION.
  IF p_a / p_b > 3.
    WRITE 'x'.
  ENDIF.
`);
    expect(of(d, 'rule-boundary')).toEqual([]);
    expect(d.rulesWithoutCase!.map((r) => r.reason).join()).toContain('whether ABAP rounds the quotient');
  });
});

test.describe('4.2 a case for every external call that fails unnoticed', () => {
  test('IF FOUND leaves the reference initial, and the generous branch follows', () => {
    const [c] = of(deriveAt(TOLERANCE), 'dependency-failure');
    const [first, stale] = io(c);
    expect(first[0]).toContain('LAST_PRICE is not found, and IF FOUND skips the call');
    expect(first[1]).toMatch(/no error and no refusal.*GV_REF stays initial.*the condition at L19 \(BR-\d+\).*does not hold.*ELSE branch instead — L23: gv_ok = 'X'/);
    // The reference is not cleared in the loop: the second record is judged with the first one's.
    expect(stale[0]).toContain('second record of the loop at L14');
    expect(stale[1]).toContain('GV_REF still holds the value of the first record');
    // No rule is credited by it: the case names the rule in words only.
    expect(c.engineCase.trace.ruleId).toBeUndefined();
    expect(c.derivedFrom).toBeUndefined();
    const cleared = deriveAt(TOLERANCE.replace('    PERFORM last_price', '    CLEAR gv_ref.\n    PERFORM last_price'));
    expect(io(of(cleared, 'dependency-failure')[0])).toHaveLength(1);
  });

  const failures = (body: string) => of(deriveAt(`REPORT zc.\nDATA: gv_a TYPE i, gs_t TYPE t001, gt_ret TYPE STANDARD TABLE OF bapiret2, gt_msg TYPE STANDARD TABLE OF bdcmsgcoll.\nSTART-OF-SELECTION.\n${body}\n`), 'dependency-failure').map((c) => c.name);

  for (const [name, silent, noticed] of [
    ['a function module with EXCEPTIONS', "  CALL FUNCTION 'Z_READ' DESTINATION 'X' IMPORTING ev_a = gv_a EXCEPTIONS OTHERS = 1.\n  WRITE gv_a.", "  CALL FUNCTION 'Z_READ' DESTINATION 'X' IMPORTING ev_a = gv_a EXCEPTIONS OTHERS = 1.\n  IF sy-subrc <> 0. MESSAGE e001(z). ENDIF."],
    ['a BAPI and its RETURN', "  CALL FUNCTION 'BAPI_X_POST' TABLES return = gt_ret.\n  COMMIT WORK.", "  CALL FUNCTION 'BAPI_X_POST' TABLES return = gt_ret.\n  LOOP AT gt_ret TRANSPORTING NO FIELDS WHERE type = 'E'.\n  ENDLOOP."],
    ['a SELECT SINGLE', "  SELECT SINGLE * FROM t001 INTO gs_t WHERE bukrs = '1000'.\n  WRITE gs_t-butxt.", "  SELECT SINGLE * FROM t001 INTO gs_t WHERE bukrs = '1000'.\n  CHECK sy-subrc = 0."],
    ['a CALL TRANSACTION', "  CALL TRANSACTION 'FB01' MESSAGES INTO gt_msg.\n  WRITE 'ok'.", "  CALL TRANSACTION 'FB01' MESSAGES INTO gt_msg.\n  READ TABLE gt_msg TRANSPORTING NO FIELDS WITH KEY msgtyp = 'E'."],
    ['an AUTHORITY-CHECK', "  AUTHORITY-CHECK OBJECT 'F_BKPF_BUK' ID 'ACTVT' FIELD '02'.\n  WRITE 'ok'.", "  AUTHORITY-CHECK OBJECT 'F_BKPF_BUK' ID 'ACTVT' FIELD '02'.\n  IF sy-subrc <> 0. STOP. ENDIF."],
  ] as const) {
    test(`${name}: a case when nothing reads the failure, none when something does`, () => {
      expect(failures(silent)).toHaveLength(1);
      expect(failures(noticed)).toHaveLength(0);
    });
  }
});

test.describe('the register: behaviour-tested, or the reason', () => {
  const d = deriveAt(TOLERANCE);
  const cases = d.cases as unknown as Array<Record<string, unknown>>;
  const withoutCase = Object.fromEntries(d.rulesWithoutCase!.map((r) => [r.ruleId, r.reason]));
  const rowsWith = (tests: Partial<RuleTestInput>) => {
    const r = ruleRegisterFromSource(TOLERANCE, { cases, verdicts: null, withoutCase, ...tests }, NEW);
    if (r.state !== 'read') throw new Error(r.state);
    return r.rows;
  };
  const tolerance = caseOfRule(d, /ELSEIF gv_ref/);
  const limit = caseOfRule(d, /<= gc_limit/);

  test('without a covering run no rule is tested, whatever cases exist', () => {
    for (const row of rowsWith({})) {
      expect(behaviourTested(row)).toBe(false);
      expect(row.notTested).toBeTruthy();
    }
  });

  test('after a covering run every rule is tested or says why not', () => {
    const verdicts = { [tolerance.id]: 'Passed', [limit.id]: 'Skipped' };
    const rows = rowsWith({ verdicts, viaContract: [], notRun: { [limit.id]: 'the generated test skipped it' } });
    const row = (c: EngineTestCase) => rows.find((r) => r.id === c.engineCase.trace.ruleId)!;
    expect(behaviourTested(row(tolerance))).toBe(true);
    expect(row(tolerance).notTested).toBeNull();
    expect(ruleRowWords(row(tolerance)).test).toContain('asserted by the generated test');
    expect(behaviourTested(row(limit))).toBe(false);
    expect(ruleRowWords(row(limit)).test).toContain(`Not behaviour-tested because: ${limit.id} gave no verdict (the generated test skipped it)`);
    for (const r of rows) expect(behaviourTested(r) || !!r.notTested, r.id).toBe(true);
    // A failing dependency case that passed credits no rule.
    const failing = of(d, 'dependency-failure')[0];
    expect(rowsWith({ verdicts: { [failing.id]: 'Passed' } }).filter(behaviourTested)).toEqual([]);
  });

  test('an older engine\'s register carries no reason column', () => {
    const r = ruleRegisterFromSource(TOLERANCE, { cases: [], verdicts: null }, OLD);
    if (r.state !== 'read') throw new Error(r.state);
    expect(r.rows.every((x) => !('notTested' in x))).toBe(true);
  });
});

test('the new families are counted apart, only where they occur', () => {
  expect(Object.keys(countEngineCases(deriveAt(TOLERANCE, OLD).cases as never).byFamily)).toEqual(['precision', 'guard', 'contract', 'run-identity']);
  expect(countEngineCases(deriveAt(TOLERANCE).cases as never).byFamily).toMatchObject({ rule: 2, dependency: 1 });
});

test('a check behind a condition no run meets is declared with its reason by the package and by the cases', () => {
  const source = [
    'REPORT z_gated.', 'CONSTANTS gc_off TYPE c VALUE space.', 'PARAMETERS p_qty TYPE i.', 'START-OF-SELECTION.',
    '  IF p_qty < 1.', "    MESSAGE 'none' TYPE 'E'.", '  ENDIF.',
    "  IF gc_off = 'X'.", '    IF p_qty > 99.', "      MESSAGE 'too many' TYPE 'E'.", '    ENDIF.', '  ENDIF.',
    '  WRITE p_qty.',
  ].join('\n');
  const { plan, cases, files } = packageOf(source);
  const declared = contractOf(files).guards!;
  expect(declared.carried).toEqual(['G-0005']);
  expect(declared.notApplicable['G-0009']).toContain('stands behind the condition in L8 no run meets');
  expect(plan.guards.find((g) => g.id === 'G-0009')?.carried).toBe(false);
  const asked = cases.cases.flatMap((c) => c.engineCase.examples.flatMap((e) => (e.call?.check ? [e.call.check.guard] : [])));
  expect([...new Set(asked)]).toEqual(['G-0005']);
});
