import { test, expect } from './helpers/test';
import fs from 'fs';
import path from 'path';
import { seedStageProject, signInThroughForm } from './helpers/seed-project';
import { ANALYZE_IT_DETAIL_PLACES, ANALYZE_IT_IDS, analyzeItAnchors, changeRisks, itAnswer, lineAnchorText, mainSequence } from '../lib/analyze-it';
import { PAGE_ANCHOR_MAX } from '../lib/page-anchors';
import { scoreBand } from '../lib/clean-core-score';
import type { ScoreHeroModel } from '../lib/score-hero';

/**
 * Analyze, IT — one page, code first (3.5.0, AB-9; ADR-140; the IT page of `docs/roadmap/analyze-family-mockup.html`).
 * The first half is server-free (the rules and the source); the second opens the page and needs the server and the
 * emulators (`npx playwright test tests/analyze-it-one-page.spec.ts`).
 */

const ROOT = path.resolve(__dirname, '..');
const code = (rel: string) =>
  fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const model = (over: Partial<ScoreHeroModel> = {}): ScoreHeroModel => ({
  deductions: [
    { kind: 'standard-table-write', label: 'Writes straight into an SAP standard table', count: 1, points: 20, objects: ['EBAN'], lines: [240, 241, 243], first: 20, additional: 5, cap: 40, capped: false, unreachable: null },
    { kind: 'batch-input', label: 'Runs a transaction by batch input', count: 1, points: 10, objects: ['ME21N'], lines: [515], first: 10, additional: 5, cap: 20, capped: false, unreachable: null },
    { kind: 'unreleased-call', label: 'Calls an SAP class that is not released', count: 1, points: 5, objects: ['CL_MM_INTERNAL'], lines: [292], first: 5, additional: 2, cap: 15, capped: false, unreachable: null },
  ],
  free: null,
  notAssessed: { kinds: 2, places: 3, points: 20, gaps: [] } as unknown as ScoreHeroModel['notAssessed'],
  deducted: 35,
  codeScore: 65,
  score: 45,
  floored: false,
  largest: null,
  ...over,
});

test.describe('the rules of the page (server-free)', () => {
  test('the answer: the band and the score in one sentence, the two largest deductions as its why, with their lines', () => {
    const a = itAnswer({ score: 45, model: model(), findings: 26 });
    expect(a.answer).toBe(
      'Far from clean core: 45 of 100. Writes straight into an SAP standard table and runs a transaction by batch input carry most of the distance.',
    );
    expect(a.why.map((w) => [w.text, w.points, w.line, w.lineEnd])).toEqual([
      ['writes straight into an SAP standard table', 20, 240, 243],
      ['runs a transaction by batch input', 10, 515, null],
    ]);
    expect(a.notAssessedPoints).toBe(20);
    // Where the deductions do not add up to the signed score, the answer says only what is known.
    expect(itAnswer({ score: 62, model: model(), findings: 26 })).toEqual({ answer: `${scoreBand(62).label}: 62 of 100.`, why: [], notAssessedPoints: 0 });
    expect(itAnswer({ score: null, model: null, findings: 0 }).answer).toMatch(/^No score yet/);
  });

  test('one line-anchor notation (Q11): "line 42", "line 240–243"', () => {
    expect(lineAnchorText(42)).toBe('line 42');
    expect(lineAnchorText(240, 243)).toBe('line 240–243');
    expect(lineAnchorText(42, 42)).toBe('line 42');
    // The IT components write no `L42` any more.
    for (const rel of ['components/analyze/AnalyzeIt.tsx', 'components/analyze/ItTouches.tsx', 'components/analyze/EvidenceFindingsTable.tsx', 'components/analyze/FindingsFocus.tsx', 'components/analyze/CleanCoreScoreSection.tsx', 'components/analyze/RouteCard.tsx']) {
      expect(code(rel), rel).not.toMatch(/`L\$\{/);
    }
  });

  test('no internal id on the page (Q2): no finding id, no node id', () => {
    for (const rel of ['components/analyze/AnalyzeIt.tsx', 'components/analyze/ItTouches.tsx', 'components/analyze/EvidenceFindingsTable.tsx', 'components/analyze/FindingsFocus.tsx', 'components/analyze/SourcePanel.tsx']) {
      expect(code(rel), rel).not.toMatch(/\{ef\.id\}|\{node\.id\}|\{f\.id\}/);
    }
  });

  test('the section names stay at most six, in page order (the demo\'s bar until its pages are rebuilt)', () => {
    const anchors = analyzeItAnchors({ picks: 3, findings: 26, touches: 8, summary: true, score: true });
    expect(anchors.length).toBeLessThanOrEqual(PAGE_ANCHOR_MAX);
    expect(anchors.map((a) => a.label)).toEqual(['Score', 'First look', 'Findings', 'SAP objects', 'Summary', 'Detail']);
  });

  test('risks for a change come from the engine: deductions of ten points or more, and what was not read', () => {
    const risks = changeRisks({ model: model(), missingObjects: 2, notAssessedPlaces: 3 });
    expect(risks.map((r) => r.key)).toEqual(['standard-table-write', 'batch-input', 'missing-objects']);
    expect(risks[0]).toMatchObject({ line: 240, lineEnd: 243 });
    expect(changeRisks({ model: null, missingObjects: 0, notAssessedPlaces: 0 })).toEqual([]);
  });

  test('the main sequence: what the entry calls, in line order, anchored calls only', () => {
    const seq = mainSequence({
      entries: ['START-OF-SELECTION'],
      nodes: [
        { kind: 'sub-process', label: 'READ_REQUISITION', region: 'START-OF-SELECTION', expandsTo: 'FORM:READ_REQUISITION', anchor: { lineStart: 43 } },
        { kind: 'call-activity', label: 'CHECK_AUTHORITY', region: 'START-OF-SELECTION', anchor: { lineStart: 42 } },
        { kind: 'task', label: 'gv_x = 1', region: 'START-OF-SELECTION', anchor: { lineStart: 44 } },
        { kind: 'call-opaque', label: 'lv_fm', region: 'START-OF-SELECTION', anchor: null },
        { kind: 'call-activity', label: 'INSIDE', region: 'FORM:READ_REQUISITION', anchor: { lineStart: 90 } },
      ],
    });
    expect(seq.rows).toEqual([{ line: 42, name: 'CHECK_AUTHORITY' }, { line: 43, name: 'READ_REQUISITION' }]);
  });

  test('the page (3.9.3, ADR-153): the opening card, what brings it closer, the code, what to solve first, what it uses, what is open; everything else folded, none lost', () => {
    const it = code('components/analyze/AnalyzeIt.tsx');
    for (const part of ['<ItView', '<EvidenceFindingsTable', '<ItTouches', '<OpenQuestions', '<NotDeterminedSide', '<ScoreDeductions', '<ItRail', '<StandardTouchCard', '<ItRuleRegister', '{publicCloudFit}', '<DdicTypesCard']) {
      expect(it, part).toContain(part);
    }
    const view = code('components/analyze/view/ItView.tsx');
    // The page's order, in the one view the product and the demo share.
    const at = ['moves', 'focus', 'touch', 'notDetermined'].map((k) => view.indexOf(`<Section id={ANALYZE_IT_IDS.${k}}`));
    for (const i of at) expect(i).toBeGreaterThan(-1);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(view.indexOf('<Opening')).toBeLessThan(at[0]);
    // What was a section or the side column of its own is a fold: every list in full, the route, the summary, the detail.
    for (const k of ['kinds', 'sequence', 'risks', 'route', 'summary', 'detail']) expect(view, k).toMatch(new RegExp(`<Fold\\s+id=\\{ANALYZE_IT_IDS\\.${k}\\}`));
    // The list inside its fold does not repeat the fold's id: one address, one place.
    expect(code('components/analyze/EvidenceFindingsTable.tsx')).toContain("id={layout === 'list' ? 'analyze-kinds-list' : 'analyze-kinds'}");
    for (const slot of ['{p.scoreDetail}', '{p.findingsDetail}', '{p.objectsDetail}', '{p.openDetail}', '{p.routeDetail}', '{p.technical}', '{p.exportMenu}', '{p.addEvidence}']) expect(view, slot).toContain(slot);
    // Every place an old workspace address sends to IT stands in a fold, and a fold opens for an address inside it.
    expect(code('components/ui393/Fold.tsx')).toContain('useRevealOnHash(');
    const drawnIn: Record<string, [file: string, id: string]> = {
      'it-target-profile': ['components/workspace/ItRail.tsx', 'IT_TARGET_PROFILE_ID'],
      'it-route': ['components/workspace/ItRail.tsx', 'IT_SECTION_IDS.route'],
      'it-trust': ['components/workspace/ItRail.tsx', 'IT_SECTION_IDS.trust'],
      standard: ['components/analyze/AnalyzeIt.tsx', 'id="standard"'],
      'public-cloud-fit': ['components/workspace/PublicCloudFitPanel.tsx', 'id="public-cloud-fit"'],
      'business-rules': ['components/workspace/ItRuleRegister.tsx', 'BUSINESS_RULES_ID'],
      'it-types': ['components/analyze/AnalyzeIt.tsx', 'id="it-types"'],
    };
    expect(Object.keys(drawnIn).sort()).toEqual(ANALYZE_IT_DETAIL_PLACES.filter((x) => x !== ANALYZE_IT_IDS.detail).sort());
    for (const [place, [file, id]] of Object.entries(drawnIn)) expect(code(file), place).toContain(id);
    expect(ANALYZE_IT_IDS.notDetermined).toBe('not-determined');
    // The family's chips, not the old ones (L2).
    for (const rel of ['components/analyze/AnalyzeIt.tsx', 'components/analyze/ItTouches.tsx', 'components/analyze/EvidenceFindingsTable.tsx', 'components/analyze/FindingsFocus.tsx', 'components/analyze/RouteCard.tsx', 'components/analyze/NotDeterminedSide.tsx', 'components/analyze/CleanCoreScoreSection.tsx']) {
      expect(code(rel), rel).not.toContain('CcProvenanceChip');
    }
    const page = code('app/(app)/project/[projectId]/analyze/page.tsx');
    // The header carries no actions where the answer card does (ADR-140 A11); "Process (BPMN)" retired.
    expect(page).not.toContain('data-analyze-open-process');
    expect(page).not.toContain('workspaceProcessHref');
    // Every way out of the page stays in Analyze: no link to the dissolved workspace page.
    expect(page).not.toMatch(/`\/project\/\$\{[^}]+\}\?view=/);
    expect(page).toContain('backToMyWorkspace');
  });
});

/* ---------------------------------------------------------------- rendered */

test.describe('the page, rendered', () => {
  test.describe.configure({ mode: 'serial' });

  test('the opening card first, then the sections; every finding reachable; nothing sideways on a phone', async ({ page }) => {
    test.setTimeout(240_000);
    const acct = await seedStageProject({ prefix: 'anlzit', admin: true, acceptTerms: true, rich: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await signInThroughForm(page, acct);
    await page.goto(`/project/${acct.projectId}/analyze?view=it`, { waitUntil: 'domcontentloaded' });

    // 3.9.3 (ADR-153): the opening card gives the verdict and the facts; the page says once, in words, that no model was involved.
    const answer = page.locator('[data-analysis-answer] [data-u3-opening]');
    await expect(answer).toBeVisible({ timeout: 90_000 });
    await expect(answer.locator('h1[data-stage-title]')).toHaveText(/\S/);
    await expect(page.locator('[data-analysis-answer]')).toHaveAttribute('data-analyze-score', /^\d+$/);
    await expect(page.locator('main')).toContainText('No model was involved in the findings or the score.');
    // The header carries no actions; Add evidence stands in the closing card.
    await expect(page.locator('[data-analyze-header-actions]')).toHaveCount(0);
    await expect(page.locator('[data-analyze-endings="it"] [data-analyze-add-evidence]')).toBeVisible();

    // The sections stand in the page's order.
    const tops = await page.evaluate(() => ['[data-u3-opening]', '#analyze-moves', '#read-the-code', '#analyze-focus', '#analyze-touch', '#not-determined', '[data-analyze-endings]'].map((sel) => document.querySelector(sel)?.getBoundingClientRect().top ?? -1));
    expect(tops).not.toContain(-1);
    expect(tops).toEqual([...tops].sort((a, b) => a - b));

    // Every finding is reachable: one click opens the list that holds them all; the open questions stand at their address.
    await page.locator('#analyze-kinds > summary').click();
    await expect(page.locator('#analyze-kinds [data-evidence-finding], #analyze-kinds [data-findings-groups]').first()).toBeVisible();
    await page.locator('#analyze-kinds > summary').click();
    await page.locator('#not-determined [data-analyze-open] > summary').click();
    await expect(page.locator('#not-determined [data-open-questions]')).toBeVisible({ timeout: 30_000 });
    await page.locator('#not-determined [data-analyze-open] > summary').click();
    await expect(page.locator('#analyze-touch')).toBeVisible();
    // No internal id and one line-anchor notation.
    await expect(page.locator('body')).not.toContainText(/\bCC-\d{3}\b|\bnd-\d+-\d+\b/);
    const anchors = await page
      .locator('main [data-cc-anchor]')
      .evaluateAll((els) => els.map((el) => `${(el as HTMLElement).innerText.trim()} in #${el.closest('[id]')?.id ?? '?'}`));
    expect(anchors.filter((t) => /^L\d/.test(t))).toEqual([]);

    // The page, folds closed, stays bounded at 1440: longer than the old one by the code reader and the cards (3.9.3);
    // 3,557 px measured on 30.12.2026.
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(height, `the IT page is ${height} px at 1440`).toBeLessThan(900 * 4.5);

    // A workspace address of IT lands here, at its place, in the open fold.
    await page.goto(`/project/${acct.projectId}?view=it#it-trust`, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(new RegExp(`/project/${acct.projectId}/analyze\\?view=it#it-trust$`), { timeout: 30_000 });
    await expect(page.locator('#it-trust')).toBeVisible({ timeout: 60_000 });

    // A phone: nothing scrolls sideways.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/project/${acct.projectId}/analyze?view=it`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-u3-opening]')).toBeVisible({ timeout: 90_000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
