import { test, expect } from '@playwright/test';
import { assembleOwnCode, type OwnCodeFile } from '../lib/own-code-import';
import { resolveIncludes } from '../lib/abap/include-resolution';
import { readStatements } from '../lib/abap/statement-reader';
import { readAbapProxies, readHookImplementations } from '../lib/abap/engine-rules';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { readDataScope } from '../lib/abap/data-scope';
import { assessAuthority } from '../lib/abap/authority-assessment';
import { readNoResultStates } from '../lib/abap/no-result-states';
import { extractCodeInventory } from '../lib/abap/code-assessment';
import { readStatedRequirements } from '../lib/abap/stated-requirements';
import { deriveReviewTasks } from '../lib/abap/review-tasks';
import { buildBusinessStatements } from '../lib/abap/business-statement';
import { constantUsesOf, runFactsOf } from '../lib/abap/business-rule-set-explain';
import { joinUsageWithEvidence } from '../lib/abap/usage-join';
import { routeExtensibility } from '../lib/abap/extensibility-router';
import { conditionToQuestion, plainContext } from '../lib/abap/plain-language';
import { buildProcessSkeleton } from '../lib/abap/process-skeleton';
import { buildBpmnExport } from '../lib/bpmn/export';
import { Router, GRID_CELLS } from '../lib/bpmn/router';

/**
 * Release 3.9.0: places where the engine said something the program does not show. Every reading is checked with the
 * case it changes, a case that has to stay, and engine 3.8.0, which keeps what it signed.
 */

const NOW = '3.9.0';
const BEFORE = '3.8.0';
const abap = (...lines: string[]) => lines.join('\n');

test.describe('an include belongs to the program that names it', () => {
  const files = {
    'zmain.abap': 'REPORT zmain.\nINCLUDE zown.\n',
    'zown.abap': 'FORM own.\nENDFORM.\n',
    'zother.abap': 'REPORT zother.\nINCLUDE zforeign.\n',
    'zforeign.abap': 'INCLUDE zdeeper.\nFORM foreign.\nENDFORM.\n',
    'zdeeper.abap': 'FORM deeper.\nENDFORM.\n',
    'zloose.abap': 'FORM loose.\nENDFORM.\n',
  };
  test('what only another program names stays out, what nobody names stays in', () => {
    const read = resolveIncludes(files, 'zmain.abap');
    expect(read.used).toEqual(['ZMAIN', 'ZOWN', 'ZLOOSE']);
    expect(read.unreferenced).toEqual(['ZLOOSE']);
    expect(read.otherPrograms).toEqual(['ZOTHER']);
    expect(read.source).not.toContain('foreign');
  });
  test('an include both programs name is read', () => {
    const read = resolveIncludes({ ...files, 'zother.abap': 'REPORT zother.\nINCLUDE zown.\n' }, 'zmain.abap');
    expect(read.used).toContain('ZOWN');
  });
  test('the upload does not call the foreign include unreferenced', () => {
    const rows: OwnCodeFile[] = [['zmain.abap', files['zmain.abap'], 'ZMAIN', 'program'], ['zown.abap', files['zown.abap'], 'ZOWN', 'include'],
      ['zother.abap', files['zother.abap'], 'ZOTHER', 'program'], ['zforeign.abap', files['zforeign.abap'], 'ZFOREIGN', 'include']]
      .map(([name, text, object, role]) => ({ name, issues: [], sources: [{ object, file: name, role, text }] }) as unknown as OwnCodeFile);
    const read = assembleOwnCode(rows);
    expect(read.source).not.toContain('foreign');
    expect(read.rows.flatMap((r) => r.issues.map((i) => i.kind))).not.toContain('not-referenced');
  });
});

test.describe('a proxy is called where an object of it is created or used', () => {
  const declared = abap('REPORT z.', 'TRY.', '  DATA lo TYPE REF TO zco_service.', '  PERFORM other.', 'CATCH cx_ai_system_fault.', 'ENDTRY.');
  const created = abap('REPORT z.', 'DATA lo TYPE REF TO zco_service.', 'TRY.', '  CREATE OBJECT lo.', '  lo->send( ).', 'CATCH cx_ai_system_fault.', 'ENDTRY.');
  const inline = abap('REPORT z.', 'TRY.', '  DATA(lo) = NEW zco_service( ).', 'CATCH cx_ai_system_fault.', 'ENDTRY.');
  const kinds = (code: string, version: string) => buildAbapEvidence(code, 'z.abap', undefined, undefined, version).findings.filter((f) => f.kind === 'abap-proxy').length;
  test('a declaration in the TRY block is no call', () => {
    expect(readAbapProxies(readStatements(declared), { engineReads: true, reads390: true })).toEqual([]);
    expect(kinds(declared, NOW)).toBe(0);
    expect(kinds(declared, BEFORE)).toBe(1);
  });
  test('a created object stays one', () => {
    expect(kinds(created, NOW)).toBe(1);
    expect(kinds(inline, NOW)).toBe(1);
  });
});

test.describe('the routing grid of a drawing', () => {
  const branches = (n: number, first: number) => abap('REPORT z.', 'PARAMETERS p_a TYPE i.', 'START-OF-SELECTION.', 'CASE p_a.',
    ...Array.from({ length: n }, (_, i) => [`WHEN ${i}.`, ...Array.from({ length: i ? 1 : first }, (_x, j) => `UPDATE zt${i}_${j} SET a = '${i}'.`)]).flat(), 'ENDCASE.');
  const draw = (source: string) => buildBpmnExport(buildProcessSkeleton(source, { engineVersion: NOW }), {
    source, processName: 'Z', sourceFileName: 'z.abap', names: 'technical',
  });
  test('one long branch beside many short ones stays within the bound and is drawn', () => {
    test.setTimeout(120_000);
    let largest = 0;
    const proto = Router.prototype as unknown as { route: (this: unknown, ...a: unknown[]) => unknown };
    const route = proto.route;
    proto.route = function (...a: unknown[]) {
      const grid = this as { xs: number[]; ys: number[] };
      largest = Math.max(largest, grid.xs.length * grid.ys.length);
      return route.apply(this, a);
    };
    try {
      const { xml } = draw(branches(80, 120));
      expect(largest).toBeGreaterThan(0);
      expect(largest).toBeLessThanOrEqual(GRID_CELLS);
      const flows = xml.match(/<bpmn:sequenceFlow id=/g)?.length ?? 0;
      expect(flows).toBeGreaterThan(200);
      expect(xml.match(/<bpmndi:BPMNEdge /g)?.length ?? 0).toBeGreaterThanOrEqual(flows);
    } finally {
      proto.route = route;
    }
  });
  test('an ordinary drawing is routed completely', () => {
    expect(draw(branches(4, 3)).stats.unrouted).toBe(0);
  });
});

test.describe('the data a read is limited to', () => {
  const read = (where: string, version: string) => readDataScope(`REPORT z.\nPARAMETERS p TYPE vkorg.\nSELECT * FROM vbak INTO TABLE lt WHERE ${where}.`, version).reads[0];
  test('BETWEEN is one condition with two limits', () => {
    const scope = read('netwr BETWEEN 1 AND 5 AND vkorg = p', NOW);
    expect(scope.filters.map((f) => f.condition)).toEqual(['netwr BETWEEN 1 AND 5', 'vkorg = p']);
    expect(scope.filters[0].origin).toBe('fixed');
    expect(read('netwr BETWEEN 1 AND lv_max', NOW).filters[0].origin).toBe('variable');
    expect(read('netwr BETWEEN 1 AND 5 AND vkorg = p', BEFORE).filters).toHaveLength(3);
  });
  test('two conditions stay two', () => {
    expect(read("auart = 'TA' AND vkorg = p", NOW).filters).toHaveLength(2);
  });
});

test.describe('the authorization check beside a write', () => {
  const program = (...checks: string[]) => abap('REPORT z.', ...checks, "UPDATE ztab SET a = '1'.");
  const check = (activity: string) => `AUTHORITY-CHECK OBJECT 'Z_OBJ' ID 'ACTVT' FIELD ${activity}.`;
  const kinds = (code: string, version: string) => assessAuthority(code, version).issues.map((i) => i.kind);
  test('a change activity checked elsewhere is a check for a change', () => {
    expect(kinds(program(check("'03'"), check("'02'")), NOW)).toEqual([]);
    expect(kinds(program(check("'03'"), check('p_actvt')), NOW)).toEqual([]);
    expect(kinds(program(check("'03'"), check("'02'")), BEFORE)).toEqual(['display-activity-while-writing']);
  });
  test('display alone, or display and print, is still reported', () => {
    expect(kinds(program(check("'03'")), NOW)).toEqual(['display-activity-while-writing']);
    expect(kinds(program(check("'03'"), check("'04'")), NOW)).toEqual(['display-activity-while-writing']);
  });
});

test('a CHECK ends the run when its condition is false', () => {
  const lines = (version: string) => readNoResultStates(abap('REPORT z.', 'START-OF-SELECTION.', 'CHECK sy-subrc <> 0.', 'CHECK lt IS INITIAL.', 'CHECK sy-subrc = 0.', 'CHECK lt IS NOT INITIAL.', 'CHECK NOT lt[] IS INITIAL.'), version)
    .filter((s) => s.kind === 'no-candidate').map((s) => s.lineStart);
  expect(lines(NOW)).toEqual([5, 6, 7]);
  expect(lines(BEFORE)).toEqual([3, 4, 5, 6, 7]);
});

test('an interface is an object of the source, its announcement is not', () => {
  const names = (code: string, version: string) => extractCodeInventory(code, version).map((i) => i.objectName);
  expect(names('INTERFACE zif_order.\nENDINTERFACE.', NOW)).toEqual(['ZIF_ORDER']);
  expect(names('INTERFACE zif_order PUBLIC.\nENDINTERFACE.', NOW)).toEqual(['ZIF_ORDER']);
  expect(names('INTERFACE zif_later DEFERRED.', NOW)).toEqual([]);
  expect(names('INTERFACE zif_order.\nENDINTERFACE.', BEFORE)).toEqual([]);
});

test.describe('requirements the owner binds', () => {
  const binding = (line: string, version: string) => readStatedRequirements(`${line}\nREPORT z.`, version).map((r) => r.binding);
  test('"no … are permitted" and "Approved target" bind', () => {
    expect(binding('* REQUIREMENTS\n* - No new ERP-side tables are permitted.', NOW)).toEqual([true]);
    expect(binding('* REQUIREMENTS\n* - No new ERP-side tables are permitted.', BEFORE)).toEqual([false]);
    expect(binding('* Approved target: SAP BTP.', NOW)).toEqual([true]);
    expect(binding('* Approved target: SAP BTP.', BEFORE)).toEqual([false]);
  });
  test('a hedge still softens them', () => {
    expect(binding('* Approved target: possibly SAP BTP.', NOW)).toEqual([false]);
  });
});

test('a review task names what is open', () => {
  const tasks = (code: string) => deriveReviewTasks(code).tasks.map((t) => t.task);
  expect(tasks(abap('REPORT z.', 'TYPES BEGIN OF ty.', 'INCLUDE TYPE gty.', 'TYPES END OF ty.'))).toEqual([]);
  expect(tasks('REPORT z.\nINCLUDE zmissing.')[0]).toContain('ZMISSING');
  expect(tasks('REPORT z.\nCALL METHOD (lv_class)=>run.')[0]).toContain('Name the classes lv_class takes');
  expect(tasks('REPORT z.\nCALL METHOD lo->(lv_meth).')[0]).toContain('Name the methods lv_meth takes');
});

test('a hook names every class it hands its work to', () => {
  const hook = (body: string, reads390: boolean) => readHookImplementations(readStatements(abap('CLASS zcl_i IMPLEMENTATION.', 'METHOD if_ex_badi~run.', body, 'ENDMETHOD.', 'ENDCLASS.')), '', { engineReads: true, reads390 })[0].delegatedTo;
  expect(hook('zcl_a=>run( ).\nzcl_b=>run( ).', true)).toBe('ZCL_A and ZCL_B');
  expect(hook('zcl_a=>run( ).\nzcl_a=>log( ).', true)).toBe('ZCL_A');
  expect(hook('zcl_a=>run( ).\nzcl_b=>run( ).', false)).toBe('ZCL_A');
});

test.describe('the sentence of an ELSE', () => {
  const said = (conditions: string[], version: string) => {
    const code = abap('REPORT z.', `IF ${conditions[0]}.`, '  lv_a = 1.', ...conditions.slice(1).flatMap((c) => [`ELSEIF ${c}.`, '  lv_a = 2.']), 'ELSE.', '  lv_a = 3.', 'ENDIF.');
    return buildBusinessStatements(code, { engineVersion: version }).map((s) => s.core).filter((t) => / to 3\b/.test(t)).join(' | ');
  };
  test('names every condition above it', () => {
    expect(said(['ls-netwr > 10000', 'ls-netwr < 100'], NOW)).toContain('at most 10000 and the net value is at least 100');
    expect(said(['ls-netwr > 10000', 'ls-netwr < 100'], BEFORE)).toContain('equal or greater net values');
  });
  test('the opposite of "not equal" is the value itself', () => {
    expect(said(['ls-netwr <> 0'], NOW)).toContain('If the net value is 0');
    expect(said(['ls-netwr <> 0'], BEFORE)).toContain('Other net values');
  });
  test('one condition keeps its short sentence', () => {
    // The same sentence; the business language of 3.9.0 says the variable without its technical prefix.
    expect(said(['ls-netwr > 10000'], NOW)).toBe(said(['ls-netwr > 10000'], BEFORE).replaceAll('the field lv_a', 'A'));
  });
});

test.describe('what a constant does', () => {
  const uses = (reads390: boolean, ...lines: string[]) => {
    const source = abap('REPORT z.', "CONSTANTS c_x TYPE c VALUE 'X'.", ...lines);
    return constantUsesOf(readStatements(source), 'c_x', 2, runFactsOf(source, reads390 ? NOW : BEFORE)).map((u) => u.kind);
  };
  test('only a comparison for equality limits a read to the value', () => {
    expect(uses(true, 'SELECT * FROM vbak INTO TABLE lt WHERE loekz = c_x.')).toEqual(['filter']);
    expect(uses(true, 'SELECT * FROM vbak INTO TABLE lt WHERE loekz <> c_x.')).toEqual(['selects']);
    expect(uses(true, 'DELETE lt WHERE loekz = c_x.')).toEqual(['selects']);
    expect(uses(false, 'SELECT * FROM vbak INTO TABLE lt WHERE loekz <> c_x.')).toEqual(['filter']);
  });
  test('MOVE writes it', () => {
    expect(uses(true, 'MOVE c_x TO ls-flag.', 'INSERT ztab FROM ls.')).toEqual(['sets']);
    // Nothing writes the field: the program sets it, and no more is said.
    expect(uses(true, 'MOVE c_x TO ls-flag.')).toEqual(['assigns']);
    expect(uses(false, 'MOVE c_x TO ls-flag.')).toEqual([]);
  });
  test('a local constant is known in its routine only', () => {
    const source = abap('REPORT z.', 'FORM a.', "CONSTANTS c_x TYPE c VALUE 'X'.", 'ls-a = c_x.', 'ENDFORM.', 'FORM b.', 'ls-b = c_x.', 'ENDFORM.', 'START-OF-SELECTION.', 'PERFORM a.', 'PERFORM b.');
    const code = readStatements(source);
    expect(constantUsesOf(code, 'c_x', 3, runFactsOf(source, NOW)).map((u) => u.lineStart)).toEqual([4]);
    expect(constantUsesOf(code, 'c_x', 3).map((u) => u.lineStart)).toEqual([4, 7]);
  });
});

test.describe('what a key user can take over', () => {
  const list = (version: string, ...lines: string[]) => {
    const read = buildAbapEvidence(abap('REPORT zlist.', 'DATA lt TYPE TABLE OF i_country.', 'SELECT land1 FROM t005 INTO TABLE lt.', ...lines), 'zlist.abap', undefined, undefined, version).keyUser;
    return { candidates: read?.candidates.filter((c) => c.part.kind === 'list').length ?? 0, blockers: read?.rejected.filter((r) => r.part.kind === 'list').flatMap((r) => r.blockers.map((b) => b.code)) ?? [] };
  };
  const alv = "CALL FUNCTION 'REUSE_ALV_GRID_DISPLAY' TABLES t_outtab = lt.";
  test('an ALV function module shows a list', () => {
    expect(list(NOW, alv)).toEqual({ candidates: 1, blockers: [] });
    expect(list(BEFORE, alv).blockers).toContain('no-list-output');
  });
  test('a method of a class the source does not hold keeps the list open', () => {
    expect(list(NOW, 'DATA lo TYPE REF TO zcl_price.', 'lo->calc( ).', 'WRITE sy-tabix.').blockers).toContain('logic-not-in-source');
    expect(list(BEFORE, 'DATA lo TYPE REF TO zcl_price.', 'lo->calc( ).', 'WRITE sy-tabix.').blockers).not.toContain('logic-not-in-source');
  });
});

test('a count of zero beside a method without a count is no measured zero', () => {
  const row = (counts: Array<number | null>) => joinUsageWithEvidence(
    { source: 'scmon', records: counts.map((callCount) => ({ objectName: 'ZCL_X', callCount, source: 'scmon' })), window: { from: '2024-01-01', to: '2025-12-31', days: 730 } } as never,
    { findings: [] } as never, {} as never, () => false).find((r) => r.objectName === 'ZCL_X');
  expect(row([0, null])?.callCount).toBeNull();
  expect(row([null, 0])?.callCount).toBeNull();
  expect(row([0, 0])?.callCount).toBe(0);
  expect(row([5, null])?.callCount).toBe(5);
});

test('a RAP application is not said to run in SAP GUI', () => {
  const pros = (version: string) => {
    const evidence = buildAbapEvidence('REPORT z.\nWRITE 1.', 'z.abap', undefined, undefined, version);
    return JSON.stringify(routeExtensibility(evidence, 'private', version));
  };
  expect(pros(NOW)).not.toContain('integration with SAP GUI');
  expect(pros(BEFORE)).toContain('integration with SAP GUI');
});

test('a call between a read and the test of sy-subrc ends the search for what set it', () => {
  const asked = (call: string, version: string) => {
    const code = abap('FORM x.', '  READ TABLE gt_customers INTO gs_customer INDEX 1.', `  ${call}`, '  IF sy-subrc = 0.', '  ENDIF.', 'ENDFORM.');
    return conditionToQuestion('sy-subrc = 0', plainContext(code, { engineVersion: version }), 4).question;
  };
  expect(asked('PERFORM check_status.', NOW)).toBe('Previous step successful?');
  expect(asked('PERFORM check_status.', BEFORE)).toBe('Customer found?');
  expect(asked('lo_check->run( ).', NOW)).toBe('Previous step successful?');
  expect(asked('CLEAR gv_text.', NOW)).toBe('Customer found?');
  expect(asked('IF gv_log = 1. PERFORM add_log. ENDIF.', NOW)).toBe('Customer found?');
});
