import { openFold } from './helpers/folds';
import { test, expect, type Page } from './helpers/test';
import fs from 'fs';
import path from 'path';
import { adminGetDoc, adminMergeDoc } from './helpers/admin-seed';
import { seedStageProject, signInThroughForm } from './helpers/seed-project';

/**
 * The Analyze stage answers four questions, each once (owner decision
 * 02.10.2026): how clean is the code (the score), what must change and where
 * (the findings at their lines), which way (the route), what is not known (not
 * determined). Since 3.0 the page had about twenty sections and said several
 * things two or three times — not determined three times, the route three
 * times, the findings twice, the second time as a model's "Gaps Prioritization
 * Matrix" with mostly empty quadrants.
 *
 * Now: the score as the hero on top (ADR-093, 11.10.2026), with its four
 * facets, then the findings; the route and what is not determined
 * in the side column, once each — two cards (10.10.2026: the severity donut
 * went, the route switch went, and the route card's one action is the
 * decision in Management); below, two folded sections — the model's
 * summary and the technical detail. The business value assessment and action
 * plan moved to Economics. The two optional imports are small actions that open
 * their upload in a dialog. The real page and the demo share the structure.
 */
/** The rich project's analysis with the plan a model writes beside it, on the project and on its run. */
async function seedModelPlan(acct: { projectId: string; runId: string }): Promise<void> {
  const stored = await adminGetDoc('projects', acct.projectId);
  const analysis = JSON.stringify({
    ...JSON.parse(String(stored?.analysis ?? '{}')),
    businessValueAnalysis: { legacyAssetScore: 62, technicalDebtLevel: 'High', valueDrivers: ['Blocks risky orders'], plainEnglishActionPlan: ['Retire the old check'] },
  });
  await adminMergeDoc('projects', acct.projectId, { analysis });
  await adminMergeDoc(`projects/${acct.projectId}/runs`, acct.runId, { analysis });
}

const ROOT = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.resolve(ROOT, rel), 'utf8');
const PAGE = 'app/(app)/project/[projectId]/analyze/page.tsx';
const DEMO = 'components/demo/DemoAnalyze.tsx';
const TCO = 'app/(app)/project/[projectId]/tco/page.tsx';

test.describe('the stage, read', () => {
  test('no worklist, no gaps matrix, no business value fold on Analyze — real page or demo', () => {
    // Both draw the one `ItView` (3.9.3, ADR-153): the page through `AnalyzeIt`, the demo with the example's reading.
    for (const rel of [PAGE, DEMO]) {
      const src = `${read(rel)}\n${rel === PAGE ? read('components/analyze/AnalyzeIt.tsx') : ''}\n${read('components/analyze/view/ItView.tsx')}`;
      expect(src, rel).not.toMatch(/<GapsWorklist\b|import GapsWorklist/);
      expect(src, rel).not.toMatch(/BusinessValueAudit|PlainEnglishGuide|economicsPlanOf/);
      expect(src, rel).not.toContain('data-stage-output="worklist"');
      expect(src, rel).not.toMatch(/title="Why this route — decision path/);
      // One side card for not determined, one fold each for the summary and the detail.
      expect(src, rel).toMatch(/<NotDeterminedSide\s+items=\{openItems\}[\s\S]*?\/>/);
      expect(src.match(/<NotDeterminedSide\b/g)?.length, rel).toBe(1);
      expect(src.match(/title="Technical detail: target, signed run, standard, rules"/g)?.length, rel).toBe(1);
      expect(src.match(/title="Summary written by the model"/g)?.length, rel).toBe(1);
      // The big upload panels are gone.
      expect(src, rel).not.toMatch(/>Add Usage Data<|>Add ATC Results</);
    }
    // The business value and its action plan are read on Economics.
    expect(read(TCO)).toContain('plan={economicsPlanOf(project?.analysis)}');
    expect(read('lib/economics-plan.ts')).toMatch(/readStoredAnalysis<AnalysisData>\(analysis\)/);
  });

  test('the status line is folded into the score hero, in the real page and in the demo', () => {
    // ADR-093 (owner approval 11.10.2026): Evidence, Run and Target are the
    // score's provenance (H3, H4) — "no model involved", the signed run or
    // "Demo — never signed", engine, file, catalog, target — and "Successors
    // n of m" is a column of Findings by kind, per kind. Nothing of it is lost.
    for (const rel of [PAGE, DEMO]) {
      expect([...read(rel).matchAll(/\{ key: '(\w+)', label: '\w+', value:/g)], rel).toHaveLength(0);
    }
    // The page's stands under the score, in the fold "How the score is computed"; the demo says there that it is never signed.
    expect(read(PAGE)).toMatch(/provenance[=:]\s*\{/);
    expect(read('components/analyze/AnalyzeIt.tsx')).toMatch(/data-score-run="">\s*\{runLine\}\. No model was involved\./);
    expect(read(DEMO)).toContain('No signed run: a demo is never signed.');
    expect(read(DEMO)).toContain('No model was involved.');
    expect(read('components/analyze/EvidenceFindingsTable.tsx')).toContain('with successor');
  });

  test('one route card, shared; no route switch; the next action is the decision in Re-design (ADR-143)', () => {
    for (const rel of [PAGE, DEMO]) {
      const src = read(rel);
      expect(src, rel).toMatch(/<RouteCard\b/);
      expect(src, rel).not.toMatch(/data-route-switch|Switch to ABAP Cloud|Not the route you want/);
      expect(src, rel).not.toMatch(/>\s*Open Design\s*</);
    }
    // The page writes `extensibilityRoute` only through the run, never from the browser.
    expect(read(PAGE)).not.toMatch(/updateDoc\([^)]*\{\s*extensibilityRoute/);
    const card = read('components/analyze/RouteCard.tsx');
    expect(card).toMatch(/>\s*Decide\s*</);
    expect(card).not.toMatch(/updateDoc|setDoc|data-route-switch/);
    // The decision is made in Re-design's decision step (ADR-143).
    expect(read(PAGE)).toContain("redesignHref(projectId, 'decide')");
    // The demo has its own Re-design page (/demo/redesign) since 3.5.0.
    expect(read(DEMO)).toContain("decideHref={demoRedesignHref('decide')}");
  });

  test('the side column has two cards: the route and what is not determined — no severity donut', () => {
    const table = read('components/analyze/EvidenceFindingsTable.tsx');
    expect(table).not.toMatch(/SeverityDonut|title="Severity"/);
    expect(table).toContain('aria-label="Route and what is open"');
  });
});

/** The four answers, each once; the two folds closed. */
async function expectOnePlaceEach(page: Page) {
  for (const held of ['[data-analysis-findings]', '#analyze-route [data-route-why]', '[data-analysis-not-determined]']) await openFold(page, held);
  await expect(page.locator('[data-analysis-answer]')).toHaveCount(1);
  await expect(page.locator('[data-analyze-score]').first()).toBeVisible();
  await expect(page.locator('[data-analysis-findings]')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 2, name: 'Extensibility route' })).toHaveCount(1);
  await expect(page.locator('[data-analysis-not-determined]')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 2, name: 'Not determined' })).toHaveCount(1);
  const body = page.locator('body');
  await expect(body).not.toContainText('Gaps Prioritization Matrix');
  // The old section at the end ("N things this analysis could not determine · Show") is gone.
  await expect(page.locator('[data-cc-disclosure-trigger]', { hasText: 'could not determine' })).toHaveCount(0);
  await expect(page.locator('[data-gaps-worklist], [data-stage-output="worklist"]')).toHaveCount(0);
  await expect(page.locator('[data-business-value-plan], [data-action-plan-origin]')).toHaveCount(0);

  for (const id of ['analyze-summary', 'analyze-technical-detail']) {
    const fold = page.locator(`#${id}`);
    await expect(fold, id).toHaveCount(1);
    await expect(fold, `${id} is folded by default`).not.toHaveAttribute('open', /.*/);
  }
  await expect(page.locator('#analyze-summary > summary')).toContainText('Summary written by the model');
  await expect(page.locator('#analyze-technical-detail > summary')).toContainText('Technical detail');

  // Opened, the technical detail holds the parts it gathered.
  await openFold(page, '#analyze-technical-detail [data-analysis-constructs]');
  const detail = page.locator('#analyze-technical-detail');
  await expect(detail.getByRole('heading', { level: 3, name: 'Language constructs the engine resolved' })).toBeVisible();
  // The meters left Analyze (ADR-093, owner decision Q3); the inventory is said once, under "What it uses" on this page.
  await expect(detail.getByRole('heading', { level: 3, name: 'Complexity and criticality' })).toHaveCount(0);
  await expect(page.locator('#analyze-touch')).toHaveCount(1);
}

test.describe('the stage, rendered', () => {
  test.describe.configure({ mode: 'serial' });

  test('a real project: each answer once, two folds, the imports in dialogs, business value on Economics', async ({ page }) => {
    test.setTimeout(300 * 1000);
    const acct = await seedStageProject({ prefix: 'anlzone', admin: true, acceptTerms: true, rich: true });
    // A plan a model wrote with the analysis: without one Economics shows its general advice, marked as such.
    await seedModelPlan(acct);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInThroughForm(page, acct);
    await page.goto(`/project/${acct.projectId}/analyze?view=it&from=workspace-tools`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-analysis-answer]')).toBeVisible({ timeout: 90000 });

    await expectOnePlaceEach(page);
    await expect(page.locator('#analyze-technical-detail [data-analyze-objects-link] a')).toHaveAttribute('href', '#analyze-touch');
    await expect(page.locator('#analyze-touch'), 'the link lands on nothing').toHaveCount(1);
    // The model's summary says whose it is while it is closed.
    await expect(page.locator('#analyze-summary')).toContainText('AI-generated');

    // The route explains its decision path one action deeper; there is no
    // switch, and the one next action is the decision in Re-design (ADR-143).
    const why = page.locator('[data-route-why]');
    await expect(why).toHaveCount(1);
    await why.locator('[data-cc-disclosure-trigger]').first().click();
    await expect(page.locator('[data-route-switch], [data-route-override]')).toHaveCount(0);
    const next = page.locator('[data-route-next] a');
    await expect(next).toHaveText(/^\s*Decide\s*$/);
    await expect(next).toHaveAttribute('href', new RegExp(`/project/${acct.projectId}/redesign#decide$`));
    // One column since 3.9.3: the route and what is open each have one place, and the route's reasons only there.
    await expect(page.locator('aside[data-analyze-it-side]')).toHaveCount(0);
    await expect(page.locator('#analyze-route')).toHaveCount(1);
    await expect(page.locator('#not-determined')).toHaveCount(1);
    await expect(page.locator('[data-route-why]')).toHaveCount(1);

    // The two optional imports: one "Add evidence" menu (ADR-093, owner decision
    // Q5), each item opening its upload in a dialog.
    await page.locator('[data-analyze-add-evidence]').click();
    await page.locator('[data-analyze-add-usage]').click();
    const usage = page.getByRole('dialog', { name: 'Add usage data' });
    await expect(usage).toBeVisible();
    await expect(usage.locator('[data-analyze-usage-dialog]')).toBeVisible();
    await usage.getByRole('button', { name: 'Close' }).last().click();
    await expect(usage).toBeHidden();
    await page.locator('[data-analyze-add-evidence]').click();
    await page.locator('[data-analyze-add-atc]').click();
    const atc = page.getByRole('dialog', { name: 'Add ATC results' });
    await expect(atc).toBeVisible();
    await expect(atc.locator('[data-analyze-atc-dialog]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(atc).toBeHidden();

    // Business value and the action plan: on Economics, folded, marked as the model's.
    await page.goto(`/project/${acct.projectId}/tco`, { waitUntil: 'domcontentloaded' });
    // A folded line under "Behind the figures" (3.9.3), closed, named as a language model's.
    const plan = page.locator('#economics-model');
    await expect(plan).toHaveAttribute('data-business-value-plan', 'model', { timeout: 90000 });
    const trigger = plan.locator('summary');
    await expect(trigger).toContainText('Action plan from a language model');
    await expect(plan.locator('[data-action-plan-origin]')).toBeHidden();
    await trigger.click();
    await expect(plan).toContainText('AI-generated');
    await expect(plan.locator('[data-action-plan-origin]')).toBeVisible();
    await expect(plan).toContainText('Retire the old check');
    await expect(plan).toContainText('Value of the old code');
    // It prices nothing, and says so.
    await expect(plan).toContainText('It puts no money on it.');
  });

  test('the demo: the same structure', async ({ page }) => {
    test.setTimeout(240 * 1000);
    await page.setViewportSize({ width: 1440, height: 900 });
    // The score page is the demo's Analyze in IT since v3.1.0 (its Business view is the map page, AB-2, O10).
    await page.goto('/demo/analyze?view=it', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-demo-analyze]')).toBeVisible({ timeout: 120000 });
    await expectOnePlaceEach(page);
  });
});
