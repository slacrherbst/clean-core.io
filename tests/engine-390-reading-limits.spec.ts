import { test, expect } from '@playwright/test';
import { buildProcessFacts } from '../lib/abap/process-facts';
import { buildProcessSkeleton } from '../lib/abap/process-skeleton';
import { resolveDynamicCalls } from '../lib/abap/dynamic-call-resolution';
import { MACRO_STATEMENTS_READ, macroExpansionEnds } from '../lib/abap/skeleton/macro-budget';
import { readSource } from '../lib/engine4/index';
import { effectSummary } from '../lib/engine4/effects';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { closedNames, OPEN } from '../lib/abap/closed-names';
import { callGraph } from '../lib/engine4/calls';
import { CANDIDATES_READ } from '../lib/engine4/values';
import { references } from '../lib/engine4/references';

/**
 * Release 3.9.0: what a derivation reads once, and how far it reads (`ENGINE_READS_390_FROM`). Every assertion counts
 * results, never time. Server-free.
 */
const macro = (name: string, body: string[]) => [`DEFINE ${name}.`, ...body, 'END-OF-DEFINITION.'];
const program = (statements: number, calls: number) => [
  'REPORT z.',
  ...macro('put', Array.from({ length: statements }, (_, i) => `UPDATE zt${i} SET a = 1.`)),
  'START-OF-SELECTION.',
  ...Array.from({ length: calls }, () => 'put.'),
].join('\n');

test.describe('macro bodies', () => {
  test('a macro called from macros is read once, however often it is called', () => {
    const nested = (levels: number, width: number) => {
      const src = ['REPORT z.'];
      // The innermost first: a macro is defined before the body that calls it.
      for (let l = levels - 1; l >= 0; l--) src.push(...macro(`m${l}`, l === levels - 1 ? ['UPDATE vbak SET a = 1.'] : Array.from({ length: width }, () => `m${l + 1}.`)));
      return [...src, 'START-OF-SELECTION.', 'm0.', 'PERFORM f.', 'FORM f.', 'm0.', 'ENDFORM.'].join('\n');
    };
    const read = readSource(nested(4, 60));
    const summary = effectSummary(read.statements, read.tree);
    expect(summary.program.writes).toEqual(['VBAK']);
    expect(summary.routines.get('FORM F')!.direct).toHaveLength(1);
    const map = buildProcessSkeleton(nested(12, 12), { engineVersion: '3.9.0' });
    expect(map.nodes.length).toBeLessThan(20);
  });

  test('macros that name each other end', () => {
    const src = ['REPORT z.'];
    for (let i = 0; i < 9; i++) src.push(...macro(`r${i}`, Array.from({ length: 9 }, (_, j) => `r${j}.`)));
    src.push('START-OF-SELECTION.', 'PERFORM f.', 'FORM f.', 'r0.', 'UPDATE vbak SET a = 1.', 'ENDFORM.');
    const map = buildProcessSkeleton(src.join('\n'), { engineVersion: '3.9.0' });
    expect(map.nodes.some((n) => n.kind === 'write' && n.label === 'VBAK')).toBe(true);
  });

  test('the limit counts body statements per call and names the line of the first call past it', () => {
    const facts = buildProcessFacts(program(4, 10));
    expect(macroExpansionEnds(facts.statements, facts.structure, 40)).toBeNull();
    // The body stands on lines 2-7, START-OF-SELECTION on 8, the calls from 9 on; the ninth reads statement 33 to 36.
    expect(macroExpansionEnds(facts.statements, facts.structure, 35)).toBe(17);
  });

  test('past the limit a call is a note, not steps; a run of an older engine keeps its map', () => {
    const src = program(200, MACRO_STATEMENTS_READ / 200 + 3);
    const now = buildProcessSkeleton(src, { engineVersion: '3.9.0' });
    const before = buildProcessSkeleton(src, { engineVersion: '3.8.0' });
    const writes = (m: typeof now) => m.nodes.filter((n) => n.kind === 'write').length;
    expect(writes(now)).toBe(MACRO_STATEMENTS_READ);
    expect(writes(before)).toBe(MACRO_STATEMENTS_READ + 600);
    expect(now.notes.filter((n) => n.reason === 'reading-limit-reached')).toHaveLength(1);
    expect(now.notes.filter((n) => /not read at this call/.test(n.detail))).toHaveLength(3);
    expect(before.notes.some((n) => n.reason === 'reading-limit-reached')).toBe(false);
  });

  test('below the limit both engines draw the same map', () => {
    const src = program(10, 200);
    expect(buildProcessSkeleton(src, { engineVersion: '3.9.0' })).toEqual(buildProcessSkeleton(src, { engineVersion: '3.8.0' }));
  });
});

test.describe('names computed at run time', () => {
  const uses = (values: number, calls: number) => [
    'REPORT z.', 'START-OF-SELECTION.',
    ...Array.from({ length: values }, (_, i) => `PERFORM f USING 'Z_${i}'.`),
    'FORM f USING p.', ...Array.from({ length: calls }, () => 'CALL FUNCTION p.'), 'ENDFORM.',
  ].join('\n');

  test('every use of one parameter shares one list of candidates', () => {
    const r = readSource(uses(50, 40));
    const open = references(r.statements, r.tree).references.filter((x) => x.via);
    expect(open).toHaveLength(40);
    expect(new Set(open.map((x) => x.candidates)).size).toBe(1);
    expect(open[0].candidates).toHaveLength(50);
    expect(open[0].provenance).toHaveLength(50);
  });

  test('past the limit an open name stays open and lists no candidates', () => {
    const r = readSource(uses(10, 5));
    const limit = { candidates: 30, cut: new Set<number>() };
    const open = references(r.statements, r.tree, limit).references.filter((x) => x.via);
    expect(open.map((x) => x.candidates!.length)).toEqual([10, 10, 10, 0, 0]);
    expect(open.every((x) => x.name === null && x.resolution === 'dynamic')).toBe(true);
    expect(limit.cut.size).toBe(2);
  });

  test('the map says where it stops listing candidates, from engine 3.9.0', () => {
    const src = uses(700, 400);
    const now = buildProcessSkeleton(src, { engineVersion: '3.9.0' });
    expect(now.notes.filter((n) => n.reason === 'reading-limit-reached')).toHaveLength(1);
    expect(buildProcessSkeleton(src, { engineVersion: '3.8.0' }).notes.some((n) => n.reason === 'reading-limit-reached')).toBe(false);
  });

  test('a call resolves from the assignment right before it, and only for a whole word', () => {
    const resolved = (lines: string[]) => [...resolveDynamicCalls(lines.map((text) => ({ text })))];
    expect(resolved(["lv = 'Z_A'", 'CALL FUNCTION lv'])).toEqual([[1, 'Z_A']]);
    expect(resolved(["lv = 'Z_A'", 'CLEAR lv_x', 'CALL FUNCTION lv'])).toEqual([[2, 'Z_A']]);
    expect(resolved(["lv = 'Z_A'", 'CLEAR lv', 'CALL FUNCTION lv'])).toEqual([]);
    expect(resolved(["CONSTANTS c TYPE string VALUE 'Z_C'", 'WRITE x', 'CALL FUNCTION c'])).toEqual([[2, 'Z_C']]);
  });

  test('what a run reaches, the statement inventory and the built texts read under the same limit', () => {
    // 3,000 values times 3,000 calls: nine million pairs without a limit.
    const src = uses(3000, 3000);
    const list = readSource(src);
    const limit = { candidates: CANDIDATES_READ, cut: new Set<number>() };
    expect(callGraph(list.statements, list.tree, { limit }).edges.length).toBeLessThan(CANDIDATES_READ + 10_000);
    expect(limit.cut.size).toBeGreaterThan(0);
    const now = buildAbapEvidence(src, 'z.abap', undefined, undefined, '3.9.0');
    // A FORM a parameter names is called; nothing is said to be unreached because a list was cut.
    expect(now.findings.some((f) => f.uncalled || f.unreachable)).toBe(false);
  });

  test('a name written by every statement is read once per name, not once per use', () => {
    const steps = Array.from({ length: 1500 }, (_, i) => `CONCATENATE s 'B' INTO s.\nSELECT * FROM (s) INTO TABLE t${i}.`);
    const src = ['REPORT z.', 'DATA s TYPE string.', 'START-OF-SELECTION.', "s = 'A'.", ...steps].join('\n');
    const names = closedNames(src);
    expect(names.textsOf('s', 6)).toEqual(['AB']);
    expect(names.textsOf('s', 3004)[0]).toContain(OPEN);
  });
});
