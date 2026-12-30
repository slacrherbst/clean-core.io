import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { STANDARD_ANSWER_LIMIT, STANDARD_NONE_SENTENCE, linesOfMatch } from '../lib/abap/standard-answer';
import { MAX_STANDARD_MATCHES } from '../lib/abap/standard-match';
import { STANDARD_LIBRARY, standardAnswerOf } from '../lib/standard-library';
import { findingsOf } from '../lib/it-findings-build';
import { knownFunctions } from '../lib/decide-view';
import { standardAnswerBlocks, workshopAgendaBlocks, type FitCheck } from '../lib/fit-check';
import { blocksMarkdown } from '../lib/requirements-export';
import type { StandardTouch } from '../lib/standard-touch';

/**
 * Release 3.9.2: "Could SAP standard already do this?" - the matcher, its library and the places that show the answer.
 * Server-free.
 */
const ROOT = path.resolve(__dirname, '..');
const V = '3.9.2';
const program = (...lines: string[]) => lines.join('\n');

const BLOCK_SUPPLIERS = program(
  '*& Report  Z_SUPPLIER_BLOCK',
  '*& Block suppliers for purchasing after 24 months without an order',
  'REPORT z_supplier_block.',
  'DATA: lt_lfa1 TYPE TABLE OF lfa1, ls_lfa1 TYPE lfa1.',
  'SELECT * FROM lfa1 INTO TABLE lt_lfa1 WHERE sperm = space.',
  'LOOP AT lt_lfa1 INTO ls_lfa1.',
  "  UPDATE lfm1 SET sperm = 'X' WHERE lifnr = ls_lfa1-lifnr.",
  "  UPDATE lfa1 SET sperm = 'X' WHERE lifnr = ls_lfa1-lifnr.",
  'ENDLOOP.',
);
const OWN_TASK = program(
  '*& Counts the parking spaces of the visitors',
  'REPORT z_parking.',
  'DATA: lv_count TYPE i.',
  'SELECT COUNT(*) FROM zparking INTO lv_count WHERE taken = space.',
  'WRITE: / lv_count.',
);

test.describe('the matcher', () => {
  test('names a standard function with the lines that show the task and what to check', () => {
    const answer = standardAnswerOf(BLOCK_SUPPLIERS, V);
    expect(answer.outcome).toBe('known');
    const [first] = answer.matches;
    expect(first.id).toBe('supplier-purchasing-block');
    expect(first.sentence).toBe(`SAP has a standard function for this: ${first.name}. Whether it fits you has to be checked.`);
    expect(new Set(first.signs.map((s) => s.kind)).size, 'two kinds of signs agree').toBeGreaterThan(1);
    expect(first.check.length).toBeGreaterThan(0);
    const count = BLOCK_SUPPLIERS.split('\n').length;
    for (const l of linesOfMatch(first)) expect(l).toBeLessThanOrEqual(count);
    expect(linesOfMatch(first)).toEqual([...linesOfMatch(first)].sort((a, b) => a - b));
  });

  test('says openly that none is known, without saying that SAP has none', () => {
    const answer = standardAnswerOf(OWN_TASK, V);
    expect(answer).toMatchObject({ outcome: 'none', matches: [], sentence: STANDARD_NONE_SENTENCE });
    expect(answer.sentence).toContain('does not mean that SAP has none');
  });

  test('SAP tables alone name nothing: the program has to say the task as well', () => {
    const silent = BLOCK_SUPPLIERS.replace(/^\*&.*\n/gm, '').replace(/z_supplier_block/g, 'z_run_01');
    expect(standardAnswerOf(silent, V).matches).toEqual([]);
  });

  test('what a comment says the program does not do is no sign', () => {
    const said = program('*& Counts the parking spaces', '*& No dunning run, no dunning notice', 'REPORT z_parking.', 'SELECT * FROM knb5 INTO TABLE lt.');
    expect(standardAnswerOf(said, V).matches.map((m) => m.id)).not.toContain('dunning-run');
  });

  test('the shipped examples: at most three, never a claim that it fits', () => {
    const dir = path.join(ROOT, 'public/starter-examples');
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.abap'))) {
      const answer = standardAnswerOf(fs.readFileSync(path.join(dir, file), 'utf8'), V);
      expect(answer.matches.length, file).toBeLessThanOrEqual(MAX_STANDARD_MATCHES);
      expect([answer.sentence, ...answer.matches.map((m) => m.sentence)].join(' '), file).not.toMatch(/\b(covers?|covered|replaces?|instead)\b/i);
    }
  });
});

test.describe('the library', () => {
  test('every entry has a source, something to check and a sign; no id twice', () => {
    expect(STANDARD_LIBRARY.length).toBeGreaterThan(500);
    expect(new Set(STANDARD_LIBRARY.map((e) => e.id)).size).toBe(STANDARD_LIBRARY.length);
    for (const e of STANDARD_LIBRARY) {
      expect(e.sources.length, e.id).toBeGreaterThan(0);
      for (const s of e.sources) expect(s.url === null || s.url.startsWith('https://github.com/SAP'), `${e.id}: ${s.url}`).toBe(true);
      expect(e.check.length, e.id).toBeGreaterThan(0);
      expect(e.signs.words.length, e.id).toBeGreaterThan(0);
      expect(`${e.name} ${e.does}`, e.id).not.toMatch(/[—–]/);
    }
  });

  test('the data and the matcher stay on the server: no client component loads them', () => {
    const files = (dir: string): string[] =>
      fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(`${dir}/${d.name}`) : /\.tsx?$/.test(d.name) ? [`${dir}/${d.name}`] : []));
    const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
    const resolve = (from: string, spec: string) => {
      const base = spec.startsWith('@/') ? spec.slice(2) : path.posix.join(path.posix.dirname(from), spec);
      return [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, base].find((c) => fs.existsSync(path.join(ROOT, c)) && fs.statSync(path.join(ROOT, c)).isFile());
    };
    const imports = (f: string): string[] => {
      const out: string[] = [];
      const visit = (n: ts.Node) => {
        if ((ts.isImportDeclaration(n) && !n.importClause?.isTypeOnly) || (ts.isExportDeclaration(n) && !n.isTypeOnly)) {
          if (n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) out.push(n.moduleSpecifier.text);
        } else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteralLike(n.arguments[0])) out.push(n.arguments[0].text);
        ts.forEachChild(n, visit);
      };
      visit(ts.createSourceFile(f, read(f), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS));
      return out.filter((s) => s.startsWith('.') || s.startsWith('@/'));
    };
    const stack = [...files('app'), ...files('components')].filter((f) => /^\s*(?:\/\*[\s\S]*?\*\/\s*)?['"]use client['"]/.test(read(f)));
    expect(stack.length).toBeGreaterThan(50);
    const seen = new Set<string>();
    while (stack.length) {
      const f = stack.pop()!;
      if (seen.has(f)) continue;
      seen.add(f);
      if (!/\.tsx?$/.test(f)) continue;
      for (const spec of imports(f)) { const next = resolve(f, spec); if (next) stack.push(next); }
    }
    expect(seen.has('lib/abap/standard-answer.ts'), 'the walk reaches the shape').toBe(true);
    for (const f of ['lib/standard-library.ts', 'lib/abap/standard-match.ts', 'lib/generated/standard-library.json']) expect(seen.has(f), f).toBe(false);
  });
});

test.describe('where the answer is shown', () => {
  const touch = {
    sentence: 'It touches the standard.', areas: [], departures: [],
    gate: { outcome: 'offered', classes: ['A'], signals: [{ cls: 'A', text: 'It changes supplier master data.', anchors: [{ lineStart: 7, lineEnd: null }] }] },
  } as unknown as StandardTouch;
  const check: FitCheck = { questions: [], unlinked: [], revision: 0 };

  test('the findings of a 3.9.2 run carry it; a run of 3.9.1 keeps what it had', () => {
    const now = findingsOf(BLOCK_SUPPLIERS, 'a.abap', 'private', undefined, V);
    const before = findingsOf(BLOCK_SUPPLIERS, 'a.abap', 'private', undefined, '3.9.1');
    expect(now.standard?.matches[0].id).toBe('supplier-purchasing-block');
    expect('standard' in before).toBe(false);
    expect('standard' in findingsOf(BLOCK_SUPPLIERS, 'a.abap', 'private', undefined, null)).toBe(false);
  });

  test('Decide names the functions with their lines, an open none, and nothing for an older run', () => {
    const on = (standard?: ReturnType<typeof standardAnswerOf>) => knownFunctions({ findings: { standard } as never });
    const known = on(standardAnswerOf(BLOCK_SUPPLIERS, V));
    expect(known[0].lines[0][0]).toBeGreaterThan(0);
    expect(known[0].check).toBeTruthy();
    expect(on(standardAnswerOf(OWN_TASK, V))).toEqual([]);
    expect(on()).toEqual([]);
    // The page says the sentence of the answer where none is known, and what an older run did not read.
    const view = fs.readFileSync(path.join(ROOT, 'components/decide/DecideView.tsx'), 'utf8');
    expect(view).toContain('facts.findings.standard?.sentence ??');
    expect(view).toContain('This analysis was made before we compared programs with SAP functions.');
    expect(view).toContain('Nothing here says that SAP standard covers the work.');
  });

  test('the workshop package lists them with source and question; without an answer it is as before', () => {
    const base = { projectName: 'P', fileName: 'a.abap', date: '2026-12-30', touch, check };
    const md = blocksMarkdown(workshopAgendaBlocks({ ...base, standard: standardAnswerOf(BLOCK_SUPPLIERS, V) }));
    expect(md).toContain('Could SAP standard already do this?');
    expect(md).toContain(STANDARD_ANSWER_LIMIT);
    expect(blocksMarkdown(standardAnswerBlocks(standardAnswerOf(OWN_TASK, V)))).toContain(STANDARD_NONE_SENTENCE);
    expect(workshopAgendaBlocks(base)).toEqual(workshopAgendaBlocks({ ...base, standard: null }));
    expect(blocksMarkdown(workshopAgendaBlocks(base))).not.toContain('Could SAP standard');
  });
});
