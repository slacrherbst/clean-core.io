import { test, expect } from './helpers/test';
import { fillEconomics } from './helpers/economics';
import fs from 'fs';
import path from 'path';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth';
import { adminSetDoc } from './helpers/admin-seed';
import firebaseConfig from '../firebase-config.json';
import { buildDemoProject, assertNoTrustChain } from '../lib/demo-project';
import { findTrustChainField, DEMO_SOURCE_FILE } from '../lib/demo-marks';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { routeExtensibility } from '../lib/abap/extensibility-router';
import { PHASES } from '../lib/workflow-steps';
import { TERMS_VERSION } from '../lib/constants';
import { scoreBand, scoreBreakdown } from '../lib/clean-core-score';
import { findingRows } from '../lib/findings-view';
import { APP_VERSION } from '../lib/version';
import { buildDemoAnalyze } from '../lib/demo-analyze';
import { DECISION_OPTION_LABELS } from '../lib/decision-options';
import { scoreRuleFor } from '../lib/score-rule';
import { openFold } from './helpers/folds';
import { readScoreHero } from './helpers/score-hero-dom';

/**
 * The demo project — roadmap step 0.10, `DESIGN.md` §6.1.2.
 *
 * A demo is the one artefact in this product that a reader could mistake for
 * evidence about their own system: same screens, same engine, same line numbers,
 * and none of it a measurement of anything they own. So the checks here are not
 * about the feature working. They are about the four things that make it safe:
 *
 *   1. every figure in it is the engine's, computed now, not a number typed in;
 *   2. it carries no field of the trust chain and no account, ever;
 *   3. there is no code path from it to a run, a pack, an export or a write —
 *      not a disabled button, no path at all;
 *   4. every screen says it is a demo and that it is unsigned, and what needs an account says so in one way.
 */
const ROOT = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.resolve(ROOT, rel), 'utf8');

const STAGES = PHASES.map((p) => p.key);

/**
 * Opens a demo stage and waits for the browser to take it over.
 *
 * The demo is server-rendered, so every control on it is inert until hydration
 * finishes — which on a cold dev server is well past the default expect timeout.
 * Clicking before that tests nothing and fails intermittently, so the page says
 * when it is ready instead of the test guessing.
 */
/** The address of a demo stage. Analyze opens in its Business view; the score these tests read is in its IT view. */
const stageAddress = (stage: string) => (stage === 'analyze' ? '/demo/analyze?view=it' : `/demo/${stage}`);

async function openStage(page: import('@playwright/test').Page, stage: string) {
  await page.goto(stageAddress(stage), { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-demo-ready="true"]')).toBeAttached({ timeout: 60000 });
}

test.describe('the demo is a real run, not a story about one', () => {
  test('its figures are the engine’s, recomputed here independently', () => {
    const demo = buildDemoProject();

    const source = read(path.posix.join('public', 'starter-examples', DEMO_SOURCE_FILE));
    const evidence = buildAbapEvidence(source, DEMO_SOURCE_FILE, 'private');
    const route = routeExtensibility(evidence, 'private', APP_VERSION);

    // Not a vacuous comparison: this example is the eighth starter example and a
    // 668-line program. An engine that suddenly finds nothing would satisfy an
    // equality check on two empty arrays, so the floor is asserted first.
    expect(
      evidence.findings.length,
      'the engine found almost nothing in Z_MM_PO_APPROVAL — the equality below would prove nothing',
    ).toBeGreaterThan(10);

    expect(demo.analyze.findings.map((f) => `${f.id}@${f.lineStart}`)).toEqual(
      evidence.findings.map((f) => `${f.id}@${f.lineStart}`),
    );
    expect(demo.analyze.summary).toEqual(evidence.summary);
    expect(demo.analyze.cleanCoreScore).toBe(route.cleanCoreScore);
    // The score is computed, by the table the real run uses, and the breakdown
    // the page shows arrives at it — recomputed here the way the Analyze page
    // recomputes it, not read back from the demo.
    const gaps = evidence.coverage && !evidence.coverage.complete ? evidence.coverage.gaps.length : 0;
    const rule = scoreRuleFor('private', APP_VERSION);
    expect(scoreBreakdown(evidence.findings, gaps, rule).score).toBe(route.cleanCoreScore);
    expect(demo.analyze.scoreBreakdown).toEqual(scoreBreakdown(evidence.findings, gaps, rule));
    // Two counts, two units: occurrences (one per line) and findings as the
    // Analyze stage lists them (one per pattern and object). This example has
    // patterns that repeat on one object, so the two differ — a demo that
    // printed the first under the second's name said 31 where a run says 25.
    expect(demo.analyze.distinctFindings).toBe(findingRows(evidence.findings).length);
    expect(demo.analyze.distinctFindings, 'no repeated pattern left — the unit check below proves nothing').toBeLessThan(
      evidence.findings.length,
    );
    expect(demo.rail.find((r) => r.key === 'analyze')?.detail).toContain(
      `${demo.analyze.distinctFindings} findings at ${evidence.findings.length} places`,
    );
    expect(demo.design.recommendedRoute).toBe(route.recommendedRoute);
    expect(demo.design.confidenceScore).toBe(route.confidenceScore);
    expect(demo.analyze.coverage.gaps).toEqual(evidence.coverage.gaps);
    expect(demo.economics.scoreBefore).toBe(route.cleanCoreScore);
    expect(demo.linesOfCode).toBe(source.split(/\r?\n/).filter((l) => l.trim() && !/^\s*\*/.test(l)).length);
    // Economics models on the source's line count, the one every other screen
    // states - not the code-only count (it said 550 against 669 until 01.10.2026).
    // Since 03.10.2026 (UX-182) the final newline ends the last line instead of
    // starting an empty one, so the 668-line program counts 668, not 669.
    expect(demo.economics.loc, 'the demo economics models on the whole source').toBe(
      source.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').length,
    );
    // 552 since 3.0.18, when the PO demo lost the ten routines nothing called (668 until then).
    expect(demo.economics.loc).toBe(552);
    expect(demo.economics.loc).toBe(demo.totalLines);
  });

  test('the stages the model would write carry no invented model output', () => {
    const demo = buildDemoProject();
    // Transformation, documentation and testing are a model's work in a real
    // run. The demo may show what the deterministic half produced and must not
    // manufacture the rest: no generated code, no written blueprint, no verdicts.
    expect(demo.testing.verdicts).toEqual({ total: 0, passed: 0, failed: 0, withoutVerdict: 0 });
    expect(demo.transformation.plan.length).toBeGreaterThan(0);
    for (const item of demo.transformation.plan) {
      // Every line of the plan points at a line of the source — it is derived,
      // not composed.
      expect(item.lineStart).toBeGreaterThan(0);
      expect(item.lineStart).toBeLessThanOrEqual(demo.totalLines);
    }
    expect(demo.documentation.inventory.length).toBeGreaterThan(0);
    expect(demo.testing.manualAreas.map((a) => a.line)).toEqual(
      demo.analyze.coverage.unassessed.map((u) => u.line),
    );
  });
});

test.describe('the demo can never be mistaken for a signed run', () => {
  test('it carries no trust-chain field and no account', () => {
    const demo = buildDemoProject();
    expect(demo.signed).toBe(false);
    expect(findTrustChainField(demo)).toBeNull();
  });

  test('and the check that says so can actually fail', () => {
    // A guard nobody has seen fail is a comment. Both the detector and the
    // refusal built on it are run against a deliberately poisoned object.
    expect(findTrustChainField({ a: { b: [{ runHash: 'deadbeef' }] } })).toBe('a.b[0].runHash');
    expect(findTrustChainField({ analyze: { findings: [{ userId: 'u1' }] } })).toBe('analyze.findings[0].userId');
    expect(() => assertNoTrustChain({ ...buildDemoProject(), activeRunId: 'run_1' })).toThrow(/activeRunId/);
    expect(() => assertNoTrustChain(buildDemoProject())).not.toThrow();
  });

  test('nothing the demo owns can reach a run, a pack, an export or a write', () => {
    // The guarantee is structural. A demo that merely hides its export button is
    // one refactor away from shipping a pack that looks like evidence, so the
    // files the demo is made of may not so much as name the machinery.
    const FORBIDDEN: Array<[RegExp, string]> = [
      [/firebase\/firestore/, 'a Firestore import'],
      [/\bgetDb\s*\(/, 'a Firestore handle'],
      [/\b(addDoc|setDoc|updateDoc|deleteDoc|serverTimestamp)\s*\(/, 'a Firestore write'],
      [/\/api\/runs/, 'the run route'],
      [/\/api\/audit-pack/, 'the audit-pack route'],
      [/\/api\/export/, 'the signing or verify route'],
      [/\/api\/gemini/, 'the model proxy'],
      [/\baudit-pack(-build|-canonical|-verify)?['"]/, 'the audit-pack modules'],
      [/\brun-signature\b/, 'the signing module'],
      [/\brun-guard\b/, 'the run guard'],
      [/\bfetch\s*\(/, 'a network call'],
    ];

    const owned: string[] = ['lib/demo-marks.ts', 'lib/demo-project.ts', 'lib/demo-analyze.ts', 'lib/demo-guide.ts', 'lib/demo-guide-facts.ts', 'components/ui393/TourBar.tsx'];
    const walk = (rel: string) => {
      for (const e of fs.readdirSync(path.resolve(ROOT, rel), { withFileTypes: true })) {
        const child = path.posix.join(rel, e.name);
        if (e.isDirectory()) walk(child);
        else if (/\.tsx?$/.test(e.name)) owned.push(child);
      }
    };
    walk('components/demo');
    walk('app/(app)/demo');
    // The demo pages that draw a tool's own view stand beside that view (3.9.3).
    owned.push('components/decide/DemoDecide.tsx', 'components/decide/DecideView.tsx', 'components/economics/DemoEconomics.tsx', 'components/economics/EconomicsView.tsx');

    const offenders: string[] = [];
    for (const rel of owned) {
      // Comments may describe the machinery the demo stays away from; code may
      // not reach it.
      const code = read(rel)
        .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
      for (const [re, what] of FORBIDDEN) {
        if (re.test(code)) offenders.push(`${rel} reaches ${what}`);
      }
    }

    expect(owned.length, 'the demo files were not found — this test would pass on an empty list').toBeGreaterThan(4);
    expect(offenders, `the demo must have no path to the trust chain:\n${offenders.join('\n')}`).toEqual([]);
  });
});

test.describe('every demo screen says what it is', () => {
  for (const stage of STAGES) {
    test(`/demo/${stage} is marked and unsigned, and asks nobody to leave it`, async ({ page }) => {
      await page.goto(stageAddress(stage), { waitUntil: 'domcontentloaded' });

      await expect(page.getByTestId('demo-notice')).toContainText('Demo project');
      await expect(page.getByTestId('demo-notice')).toContainText('Nothing you do here is saved');
      await expect(page.getByTestId('demo-unsigned')).toContainText('never signed');

      // The head of the window says so on every page, so the screen is never taken for a project of the reader's own.
      await expect(page.getByTestId('demo-pill')).toContainText('Demo, no account');
      // Nothing opens by itself (`DESIGN.md` §6.1.2).
      await expect(page.locator('dialog[open], [role="dialog"]:visible')).toHaveCount(0);

      // The stage actually rendered its own content, so the marking above is not
      // marking an empty page.
      await expect(page.getByTestId(`demo-stage-${stage}`)).toBeVisible();
    });
  }

  test('the delivery stage offers no pack, no export and no signature', async ({ page }) => {
    await page.goto('/demo/delivery', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('demo-no-pack')).toContainText('no download here');

    const stage = page.getByTestId('demo-stage-delivery');
    // Since 3.9.3 the page has no "On this page" bar, and the folders one picks to look inside are views, not offers:
    // every other link and button counts.
    await expect(stage.locator('[data-folder]')).toHaveCount(8);
    const actions = stage.locator('a, button:not([data-folder])');
    await expect(actions.filter({ hasText: /download|audit pack|export|sign off|signature/i })).toHaveCount(0);
    await expect(stage.locator('a[download]')).toHaveCount(0);
  });
});

test.describe('the demo is operable, and its state never leaves the browser', () => {
  test('a figure moved in Economics stays in this page and is gone with it', async ({ page }) => {
    // Economics in the demo is the product's own page (3.9.3, `DemoEconomics`); it writes nothing, not even to the
    // browser's storage.
    const writes: string[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET') writes.push(r.url()); });
    await openStage(page, 'tco');
    await fillEconomics(page, '[data-cost-field="dev-day-rate"]', '900');
    await expect(page.locator('[data-economics-figure="devDayRate"]')).toHaveAttribute('data-economics-figure-state', 'stated');
    expect(await page.evaluate(() => window.localStorage.length + window.sessionStorage.length)).toBe(0);
    expect(writes.filter((u) => u.includes('/api/projects/'))).toEqual([]);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-economics-figure="devDayRate"]')).toHaveAttribute('data-economics-figure-state', 'typical');
  });

  test('Analyze shows the figures of the engine, and no model text', async ({ page }) => {
    const demo = buildDemoProject();
    await openStage(page, 'analyze');
    const it = page.getByTestId('demo-stage-analyze');
    await expect(it.locator('[data-analyze-score-value]').first()).toHaveAttribute('data-analyze-score-value', String(demo.analyze.cleanCoreScore));
    await expect(it).toContainText(`${demo.analyze.cleanCoreScore}`);
    await expect(it).toContainText('The demo calls none and shows no made-up text.');
    expect(demo.analyze.worklist).toHaveLength(demo.analyze.distinctFindings);
    // The band beside the figure, and the table behind it: the score's own rows, largest first, down to the score.
    const score = demo.analyze.cleanCoreScore;
    const band = scoreBand(score);
    await expect(it.locator('[data-facet="effort"]')).toContainText(new RegExp(`Effort: ${score} of 100, ${band.label}`, 'i'));
    await openFold(page, '[data-score-breakdown="shown"]');
    await expect(it.locator('[data-score-breakdown="shown"]')).toBeVisible();
    await expect(it.locator('[data-score-scale]').first()).toHaveAttribute('aria-label', new RegExp(`^Clean Core Score ${score} of 100, in the band ${band.from}–${band.to}`));
    const table = await readScoreHero(page);
    expect(table.deductions.map((d) => [d.kind, -d.points])).toEqual(
      demo.analyze.scoreBreakdown.lines.filter((l) => l.points > 0).sort((a, b) => b.points - a.points).map((l) => [l.kind, l.points]),
    );
    for (const d of table.deductions) expect(d.chips.length, `${d.kind}: no line`).toBeGreaterThan(0);
    const deducted = table.deductions.reduce((sum, d) => sum - d.points, 0);
    expect(100 - deducted + (table.notAssessed?.points ?? 0), 'the rows add up to the score').toBe(score);
    expect(table.total).toMatchObject({ attr: score, points: score });
    // A line opens the example's source at its place.
    await it.locator('[data-lines], [data-cc-anchor], .u3-line').filter({ visible: true }).first().click();
    await expect(page.locator('dialog[open], [role="dialog"]:visible')).toContainText(demo.sourceFile);
  });

  test('Analyze, Management: the question, the four ways with their evidence, nothing decided, and the way to Decide', async ({ page }) => {
    await page.goto('/demo/analyze?view=management', { waitUntil: 'domcontentloaded' });
    const view = page.locator('[data-analyze-management="ready"][data-demo-ready="true"] [data-analyze-management-view]');
    await expect(view).toBeVisible({ timeout: 60000 });
    await expect(view.locator('h1')).toHaveText('Keep it, rebuild it, or let SAP standard do it?');
    // Since 3.9.4 the example run names reasons for and against each way and puts none first.
    await expect(view).toContainText('There are reasons for and against each way. Nobody has decided yet.');
    await openFold(page, '[data-management-options]');
    for (const [option, label] of Object.entries(DECISION_OPTION_LABELS)) {
      const way = view.locator(`[data-management-option="${option}"]`);
      await expect(way, option).toBeVisible();
      await expect(way, option).toContainText(label);
      await expect(way, `${option}: what the evidence says`).toContainText(buildDemoAnalyze().management.options.find((o) => o.option === option)!.reason.split(' — ')[0]);
    }
    await expect(view.locator('[data-analyze-management-next="decide"] a, a[data-analyze-management-next="decide"], [data-analyze-endings="management"] a').filter({ hasText: 'Decide what happens to it' })).toHaveAttribute('href', '/demo/redesign#decide');
    // Not the IT page again.
    await expect(page.locator('[data-analysis-answer], [data-findings-groups]')).toHaveCount(0);
  });

  test('Economics opens with an answer on typical figures and says so', async ({ page }) => {
    // The product's Economics page: four amounts at once, none of them passed off as the reader's.
    await openStage(page, 'tco');
    const economics = page.locator('[data-demo-economics] [data-economics-page]');
    await expect(economics).toHaveAttribute('data-economics-page', 'priced');
    await expect(economics).toHaveAttribute('data-economics-typical', 'all');
    await expect(economics).toContainText('All figures are typical ones');
    await expect(page.locator('[data-economics-cost]')).toHaveCount(4);
    await expect(page.locator('[data-economics-cost="rebuild"]')).toContainText(/EUR/);
    await fillEconomics(page, '[data-cost-field="test-day-rate"]', '610');
    await expect(economics).toHaveAttribute('data-economics-typical', 'some');
  });
});

test.describe('the demo costs an account nothing', () => {
  const EMAIL = `demo-${Date.now()}@cleancore-test.io`;
  const PASSWORD = 'DemoProject123!';

  test.beforeAll(async () => {
    const app = getApps().find((a) => a.name === '[DEFAULT]') ?? initializeApp(firebaseConfig);
    const auth = getAuth(app);
    try {
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    } catch {
      /* already connected */
    }
    const cred = await createUserWithEmailAndPassword(auth, EMAIL, PASSWORD);
    await adminSetDoc('users', cred.user.uid, {
      firstName: 'Demo',
      lastName: 'Reader',
      email: EMAIL,
      tier: 'pilot',
      status: 'approved', termsVersionAccepted: TERMS_VERSION,
      transformationsUsed: 0,
      transformationsLimit: 5,
      createdAt: new Date(),
    });
  });

  test('an account finds it in the workspace, walks it, and still owns no project', async ({ page }) => {
    test.setTimeout(180 * 1000);
    await page.goto('/');
    await page.locator('[data-header-sign-in]:visible, [data-header-start]:visible').first().click();
    await page.waitForSelector('input[type="email"]');
    await page.fill('input[type="email"]', EMAIL);
    await page.fill('input[type="password"]', PASSWORD);
    await page.click('button[type="submit"]:has-text("Sign In")');
    await page.waitForURL('**/dashboard', { timeout: 60000 });

    // AB-14a: an account with no project lands on the first view, and the demo
    // is its line "Prefer to look first?" — it opens the demo workspace.
    await expect(page.locator('[data-home-first-view]')).toBeVisible({ timeout: 60000 });
    const demoLink = page.locator('[data-home-open-demo]:visible');
    await expect(demoLink).toHaveCount(1);
    await expect(demoLink).toHaveAttribute('href', '/demo/analyze');

    // Every page of the demo, signed in: demo data, no model, no write.
    const model: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/gemini') || req.url().includes('/api/runs')) model.push(req.url());
    });
    await demoLink.click();
    await page.waitForURL(/\/demo\/analyze(\?|$)/, { timeout: 60000 });
    await expect(page.locator('[data-analyze-business="ready"][data-demo-ready="true"]')).toBeAttached({ timeout: 90000 });
    await expect(page.locator('[data-analyze-summary]')).toBeVisible();
    await expect(page.locator('[data-analyze-map] [data-process-map-canvas]').first()).toBeVisible({ timeout: 90000 });
    // Signed in, the map is read-only too.
    await expect(page.locator('[data-process-edit-toggle], [data-process-editor], [data-editor-export], [data-analyze-map] a[download]')).toHaveCount(0);
    await expect(page.locator('[data-analyze-map]').locator('button, a').filter({ hasText: /^(BPMN|SVG|PNG)\b|export|download/i })).toHaveCount(0);
    // The address it had until 3.9.2 still leads there, view included.
    await page.goto('/demo/workspace?view=it', { waitUntil: 'domcontentloaded' });
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe('/demo/analyze?view=it');

    for (const stage of STAGES) {
      await page.goto(`/demo/${stage}`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('demo-strip')).toBeVisible({ timeout: 60000 });
    }
    expect(model, 'the demo reached the model or the run route').toEqual([]);

    // Walking the whole demo created nothing: no project document, so nothing
    // that could be charged, signed or stored per account.
    // The first view again: it stands for an account without a project.
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-home-first-view]')).toBeVisible({ timeout: 60000 });
  });
});
