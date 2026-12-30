import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { extractCodeInventory, extractDataCoupling } from '../lib/abap/code-assessment';
import { buildItView, itGlance } from '../lib/analyze-it-view';
import { readBusinessView } from '../lib/analyze-business-view';
import { consequencesOf, distanceOf, neededAnswers, purposeOf, stakesOf, standardRowsOf } from '../lib/analyze-management-view';
import { managementLevelMix, managementRisks } from '../lib/analyze-management';
import { scoreBreakdown } from '../lib/clean-core-score';
import { DECISION_OPTION_LABELS, DECISION_OPTION_MEANINGS } from '../lib/decision-options';
import { demoProcessMap } from '../lib/demo-workspace';
import { findingsOf } from '../lib/it-findings-build';
import { itObjects } from '../lib/it-objects';
import { missingParts } from '../lib/run-readings';
import { scoreRuleFor } from '../lib/score-rule';
import { APP_VERSION } from '../lib/version';

/**
 * Analyze's three views (release 3.9.3, DESIGN.md §2.13, ADR-153): pure builders and pure views, the same for the
 * product and the demo. Server-free. Every view is drawn for a real program, for a few lines with no rule and no
 * write, for a run of an older engine and for a source that says nothing — with real readings, and nothing made up
 * where a reading is empty.
 */
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'tmp', 'analyze-views', String(process.pid));
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n?/g, '\n');
const code = (rel: string) => read(rel).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

type View = (p: Record<string, unknown>) => React.ReactElement;
async function load(name: string): Promise<View> {
  const out = path.join(OUT, `${name}.cjs`);
  await build({
    entryPoints: [path.join(ROOT, 'components', 'analyze', 'view', `${name}.tsx`)],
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
  return (require(out) as { default: View }).default;
}

const PO = read('public/starter-examples/Z_MM_PO_APPROVAL.abap');
const SMALL = ['REPORT z_small.', '', "WRITE / 'Hello'.", ''].join('\n');
const PROGRAMS: ReadonlyArray<{ name: string; source: string; engine: string }> = [
  { name: 'PO approval', source: PO, engine: APP_VERSION },
  { name: 'PO approval, older engine', source: PO, engine: '3.8.0' },
  { name: 'three lines', source: SMALL, engine: APP_VERSION },
  { name: 'a comment only', source: '* nothing here\n', engine: APP_VERSION },
];

const textOf = (html: string) =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');

function business(source: string, engine: string) {
  const reading = readBusinessView({ source, engineVersion: engine });
  let model = null;
  try {
    model = demoProcessMap(source);
  } catch {
    model = null;
  }
  return { reading, props: { title: 'The program', state: 'ready', reading, source, engineVersion: engine, model, map: React.createElement('div', { 'data-map': '' }), redesign: { href: '/r' }, shareHref: '/s', walk: { label: 'Walk me through it', onWalk: () => undefined } } };
}

function it(source: string, engine: string) {
  const ev = buildAbapEvidence(source, 'x.abap', 'private', undefined, engine);
  const f = findingsOf(source, 'x.abap', 'private', undefined, engine);
  const breakdown = scoreBreakdown(ev.findings, 0, scoreRuleFor('private', engine));
  const objects = itObjects({ inventory: extractCodeInventory(source), coupling: extractDataCoupling(source, engine), uses: f.uses, findings: f.rows, code: source } as unknown as Parameters<typeof itObjects>[0]);
  const data = buildItView({ source, engineVersion: engine, score: breakdown.score, breakdown, findings: ev.findings, gaps: [], missingParts: missingParts([], ev.coverage), edition: 'private', objects });
  return {
    rows: f.rows,
    score: breakdown.score,
    standard: (f as { standard?: Parameters<typeof standardRowsOf>[0] }).standard ?? null,
    props: { data, glance: itGlance({ score: breakdown.score, risk: null, coverage: null, route: null, chosen: false }), source, objectsState: 'ready', sequence: { rows: [], more: 0 }, risks: [], findingsCount: ev.findings.length, redesignHref: '/r', openCount: 0 },
  };
}

function management(source: string, engine: string) {
  const { reading } = business(source, engine);
  const { rows, score, standard } = it(source, engine);
  const risks = managementRisks(rows);
  const standardRows = standardRowsOf(standard, reading);
  return {
    state: 'ready',
    ...purposeOf(reading),
    stakes: stakesOf({ reading, risks, usageKnown: false }),
    standard: { rows: standardRows, sentence: standard?.sentence ?? null, limit: null },
    cost: { basis: 'none', assumptions: null },
    options: (['keep', 'rebuild', 'standard', 'retire'] as const).map((o) => ({ option: o, label: DECISION_OPTION_LABELS[o], meaning: DECISION_OPTION_MEANINGS[o], signal: 'Not determined', reason: 'Nothing on record.', indicated: false, chosen: false })),
    decision: { decided: false },
    consequences: consequencesOf({ findings: rows, reading }),
    risks,
    distance: distanceOf(score, managementLevelMix(rows)),
    needs: neededAnswers({ standard: standardRows.length, usageKnown: false, groups: [], reading, decided: false }),
    stillOpen: [],
    next: { href: '/r', label: 'Decide what happens to it' },
  };
}

test.describe('the three views draw any program from its own readings', () => {
  for (const { name, source, engine } of PROGRAMS) {
    test(name, async () => {
      test.setTimeout(180_000);
      const [Business, It, Management] = await Promise.all(['BusinessView', 'ItView', 'ManagementView'].map(load));
      const b = business(source, engine);
      const i = it(source, engine);
      const pages: Record<string, string> = {
        business: renderToStaticMarkup(React.createElement(Business, b.props as Record<string, unknown>)),
        it: renderToStaticMarkup(React.createElement(It, i.props as Record<string, unknown>)),
        management: renderToStaticMarkup(React.createElement(Management, management(source, engine) as Record<string, unknown>)),
      };
      const last = source.split('\n').length;
      for (const [view, html] of Object.entries(pages)) {
        const text = textOf(html);
        // One title, drawn by the opening card; one filled button in it at most.
        expect(html.match(/data-stage-title/g) ?? [], view).toHaveLength(1);
        // Nothing that only a program error writes.
        expect(text, view).not.toMatch(/\bundefined\b|\bNaN\b|\[object |\bnull\b/);
        // Every line a statement names is a line of this source.
        for (const m of html.matchAll(/data-u3-line="(\d+)(?:-(\d+))?"/g)) {
          expect(Number(m[1]), `${view}: ${m[0]}`).toBeGreaterThan(0);
          expect(Number(m[2] ?? m[1]), `${view}: ${m[0]}`).toBeLessThanOrEqual(last);
        }
        // An empty reading is said, never left as an empty box.
        expect(html, view).not.toMatch(/<ul[^>]*><\/ul>|<ol[^>]*><\/ol>/);
      }
      // The lines were there to check, wherever the program has statements worth one.
      if (source === PO) for (const [view, html] of Object.entries(pages)) expect((html.match(/data-u3-line="/g) ?? []).length, view).toBeGreaterThan(3);
      // No score in Business, no code in Management (ADR-153).
      expect(textOf(pages.business)).not.toMatch(/Clean Core Score|\d+ of 100/);
      expect(pages.management).not.toMatch(/<pre|class="u3-code|class="u3-src/);
    });
  }

  test('a view that only reads is never named as what takes over a change of the table', () => {
    const source = 'REPORT zx.\nDATA gv TYPE bukrs.\nSELECT SINGLE bukrs FROM bseg INTO gv WHERE belnr = \'1\'.\nDELETE FROM bseg WHERE belnr = \'1\'.\n';
    const { data } = it(source, APP_VERSION).props;
    const write = data.solve.find((s) => s.kind === 'standard-table-write');
    expect(write, 'the direct write is one of the things to solve first').toBeTruthy();
    expect(write!.after).toMatch(/^A released interface that makes this change\./);
    const rows = (data.objects ?? []).flatMap((g) => g.rows).filter((r) => r.name.toUpperCase() === 'BSEG');
    for (const row of rows.filter((r) => r.how === 'changed')) expect(row.successor).toBeNull();
    expect(rows.some((r) => r.how === 'changed')).toBe(true);
    // One table read and changed is one object in the opening sentence.
    expect(data.lead).toContain('It uses 1 SAP object;');
  });

  test('an older run says that a reading is missing, it does not say that nothing was found', () => {
    expect(readBusinessView({ source: PO, engineVersion: '3.8.0' }).talkRead).toBe(false);
    expect(readBusinessView({ source: PO, engineVersion: APP_VERSION }).talkRead).toBe(true);
    const view = code('components/analyze/view/BusinessView.tsx');
    expect(view).toMatch(/reading\.talkRead \? 'Nothing stands out' : 'This analysis was made before we looked for this'/);
  });
});

test.describe('one view for product and demo (ADR-153)', () => {
  test('a view loads nothing and decides nothing: no store, no request, no route parameter', () => {
    for (const rel of ['BusinessView', 'ItView', 'ManagementView', 'FollowRules', 'talk-pictures'].map((n) => `components/analyze/view/${n}.tsx`))
      expect(code(rel), rel).not.toMatch(/getDb\(|from 'firebase|fetch\(|useParams\(|localStorage|useUserProfile/);
    for (const rel of ['lib/analyze-business-view.ts', 'lib/analyze-it-view.ts', 'lib/analyze-management-view.ts']) expect(code(rel), rel).not.toMatch(/firebase|fetch\(|window\.|from 'react'/);
  });

  test('an action that needs an account opens "Sign in to do this" in the demo, and does nothing else', () => {
    const button = code('components/ui393/Button.tsx');
    expect(button).toMatch(/const held = useIsDemo\(\) && account;/);
    expect(button).toMatch(/if \(held\) \{\s*event\.preventDefault\(\);\s*window\.dispatchEvent\(new Event\(SIGN_IN_EVENT\)\);\s*return;/);
    // Held, it is a button, not a link: a middle click opens nothing either.
    expect(button).toMatch(/if \(href && !held && !disabled\)/);
  });
});
