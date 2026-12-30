import { test, expect } from './helpers/test';
import fs from 'fs';
import path from 'path';
import { build } from 'esbuild';
import React from 'react';
import { buildDemoAnalyze } from '../lib/demo-analyze';
import { stageViewOf } from '../lib/location-search';

/**
 * Journey review, owner go 26.11.2026 — Q6 (stale and role copy) and Q8 (demo repairs). Server-free.
 *
 *   Q6  The first-run guide describes the Business view as it is today (the map, not "Decide on n rules" — the rules
 *       are answered in Design since 21.10.2026); the sign-up's last dialog names My workspace and no IT department;
 *       the landing page and the demo showcase share the demo as a link, never "send to your IT colleague / manager".
 *   Q8  The demo's Analyze in the Management view is the management answer, not a copy of the IT view; no page of the
 *       demo sends a visitor to sign in; the demo's tool pages do not depend on the view in the address, so an unknown or Business view cannot
 *       leave one empty.
 */

const ROOT = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const code = (rel: string) => read(rel).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const OUT = path.join(ROOT, 'tmp', 'journey-q6-q8', String(process.pid));

async function load(rel: string, name = 'default'): Promise<(props: Record<string, unknown>) => React.ReactElement | null> {
  const out = path.join(OUT, `${path.basename(rel, '.tsx')}.cjs`);
  await build({
    entryPoints: [path.join(ROOT, rel)],
    outfile: out,
    bundle: true,
    format: 'cjs',
    platform: 'node',
    jsx: 'automatic',
    external: ['react', 'react-dom', 'react/jsx-runtime', 'firebase/*', 'lucide-react', 'next/*'],
    loader: { '.css': 'empty' },
    alias: { '@': ROOT },
    logLevel: 'silent',
  });
  return require(out)[name];
}

/** A line that hands the work to another person: "send … to your IT colleague", "your IT department will …". */
const HANDOFF = /send (this |the demo )?to (your )?(it|manager)|send the demo to it|it colleague|your manager\b|it department|not your decision alone/i;

test.describe('Q6 · copy for one user at the screen', () => {
  test('the first-run guide describes the Business view of today, and the rules in Design', () => {
    const s = code('app/(app)/first-run/page.tsx');
    expect(s).not.toMatch(/Decide on (n|the) rules/);
    expect(s).toContain("where: 'Analyze — Business view'");
    expect(s).toContain('Walk me through it');
    expect(s).toContain('BPMN map');
    // The rules are answered in Design.
    expect(s).toMatch(/Design drafts the target architecture[^']*answer the business rules/);
    // Still pinned elsewhere: the first insights and the header's quota.
    expect(s).toContain('the first insights at once');
    expect(s).toContain('"5 of 5 runs left"');
    // The workspace page is gone since 3.5.0; the start is My workspace.
    expect(s).not.toMatch(/the dashboard|on the dashboard|tools bar of the workspace/i);
    expect(s).not.toMatch(HANDOFF);
  });

  test('the sign-up\'s last dialog names My workspace and no IT department', () => {
    const s = read('components/UserOnboarding.tsx');
    const line = s.slice(s.indexOf('A welcome email is on its way'), s.indexOf('</p>', s.indexOf('A welcome email is on its way')));
    expect(line).toContain('My workspace has ready-made ABAP examples');
    expect(line).not.toMatch(/dashboard|IT department/);
  });

  test('the landing page shares the demo as a link, never as a handoff', () => {
    const s = code('app/page.tsx');
    expect(s).not.toMatch(HANDOFF);
    expect(s).not.toContain('shareBody');
    expect(s).toMatch(/data-landing-share=""[\s\S]{0,200}Share the demo link\.[\s\S]{0,300}<CopyLinkButton url=\{`https:\/\/clean-core\.io\$\{SHOWCASE\}`\}>Copy the demo link<\/CopyLinkButton>/);
  });

  test('the guide of the demo copies a link to its step, never a handoff', () => {
    expect(code('components/ui393/TourBar.tsx')).toContain('Copy link');
    for (const rel of ['components/ui393/TourBar.tsx', 'components/demo/DemoEnd.tsx', 'lib/demo-guide.ts']) expect(code(rel), rel).not.toMatch(HANDOFF);
  });
});

test.describe('Q8 · the demo', () => {
  test.beforeAll(() => fs.mkdirSync(OUT, { recursive: true }));

  test('the Management view of the demo is the product\'s own, with the four options and no invented decision', async () => {
    const DemoAnalyze = await load('components/demo/DemoAnalyze.tsx');
    const s = code('components/demo/DemoAnalyze.tsx');
    expect(s).toMatch(/view === 'management' \? <Management data=\{data\} \/>/);
    expect(s).toContain('<ManagementView');
    expect(s).toContain('decision={{ decided: false, answer: null, who: null }}');
    expect(s).toContain("next={{ href: demoRedesignHref('decide')");
    expect(DemoAnalyze).toBeTruthy();
    expect(buildDemoAnalyze().management.options.length).toBe(4);
  });

  test('no page of the demo sends a visitor to sign in', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
        const rel = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(rel);
        else if (/\.tsx?$/.test(e.name)) files.push(rel);
      }
    };
    walk('app/(app)/demo');
    walk('components/demo');
    expect(files.length).toBeGreaterThan(8);
    for (const rel of files) expect(code(rel), `${rel} sends a visitor to sign in`).not.toMatch(/router\.(replace|push)\(signInLinkFor|redirect\([^)]*auth=signin/);
  });

  test('the demo\'s tool pages do not depend on the view in the address, so no view leaves one empty', () => {
    // `/demo/[stage]` is built on the server without the query: it takes `params` only, never `searchParams`, and
    // hands DemoWorkspace no view. The walkthrough's empty /demo/transformation?view=business was a 500 of the dev
    // server ("Unexpected end of JSON input" while it recompiled, then a restart for memory), not this page.
    const page = code('app/(app)/demo/[stage]/page.tsx');
    expect(page).not.toContain('searchParams');
    // The Documentation stage's reading and the text around the map came with 3.9.3, built on the server like the rest.
    expect(page).toMatch(/<DemoWorkspace demo=\{demo\} stage=\{phase\.key as PhaseKey\} design=\{design\} source=\{source\} documentation=\{documentation\} around=\{around\} \/>/);
    const w = code('components/demo/DemoWorkspace.tsx');
    expect(w).not.toMatch(/useLocationSearch|useSearchParams|stageViewOf/);
    // An unknown view reads as the default, never as nothing.
    expect(stageViewOf('?view=bogus')).toBe(stageViewOf(''));
    expect(stageViewOf('?view=business')).toBe('business');
  });
});
