import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { DesignScreen } from '../components/design/design-screen';
import { contractOfProject } from '../lib/contract-build';
import { ON_STACK_CONSTRUCTS_FROM } from '../lib/abap/extensibility-router';
import { explainBusinessRules } from '../lib/abap/business-rule-set-explain';
import { buildProcessFactsFor } from '../lib/abap/process-facts';
import { wordingEngine } from '../lib/abap/plain-language';
import { plainWordingFor } from '../lib/business-card';
import { readBusinessView } from '../lib/analyze-business-view';
import { proposeEffort, proposeMaintenanceBaseline } from '../lib/cost-assumptions';
import { initialCostAssumptions } from '../lib/cost-options';
import { decideCostLine } from '../lib/decide';
import { demoSource } from '../lib/demo-project';
import { effectiveAssumptions } from '../lib/economics-view';
import { managementMoney } from '../lib/design-money';
import { readDesign, unreadOf, type DesignReading } from '../lib/design-reading';
import { architectDecisions, ruleBoard, unreadWords } from '../lib/design-view';
import { NO_DESIGN_DECISION } from '../lib/design-views';
import { readSource } from '../lib/first-look';
import { findingsOf } from '../lib/it-findings-build';
import { editorRules } from '../lib/rules-editor';
import { CURATED_SUCCESSOR_STAMP } from '../lib/successor-source';
import { APP_VERSION } from '../lib/version';

/**
 * The Design screens of 3.9.3: three views drawn from one reading of the source, the same component in a project and in
 * the demo. Server-free: the reading over shipped code, then the views as static markup. It takes over what
 * `architecture-canvas`, `architecture-canvas-curated-stamp` and `requirements-entry-wait` held for the canvas.
 */
const ROOT = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const EXAMPLE = read('public/starter-examples/Z_MM_PO_APPROVAL.abap');
const SMALL = 'REPORT z_mm_report.\nDATA: lv_c TYPE i.\nSELECT COUNT(*) FROM ekpo INTO lv_c.\nWRITE lv_c.\n';

function designOf(source: string, deployment: 'public' | 'private' = 'private', engine: string = APP_VERSION) {
  const built = contractOfProject({ legacyCode: source, s4Deployment: deployment, analyzerVersion: engine }, null);
  if (!built.ok) throw new Error('no contract');
  const { rows } = findingsOf(source, 'main.abap', deployment, undefined, engine);
  return { contract: built.contract, rows, reading: readDesign({ source, engineVersion: engine, findings: rows, contract: built.contract }) };
}

function screenOf(source: string, extra: Partial<DesignScreen> = {}): DesignScreen {
  const { contract, reading } = designOf(source);
  const s = readSource(source, APP_VERSION);
  const explanation = explainBusinessRules(source, s.ruleSet, buildProcessFactsFor(source, APP_VERSION), APP_VERSION);
  return {
    name: 'Emergency purchase approval',
    reading,
    readingState: 'ready',
    contract,
    target: 'SAP Cloud ERP Private, assumed',
    decision: NO_DESIGN_DECISION,
    outside: false,
    money: managementMoney(null),
    rules: {
      state: explanation.rules.length > 0 ? 'ready' : 'none',
      explanation,
      entries: {},
      rules: editorRules(s.ruleSet, plainWordingFor(source, s.skeleton, wordingEngine(APP_VERSION))),
      owner: true,
      busy: false,
      error: null,
      onRecord: () => {},
      say: (text) => ({ text, engine: text, worded: false }),
      registerHref: '/project/p1/analyze?view=it',
    },
    hrefs: {
      decide: '/project/p1/redesign',
      economics: '/project/p1/tco',
      build: '/project/p1/transformation',
      requirements: '/project/p1/design/requirements',
      view: (v, hash = '') => `/project/p1/design?view=${v}${hash}`,
    },
    requirements: { kind: 'not-started', state: 'not started', wait: null },
    document: { note: 'not written yet', open: false, content: React.createElement('p', null, 'Write the design') },
    folds: [],
    ...extra,
  };
}

let View: React.FC<{ view: 'business' | 'it' | 'management'; screen: DesignScreen }>;
test.beforeAll(async () => {
  const out = path.join(ROOT, 'tmp', 'design-screens-393', String(process.pid), 'DesignView.cjs');
  await build({
    entryPoints: [path.join(ROOT, 'components/design/DesignView.tsx')],
    outfile: out,
    bundle: true,
    format: 'cjs',
    platform: 'node',
    jsx: 'automatic',
    external: ['react', 'react-dom', 'react/jsx-runtime', 'lucide-react', 'next/*'],
    alias: { '@': ROOT },
    loader: { '.css': 'empty' },
    logLevel: 'silent',
  });
  View = require(out).default;
});
const draw = (view: 'business' | 'it' | 'management', screen: DesignScreen) => renderToStaticMarkup(React.createElement(View, { view, screen }));

test.describe('the reading: nothing on the page is made up', () => {
  test('route, objects, successors and lines come from the contract and the findings', () => {
    const { contract, rows, reading } = designOf(EXAMPLE);
    expect(reading.route).toBe(contract.route.chosen === 'side-by-side-cap' ? 'cap' : 'rap');
    expect(reading.objects.map((o) => o.name).sort()).toEqual([...new Set(rows.flatMap((r) => (r.objectName ? [r.objectName.toUpperCase()] : [])))].sort());
    for (const o of reading.objects) {
      const own = rows.filter((r) => r.objectName?.toUpperCase() === o.name);
      expect(o.lines, o.name).toEqual([...new Set(own.map((r) => r.lineStart))].sort((a, b) => a - b));
      expect(o.successor === null || own.some((r) => r.successor === o.successor), o.name).toBe(true);
      // A successor the catalog named on a finding is never dropped.
      expect(o.successor !== null, `${o.name}: its successor`).toBe(own.some((r) => r.successor));
    }
    expect(reading.objects.filter((o) => o.successor).length).toBeGreaterThan(0);
    // Without a contract there is no route to draw.
    expect(readDesign({ source: EXAMPLE, engineVersion: APP_VERSION, findings: rows, contract: null }).route).toBeNull();
  });

  test('an earlier engine keeps its route: the batch input chose side by side before 3.0.12 and stays on the stack after', () => {
    expect(designOf(EXAMPLE, 'private', 'v3.0.11').reading.route).toBe('cap');
    expect(designOf(EXAMPLE, 'private', ON_STACK_CONSTRUCTS_FROM).reading.route).toBe('rap');
  });

  test('one decision for an architect per object without a successor, and per direct write; none for what is yours', () => {
    const { reading } = designOf(EXAMPLE);
    const decisions = architectDecisions(reading);
    expect(decisions.length).toBeGreaterThan(0);
    expect(new Set(decisions.map((d) => d.object)).size).toBe(decisions.length);
    for (const d of decisions) {
      const o = reading.objects.find((x) => x.name === d.object)!;
      expect(o.own, d.object).toBe(false);
      expect(d.options.length, d.object).toBeGreaterThanOrEqual(2);
    }
    expect(decisions.map((d) => d.object)).toContain('ME21N');
  });

  test('the view and its hook stay out of the catalog; the engine is loaded only when a page asks', () => {
    for (const rel of ['components/design/DesignView.tsx', 'components/design/DesignBusiness.tsx', 'components/design/DesignIt.tsx', 'components/design/DesignManagement.tsx', 'lib/design-view.ts', 'hooks/useDesignReading.ts']) {
      const src = read(rel);
      expect(src, rel).not.toMatch(/from ['"][^'"]*(catalog-service|it-findings-build|contract-build)['"]/);
      expect(src, rel).not.toMatch(/^import (?!type)[^;]*from ['"][^'"]*(evidence-model|design-reading)['"]/m);
      // Pure: no store, no account, no request in a view.
      expect(src, rel).not.toMatch(/firebase|fetch\(|useUserProfile/);
    }
    expect(read('hooks/useDesignReading.ts')).toContain("import('@/lib/design-reading')");
  });
});

test.describe('Business: what changes?', () => {
  test('at most five numbered questions with their lines, three answers each, nothing picked for the reader', () => {
    const screen = screenOf(EXAMPLE);
    const board = ruleBoard(screen.rules.explanation, {});
    const html = draw('business', screen);
    expect(board.numbered.length).toBeLessThanOrEqual(5);
    for (const q of board.numbered) expect(html, q.key).toContain(`id="question-${q.key}"`);
    expect(html).toContain(`data-answered="0" data-total="${board.total}"`);
    expect(html).not.toMatch(/data-question-pick="[^"]+"[^>]*aria-pressed="true"/);
    expect(html).toContain('data-design-compare="rebuild"');
  });

  test('an invited reader sees the questions and can answer none', () => {
    const own = screenOf(EXAMPLE);
    const html = draw('business', { ...own, rules: { ...own.rules, owner: false }, readerNote: 'Only the owner can change this.' });
    expect(html).toContain('data-rule-questions=""');
    expect(html).not.toContain('data-question-pick=');
    expect(html).not.toContain('data-questions-accept');
  });

  test('a program without rules and without writes says so and keeps the page', () => {
    const html = draw('business', screenOf(SMALL));
    expect(html).toContain('id="design-board"');
    expect(html).not.toContain('NaN');
    expect(html).not.toContain('undefined');
  });
});

test.describe('IT: what is it built from?', () => {
  test('the decisions show their options and consequences and are no inputs: nothing looks as if it were stored', () => {
    const html = draw('it', screenOf(EXAMPLE));
    const block = html.slice(html.indexOf('id="design-decisions"'), html.indexOf('id="design-nfr"'));
    expect(block.match(/data-design-decision=/g)?.length).toBe(architectDecisions(screenOf(EXAMPLE).reading as DesignReading).length);
    expect(block).not.toMatch(/<input|<select|<textarea|aria-pressed|type="radio"/);
    expect(block).toContain('This page does not record a choice');
  });

  test('a curated successor says so in its row, and the table carries the review stamp; SAP’s own carries none', () => {
    const screen = screenOf(EXAMPLE);
    const with_ = (confidence: string) => {
      const objects = screen.reading!.objects.map((o, i) => (i === 0 ? { ...o, own: false, level: 'C' as const, successor: 'I_ManufacturingOrder', confidence } : { ...o, successor: null }));
      return draw('it', { ...screen, reading: { ...screen.reading!, objects } });
    };
    const curated = with_('Verified');
    expect(curated).toContain('data-curated-stamp=""');
    expect(curated).toContain(CURATED_SUCCESSOR_STAMP);
    expect(curated).toMatch(/I_ManufacturingOrder[\s\S]{0,60} curated/);
    expect(curated).not.toContain('named by the SAP catalog');
    const sap = with_('Catalog Match');
    expect(sap).not.toContain('data-curated-stamp');
    expect(sap).toContain('named by the SAP catalog');
  });

  test('while the design is written, the requirements cannot be opened and the page says why; otherwise it is the link', () => {
    const wait = draw('it', screenOf(EXAMPLE, { requirements: { kind: 'not-started', state: 'not started', wait: 'The solution design is being written.' } }));
    expect(wait).toContain('data-spec-open-wait=""');
    expect(wait).toContain('The solution design is being written.');
    expect(wait).toMatch(/<button[^>]*disabled[^>]*data-spec-open|<button[^>]*data-spec-open[^>]*disabled/);
    expect(wait).not.toContain('href="/project/p1/design/requirements"');
    const open = draw('it', screenOf(EXAMPLE));
    expect(open).toContain('href="/project/p1/design/requirements"');
    expect(open).not.toContain('data-spec-open-wait');
  });

  test('without a contract or a reading the page says what is missing, never an empty box', () => {
    const own = screenOf(EXAMPLE);
    expect(draw('it', { ...own, contract: null })).toContain('The contract could not be derived');
    for (const view of ['business', 'it', 'management'] as const) {
      expect(draw(view, { ...own, reading: null, readingState: { reason: 'The program code could not be read here.' } }), view).toContain('The program code could not be read here.');
    }
  });
});

test.describe('Management: can we go ahead?', () => {
  test('nothing decided: what is open with who can settle it, one way to the decision, no approval form', () => {
    const html = draw('management', screenOf(EXAMPLE));
    expect(html).toContain('data-design-decide=""');
    expect(html).toContain('href="/project/p1/redesign"');
    expect(html).toContain('Who can settle it');
    expect(html).not.toMatch(/<input|<select|<textarea/);
    expect(html).toContain('No cost figures yet');
  });

  test('an invited reader gets the reason in place of the button', () => {
    const html = draw('management', screenOf(EXAMPLE, { readerNote: 'Only the owner can change this.' }));
    expect(html).not.toContain('data-design-decide');
    expect(html).toContain('Only the owner can change this.');
  });
});

test.describe('one figure and one reading for every page', () => {
  test('Design, Decide and Economics name the same days for the same program', () => {
    for (const { loc, score } of [{ loc: 57, score: 40 }, { loc: 260, score: 55 }, { loc: 1200, score: 30 }]) {
      const proposals = { effort: proposeEffort(loc), baseline: proposeMaintenanceBaseline(loc, score) };
      const assumptions = effectiveAssumptions(initialCostAssumptions(), proposals);
      const design = managementMoney(assumptions).rebuildDays;
      expect(design).toMatch(/^\d+(\.5)?( to \d+(\.5)?)? days$/);
      expect(design).toBe(decideCostLine({ stored: null, seed: initialCostAssumptions(), proposals }).rebuildDays);
    }
    // The words are built in one place.
    for (const file of ['lib/decide.ts', 'lib/economics-view.ts', 'lib/design-money.ts']) expect(read(file), file).toContain('formatDayRange(');
  });

  test("the demo's Documentation is served with who takes part, not with a waiting line", () => {
    const text = readBusinessView({ source: demoSource(), engineVersion: APP_VERSION }).text;
    expect(text.who.length).toBeGreaterThan(0);
    const page = read('components/demo/DemoDocumentation.tsx');
    expect(page).not.toContain('useAroundTheMap');
  });
});

test('a macro the engine reads is no unread place, and a view that only reads replaces no change', () => {
  const source = "REPORT zx.\nDATA gt TYPE TABLE OF string.\nDEFINE add_log.\n  APPEND &1 TO gt.\nEND-OF-DEFINITION.\nadd_log 'A'.\nDELETE FROM bseg WHERE belnr = '1'.\n";
  expect(unreadOf(source, APP_VERSION)).toEqual([]);
  // Every step says something about today, also one that only makes a dynamic call.
  const dynamic = "REPORT zy.\nPARAMETERS p_m TYPE string.\nPERFORM read_items.\nPERFORM dispatch.\nFORM read_items.\n  SELECT COUNT(*) FROM ekpo.\nENDFORM.\nFORM dispatch.\n  DATA lo TYPE REF TO object.\n  CALL METHOD lo->(p_m).\nENDFORM.\n";
  for (const s of designOf(dynamic).reading.steps) expect(s.today, s.name).not.toBe('');
  // An older run keeps the reading it was made with, and the page says what the place is.
  const older = unreadOf(source, '3.8.0').filter((u) => /^DEFINE\b/i.test(u.what));
  for (const u of older) expect(unreadWords(u).text).toContain('macro');
  const released = architectDecisions(designOf(source).reading).flatMap((d) => d.options).filter((o) => o.key === 'released');
  expect(released.length).toBeGreaterThan(0);
  for (const o of released) if (/^I_/.test(o.text)) expect(o.text).toMatch(/only reads/);
});
