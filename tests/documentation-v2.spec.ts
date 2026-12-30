import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { demoProcessMap } from '../lib/demo-workspace';
import { DEMO_SOURCE_FILE } from '../lib/demo-marks';
import { buildProcessDocument } from '../lib/process-document-build';
import { readProcess, readRules, readSource } from '../lib/first-look';
import { explainBusinessRules } from '../lib/abap/business-rule-set-explain';
import { buildProcessFactsFor } from '../lib/abap/process-facts';
import { ruleBoard } from '../lib/design-view';
import { aroundTheMap } from '../lib/around-the-map';
import { documentationPage, chapterNumber, DOC_CHAPTERS } from '../lib/documentation-page';
import { figurePage, figureParts, figureScale, processFigure, processFigureSvg, FIGURE_MIN_SCALE } from '../lib/process-figure';
import { elementsOfPlane, processCounts } from '../lib/process-map';
import { readDocumentation } from '../lib/documentation-reading';
import { APP_VERSION } from '../lib/version';

/**
 * ADR-127 — Documentation as one page in the order of the Word file (DOC-N0 … DOC-N6). Server-free: the page's
 * model (`lib/documentation-page.ts`) and Figure 1 (`lib/process-figure.ts`) over the shipped demo example, and source
 * guards that hold what the v2 page leaves behind.
 */

const ROOT = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const SOURCE = read(path.join('public', 'starter-examples', DEMO_SOURCE_FILE)).replace(/\r\n/g, '\n');
const MODEL = demoProcessMap(SOURCE);
const DOC = buildProcessDocument({ source: SOURCE, map: MODEL });
const AROUND = (() => {
  const proc = readProcess(SOURCE);
  const ruleSet = readRules(SOURCE, proc, null);
  return aroundTheMap({ source: SOURCE, skeleton: proc.skeleton, ruleSet, processFacts: proc.facts, engineVersion: null, customerTexts: null, narrative: null });
})();
const PAGE = documentationPage({ document: DOC, model: MODEL, around: AROUND });
const READING = readDocumentation({ source: SOURCE, engineVersion: APP_VERSION, document: DOC });

test.describe('the page model (ADR-127)', () => {
  test('one step count: the tasks on the map\'s top level, the same as the map counts them (D9)', () => {
    const top = processCounts(elementsOfPlane(MODEL, null));
    expect(PAGE.stepCount).toBe(top.steps);
    expect(PAGE.answer.counts.find((c) => c.key === 'steps')?.value).toBe(top.steps);
    expect(PAGE.steps.length).toBeGreaterThan(0);
  });

  test('four numbers, each with its chapter (D5)', () => {
    expect(PAGE.answer.counts.map((c) => c.key)).toEqual(['steps', 'ends', 'rules', 'questions']);
    const chapters = new Set<string>(DOC_CHAPTERS.map((c) => c.key));
    for (const c of PAGE.answer.counts) expect(chapters.has(c.chapter)).toBe(true);
  });

  test('every step stands in exactly one of Analyze\'s phases, in order', () => {
    const listed = PAGE.phases.flatMap((p) => p.steps);
    expect(listed).toEqual(PAGE.steps.map((s) => s.position));
    expect(PAGE.phases.map((p) => p.title)).toEqual(AROUND.runs.map((r) => r.title));
  });

  test('the open questions are Analyze\'s, in its words (D7)', () => {
    expect(PAGE.questions.map((q) => q.text)).toEqual(AROUND.questions.map((q) => q.text));
    expect(PAGE.questionsMore).toBe(AROUND.questionsMore);
  });

  test('roles are read from the code — Analyze\'s "Who is involved" (D6)', () => {
    expect(PAGE.roles.map((r) => r.role)).toEqual(AROUND.who.map((r) => r.role));
  });

  test('eight chapters, numbered in the order of the page', () => {
    expect(DOC_CHAPTERS.map((c) => c.key)).toEqual(['short', 'process', 'rules', 'stops', 'changes', 'roles', 'questions', 'appendix']);
    DOC_CHAPTERS.forEach((c, i) => expect(chapterNumber(c.key)).toBe(i + 1));
    expect(new Set(DOC_CHAPTERS.map((c) => c.id)).size).toBe(DOC_CHAPTERS.length);
  });

  test('the reading of the source: every business rule once, the questions of Design in its words, every gap with its line', () => {
    const rules = READING.rules.flatMap((g) => g.rows.map((r) => r.id));
    expect(new Set(rules).size).toBe(rules.length);
    expect(rules.length).toBe(PAGE.rules.businessRules);
    expect(READING.questions.length).toBeGreaterThan(0);
    expect(READING.questions.length).toBeLessThanOrEqual(5);
    const read = readSource(SOURCE, APP_VERSION);
    const ex = explainBusinessRules(SOURCE, read.ruleSet, buildProcessFactsFor(SOURCE, APP_VERSION), APP_VERSION);
    expect(READING.questions.map((q) => q.key)).toEqual(ruleBoard(ex, {}).numbered.map((q) => q.key));
    for (const u of READING.unread) expect(u.line).toBeGreaterThan(0);
  });
});

test.describe('Figure 1 — the map, read-only (ADR-127 (2), (3))', () => {
  test('the figure draws the map\'s top level: the same elements and the same names as the file', () => {
    const figure = processFigure(MODEL);
    expect(figure).not.toBeNull();
    const top = elementsOfPlane(MODEL, null).filter((e) => e.tag !== 'boundaryEvent');
    const drawn = new Set(figure!.shapes.map((s) => s.id));
    for (const e of top) expect(drawn.has(e.id), e.id).toBe(true);
    expect(figure!.edges.length).toBeGreaterThan(0);
  });

  test('the steps carry the numbers of chapter 1', () => {
    const numbered = PAGE.figure!.shapes.filter((s) => s.step !== null);
    expect(numbered.length).toBe(PAGE.steps.filter((s) => PAGE.figure!.shapes.some((f) => f.id === s.id)).length);
    for (const s of numbered) expect(PAGE.steps.find((st) => st.id === s.id)?.position).toBe(s.step);
  });

  test('laid out for A4 in parts at a readable scale, together the whole figure (tests/export-figure-pages.spec.ts holds the rest)', () => {
    const figure = PAGE.figure!;
    const page = figurePage(figure);
    const scale = figureScale(figure, page);
    expect(scale).toBeGreaterThanOrEqual(FIGURE_MIN_SCALE);
    const parts = figureParts(figure);
    expect(parts.length).toBeGreaterThan(0);
    for (const p of parts) expect(p.width * scale).toBeLessThanOrEqual(page.width + 0.5);
    const area = parts.reduce((n, p) => n + p.width * p.height, 0);
    expect(Math.abs(area - figure.box.width * figure.box.height)).toBeLessThan(1);
  });

  test('the SVG escapes every text and names the figure', () => {
    const figure = processFigure({ ...MODEL, processName: 'A <b>&"name"' })!;
    const svg = processFigureSvg(figure);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain('A &lt;b&gt;&amp;&quot;name&quot;');
    expect(svg).not.toContain('<b>');
  });
});

test.describe('the one page, rendered (static markup)', () => {
  type Mod = { default: (props: Record<string, unknown>) => React.ReactElement | null };
  let mod: Mod | null = null;
  async function load(): Promise<Mod> {
    if (mod) return mod;
    const out = path.join(ROOT, 'tmp', 'documentation-v2', String(process.pid), 'DocumentationView.cjs');
    await build({
      entryPoints: [path.join(ROOT, 'components', 'documentation', 'DocumentationView.tsx')],
      outfile: out,
      bundle: true,
      format: 'cjs',
      platform: 'node',
      jsx: 'automatic',
      external: ['react', 'react-dom', 'react/jsx-runtime', 'firebase/*', 'lucide-react', 'next/*'],
      alias: { '@': ROOT },
      loader: { '.css': 'empty' },
      logLevel: 'silent',
    });
    mod = require(out) as Mod;
    return mod;
  }
  const render = async (props: Record<string, unknown> = {}) => {
    const { default: OnePage } = await load();
    return renderToStaticMarkup(React.createElement(OnePage, {
      page: PAGE,
      document: DOC,
      title: 'Emergency purchase approval',
      reading: READING,
      exports: { kinds: ['docx', 'html', 'md', 'print', 'bpmn'], onExport: () => undefined },
      analyzeHref: '/project/p/analyze',
      questionsHref: '/project/p/design?view=business#design-questions',
      next: { label: 'Testing', href: '/project/p/testing' },
      ...props,
    }));
  };

  test('the opening says what is in it, chapter 1 answers in short, and every format can be picked, Word first', async () => {
    const html = await render();
    expect(html).toContain('data-doc-opening=""');
    expect(html).toContain('data-doc-answer-facts=""');
    expect(html).toContain(`The process in ${PAGE.stepCount} steps`);
    expect(html).toContain('Not confirmed by the department yet');
    const at = ['>Word<', '>Confluence<', '>PDF<', '>Markdown<', '>Process picture only<'].map((t) => html.indexOf(t));
    expect(at.every((x) => x > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(html).toContain('data-export-process-docx=""');
  });

  test('the chapters in the order of the contents, the contents before chapter 1, the exports after the appendix', async () => {
    const html = await render();
    const order = [...html.matchAll(/data-doc-chapter="([a-z]+)"/g)].map((m) => m[1]);
    expect(order).toEqual(DOC_CHAPTERS.map((c) => c.key));
    for (const c of DOC_CHAPTERS) {
      expect(html, c.key).toContain(`href="#${c.id}"`);
      expect(html, c.key).toContain(`id="${c.id}"`);
    }
    expect(html.indexOf('href="#doc-process"')).toBeLessThan(html.indexOf('data-doc-chapter="short"'));
    expect(html.indexOf('data-doc-appendix=""')).toBeGreaterThan(html.indexOf('data-doc-chapter="questions"'));
    expect(html.indexOf('data-documentation-exports')).toBeGreaterThan(html.indexOf('data-doc-appendix=""'));
  });

  test('the questions are Design’s and lead there', async () => {
    const html = await render();
    expect([...html.matchAll(/data-doc-question="([^"]+)"/g)].map((m) => m[1])).toEqual(READING.questions.map((q) => q.key));
    expect(html).toMatch(/href="\/project\/p\/design\?view=business#design-questions"[^>]*data-doc-questions-link|data-doc-questions-link=""[^>]*href="\/project\/p\/design\?view=business#design-questions"/);
  });

  test('while the source is read, or when it cannot be read, the page stands and says so', async () => {
    expect(await render({ reading: null })).toContain('Looking for gaps');
    const failed = await render({ reading: 'failed' });
    expect(failed).toContain('Gaps could not be looked for');
    expect(failed).toContain('data-doc-chapter="rules"');
    // No export without a file to make: the reason, never an empty box.
    expect(await render({ exports: { kinds: [], onExport: () => undefined } })).toContain('No file yet');
  });

  test('Figure 1 is drawn with the steps of chapter 1, and a step opens its page in place', async () => {
    const html = await render();
    expect(html).toContain('data-doc-figure=""');
    const numbered = PAGE.figure!.shapes.filter((s) => s.step !== null).length;
    expect(html.match(/data-doc-figure-step="/g)?.length).toBe(numbered);
    expect(html.match(/data-doc-step="/g)?.length).toBe(PAGE.steps.length);
    // A phone reads the steps as the list; the figure steps back for one line.
    expect(html).toContain('data-doc-figure-phone=""');
    // Print / PDF (owner 26.11.2026): paper gets the parts the files carry, not the sideways-scrolling screen figure,
    // which would be cut at the sheet's edge.
    expect(html).toContain(`data-doc-figure-print="${figurePage(PAGE.figure!).orientation}"`);
    expect(html.match(/data-doc-figure-print-part="/g)?.length).toBe(figureParts(PAGE.figure!).length);
    expect(html).toMatch(/class="[^"]*overflow-x-auto[^"]*print:hidden/);
  });

  test('nothing to fill in or to sign: only the search and the SAP names switch; no editor, no view switch, no dead end', async () => {
    const html = await render();
    expect((html.match(/<input\b[^>]*>/g) ?? []).map((t) => /type="([^"]+)"/.exec(t)?.[1]).sort()).toEqual(['checkbox', 'search']);
    expect(html).not.toMatch(/<textarea\b|<select\b|contenteditable/);
    expect(html).not.toMatch(/data-raci-edit|data-process-map-canvas|data-handbook/);
    expect(html).not.toContain('Nothing more to write');
    expect(html).not.toContain('Not written yet');
    const page = read(path.join('app', '(app)', 'project', '[projectId]', 'documentation', 'page.tsx'));
    expect(page).toMatch(/<StageHeader\b[^>]*view="one-page"/);
    expect(page).not.toMatch(/searchParams\.get\('view'\)|view === 'it'|view === 'management'/);
  });

  test('the demo draws the same page: the formats need an account, and it says so', () => {
    const demo = read(path.join('components', 'demo', 'DemoDocumentation.tsx'));
    expect(demo).toMatch(/<DocumentationView\b/);
    expect(demo).toMatch(/account: true/);
  });

  test('no old provenance chip', async () => {
    expect(await render()).not.toContain('data-provenance=');
    expect(read(path.join('components', 'documentation', 'DocumentationView.tsx'))).not.toContain('CcProvenanceChip');
  });
});
