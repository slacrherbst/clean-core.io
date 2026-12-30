import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import * as abaplint from '@abaplint/core';
import { STARTER_EXAMPLES } from '../lib/starter-examples';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { routeExtensibility } from '../lib/abap/extensibility-router';
import { readCallGraph } from '../lib/abap/call-graph';
import { readSource } from '../lib/first-look';
import { findingRows } from '../lib/findings-view';
import { APP_VERSION } from '../lib/version';
import { EXAMPLES_DIR, readExampleAsOf3017 } from './helpers/starter-example-files';

/**
 * Roadmap 3.0.18 — the starter examples are correct ABAP with no dead code.
 *
 * The end-to-end check of every example (18.10.2026) found the shipped sources faulty: an indented `*` used as a
 * comment (Z_SALES_ORDER_CREATOR L70, a syntax error in ABAP), `INSERT … FROM @VALUE #( … )` (ZLEGACY_…_1000LOC
 * L500 and L524, a host expression is `@( … )`), a byte-order mark in front of the 1,000-line example, a price typed
 * as a screen OK code (`sscrfields-ucomm`, Z_MATERIAL_STOCK_CALC L16), and dead code: 17 FORMs and 2 MODULEs nothing
 * reached in the 1,000-line example (fourteen of them one routine copied fourteen times, 32 % of the file), 13 FORMs
 * nothing performed in the PO demo (22 %). A reader who loads an example meets that code first.
 *
 * Each check below runs on the shipped files and, to show it is not vacuous, on the copies as they shipped until
 * 3.0.17 (tests/fixtures/starter-examples-3.0.17/), where it must find the defect. Server-free.
 */

const read = (file: string) => fs.readFileSync(path.join(EXAMPLES_DIR, file), 'utf8');
const LEGACY = 'ZLEGACY_ORDER_FULFILLMENT_AUDIT_1000LOC.abap';
const PO = 'Z_MM_PO_APPROVAL.abap';

/** abaplint at the newest release: the lines it cannot parse at all. */
function parserErrors(source: string): number[] {
  const text = source.replace(/^﻿/, '');
  const name = /REPORT\s+(\w+)/i.exec(text)?.[1]?.toLowerCase() ?? 'zexample';
  const config = new abaplint.Config(JSON.stringify({ ...abaplint.Config.getDefault().get(), syntax: { version: 'v757', errorNamespace: '.' } }));
  const registry = new abaplint.Registry(config);
  registry.addFile(new abaplint.MemoryFile(`${name}.prog.abap`, text));
  registry.parse();
  return registry.findIssues().filter((i) => i.getKey() === 'parser_error').map((i) => i.getStart().getRow());
}

const unreached = (source: string) => readSource(source.replace(/\r\n/g, '\n')).skeleton.notDrawn.unreached.map((u) => u.name);

test.describe('every shipped starter example is ABAP abaplint parses, with no byte-order mark', () => {
  for (const example of STARTER_EXAMPLES) {
    test(`${example.file}: no parser error, no BOM`, () => {
      const source = read(example.file);
      expect(source.charCodeAt(0), 'a byte-order mark in front of the source').not.toBe(0xfeff);
      expect(parserErrors(source)).toEqual([]);
    });
  }

  test('the check finds what 3.0.17 shipped: L500 and L524 of the 1,000-line example, and its BOM', () => {
    const old = readExampleAsOf3017(LEGACY);
    expect(old.charCodeAt(0)).toBe(0xfeff);
    expect(parserErrors(old)).toEqual([500, 524]);
  });

  test('an indented asterisk is not a comment: the check finds it', () => {
    const shipped = read('Z_SALES_ORDER_CREATOR.txt');
    expect(shipped).toContain('  " Call BAPI Function Module Simulation');
    const before = shipped.replace('  " Call BAPI Function Module Simulation', '  * Call BAPI Function Module Simulation');
    expect(parserErrors(before)).toEqual([70]);
  });

  test('Z_MATERIAL_STOCK_CALC types its price as a price, not as a screen OK code', () => {
    const line16 = read('Z_MATERIAL_STOCK_CALC.txt').split(/\r?\n/)[15];
    expect(line16).toMatch(/^\s+netpr TYPE p LENGTH 11 DECIMALS 2,/);
    expect(read('Z_MATERIAL_STOCK_CALC.txt')).not.toMatch(/sscrfields/i);
  });
});

test.describe('no shipped starter example carries code nothing reaches', () => {
  for (const example of STARTER_EXAMPLES) {
    test(`${example.file}: every routine is reached, no routine is a copy of another`, () => {
      const source = read(example.file);
      expect(unreached(source)).toEqual([]);
      expect(readSource(source.replace(/\r\n/g, '\n')).skeleton.notDrawn.clones).toEqual([]);
      expect(readCallGraph(source).unreachable).toEqual([]);
    });
  }

  test('the check finds the dead code 3.0.17 shipped: 19 regions in the 1,000-line example, 13 in the PO demo', () => {
    expect(unreached(readExampleAsOf3017(LEGACY))).toHaveLength(19);
    expect(unreached(readExampleAsOf3017(PO))).toHaveLength(13);
  });

  test('the 1,000-line example keeps its promise: exactly 1,000 lines', () => {
    const lines = read(LEGACY).replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
    expect(lines).toHaveLength(1000);
    expect(STARTER_EXAMPLES.find((e) => e.file === LEGACY)?.lines).toBe(1000);
  });

  test('the PO demo calls the checks its rules BR-007, BR-008 and BR-012 stand in', () => {
    const graph = readCallGraph(read(PO));
    const callers = (target: string) => graph.edges.filter((e) => e.to === target).map((e) => e.from);
    expect(callers('CHECK_MATERIAL_STATUS')).toEqual(['CHECK_REQUISITION']);
    expect(callers('CHECK_ACCOUNT_ASSIGNMENT')).toEqual(['CHECK_REQUISITION']);
    expect(callers('CHECK_COST_CENTER')).toEqual(['CHECK_ACCOUNT_ASSIGNMENT']);
  });
});

test.describe('what the engine says about the shipped examples since 3.0.18 (private edition)', () => {
  // Measured 18.10.2026 on the corrected sources. Before (3.0.17): 1,000-line example 45 findings (26 rows), score 45,
  // 17 rules; PO demo 33 findings (27 rows), score 37, 12 rules. The other examples did not move.
  // Those figures were taken while APP_VERSION was still v3.0.17, so the 3.0.18 engine gates were off. Since the
  // version bump (4d0f9cef) they are on, and 03f0ffe6 adds exactly these findings and nothing else (checked against
  // engine v3.0.17 on the same sources, 19.10.2026): E7 dataset-io in Z_INVOICE_EXTRACTOR (L58, L64, L82; score 87
  // -> 83), E6 classic-api for BAPI_SALESORDER_CREATEFROMDAT2 (Z_SALES_ORDER_CREATOR L71), SAP_WAPI_CREATE_EVENT
  // and BAPI_PO_CREATE1 (PO demo L421, L475), GUID_CREATE and DATE_COMPUTE_DAY (1,000-line example L219, L935). A
  // classic API costs no score points, so only the invoice score moves.
  // Since the v3.4.0 bump the 3.4.0 gate (ENGINE_READS_340_FROM) is on, and the PO demo gains exactly one finding:
  // the class gap (ER-03, owner decision 22.11.2026), `unreleased-class` CL_MM_INTERNAL at L845, one finding for the
  // whole file and one more row (26 -> 27 findings, 23 -> 24 rows). It costs no score points; score, route and
  // rules stay. No other example names a class SAP grades C or D.
  // Engine 5 (3.9.0), read finding by finding on 30.12.2026. New findings: the statements ABAP Cloud does not have
  // (selection screen, MESSAGE, list output: five points for the first, one for each more, twelve at most), the commit
  // and rollback BAPIs, a function module SAP does not list, and the runtime risks, which are free. In exchange list
  // output and local calls are no longer "not assessed" (five points a kind), so every score moves by less than its
  // new findings, and Z_SALES_ORDER_CREATOR gains: its commit is read now. The 1,000-line example loses one finding, the
  // "checks display only" at L200: the change check for the update run stands at L208. The routes stay. More rules:
  // conditions without a fixed value and filters of a read are rules too.
  // 3.9.1 moves the rules only (RULES_AT_390 keeps the count before): a missing entry in front of a fixed value (class C, status
  // NO_RATE, PURCH_LEAD), the limit not kept, a score that is not zero, and one rule per arm with a value of its own.
  // The freight check's test run mark is no rule any more: it only writes a line on the list.
  // 3.9.2 moves the rules only (RULES_AT_391 keeps the count before): the block list and the notification setting of the PO demo,
  // the valid entry of the rate card, and in the 1,000-line example the customer record a first large order is read from (L868).
  // 3.9.5 moves the freight check only (RULES_AT_394): the read of the valid rate and the answer NO_RATE when there is none
  // (L247 to L255) are one rule, with the condition of the read and the consequence of the miss.
  const EXPECTED: Record<string, { findings: number; rows: number; score: number; route: string; rules: number }> = {
    'Z_MATERIAL_STOCK_CALC.txt': { findings: 5, rows: 5, score: 90, route: 'In-App (ABAP Cloud)', rules: 4 },
    'Z_INVOICE_EXTRACTOR.txt': { findings: 10, rows: 8, score: 80, route: 'In-App (ABAP Cloud)', rules: 1 },
    'Z_SALES_ORDER_CREATOR.txt': { findings: 5, rows: 5, score: 94, route: 'In-App (ABAP Cloud)', rules: 0 },
    // 3.0.19, the key-user example; what the key-user engine reads of it is pinned in tests/key-user-3019.spec.ts.
    'Z_SD_DELIVERY_PRIORITY.abap': { findings: 5, rows: 5, score: 92, route: 'In-App (ABAP Cloud)', rules: 6 },
    'Z_MM_PO_APPROVAL.abap': { findings: 39, rows: 31, score: 38, route: 'In-App (ABAP Cloud)', rules: 25 },
    // Side-by-side since 3.8.0 by the operating requirement its header states, no longer by its RFC.
    'Z_SD_FREIGHT_RATE_CHECK.abap': { findings: 19, rows: 16, score: 78, route: 'Side-by-Side (SAP BTP)', rules: 21 },
    // On-stack since 3.8.0: its RFC and its batch input are work on either target and choose no route.
    [LEGACY]: { findings: 54, rows: 38, score: 34, route: 'In-App (ABAP Cloud)', rules: 69 },
  };

  /** What a run signed by 3.8.0 keeps: findings, rows, score, rules. */
  const AT_380: Record<string, [number, number, number, number]> = {
    'Z_MATERIAL_STOCK_CALC.txt': [3, 3, 91, 3],
    'Z_INVOICE_EXTRACTOR.txt': [6, 5, 83, 0],
    'Z_SALES_ORDER_CREATOR.txt': [1, 1, 90, 0],
    'Z_SD_DELIVERY_PRIORITY.abap': [3, 3, 93, 1],
    'Z_MM_PO_APPROVAL.abap': [27, 24, 40, 12],
    'Z_SD_FREIGHT_RATE_CHECK.abap': [10, 10, 82, 14],
    [LEGACY]: [40, 32, 40, 30],
  };

  /** Rules of a run signed by 3.9.0. */
  const RULES_AT_390: Record<string, number> = {
    'Z_MATERIAL_STOCK_CALC.txt': 4, 'Z_INVOICE_EXTRACTOR.txt': 1, 'Z_SALES_ORDER_CREATOR.txt': 0, 'Z_SD_DELIVERY_PRIORITY.abap': 5,
    'Z_MM_PO_APPROVAL.abap': 21, 'Z_SD_FREIGHT_RATE_CHECK.abap': 19, [LEGACY]: 63,
  };

  /** Rules of a run signed by 3.9.1. */
  const RULES_AT_391: Record<string, number> = {
    'Z_MATERIAL_STOCK_CALC.txt': 4, 'Z_INVOICE_EXTRACTOR.txt': 1, 'Z_SALES_ORDER_CREATOR.txt': 0, 'Z_SD_DELIVERY_PRIORITY.abap': 6,
    'Z_MM_PO_APPROVAL.abap': 23, 'Z_SD_FREIGHT_RATE_CHECK.abap': 21, [LEGACY]: 68,
  };

  /** Rules of a run signed by 3.9.4, where 3.9.5 reads another number. */
  const RULES_AT_394: Record<string, number> = { 'Z_SD_FREIGHT_RATE_CHECK.abap': 22 };

  test('one row per shipped example', () => {
    expect(Object.keys(EXPECTED).sort()).toEqual(STARTER_EXAMPLES.map((e) => e.file).sort());
    expect(Object.keys(AT_380).sort()).toEqual(Object.keys(EXPECTED).sort());
  });

  for (const [file, want] of Object.entries(EXPECTED)) {
    test(`${file}: ${want.findings} findings, score ${want.score}, ${want.rules} rules`, () => {
      const source = read(file).replace(/\r\n/g, '\n');
      const evidence = buildAbapEvidence(source, file, 'private', undefined, APP_VERSION);
      const route = routeExtensibility(evidence, 'private', APP_VERSION);
      expect({
        findings: evidence.findings.length,
        rows: findingRows(evidence.findings).length,
        score: route.cleanCoreScore,
        route: route.recommendedRoute,
        rules: readSource(source).ruleSet.rules.length,
      }).toEqual(want);
      expect(readSource(source, '3.9.4').ruleSet.rules.length).toBe(RULES_AT_394[file] ?? want.rules);
      expect(readSource(source, '3.9.1').ruleSet.rules.length).toBe(RULES_AT_391[file]);
      expect(readSource(source, '3.9.0').ruleSet.rules.length).toBe(RULES_AT_390[file]);
      const before = buildAbapEvidence(source, file, 'private', undefined, '3.8.0');
      const route380 = routeExtensibility(before, 'private', '3.8.0');
      expect(route380.recommendedRoute).toBe(want.route);
      expect([before.findings.length, findingRows(before.findings).length, route380.cleanCoreScore, readSource(source, '3.8.0').ruleSet.rules.length]).toEqual(AT_380[file]);
    });
  }
});
