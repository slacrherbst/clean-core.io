import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { modelActionPlan } from '../lib/action-plan';
import { economicsPlanOf } from '../lib/economics-plan';

// QA 18c913d26e13: an empty plan from the model is no plan — the page must fall
// back to its generic guidance and must not call that guidance an AI-generated draft.
test.describe('modelActionPlan', () => {
  test('an empty list is no plan', () => {
    expect(modelActionPlan([])).toBeNull();
  });
  test('blank strings are no plan', () => {
    expect(modelActionPlan(['', '   '])).toBeNull();
  });
  test('a value that is not a list is no plan', () => {
    expect(modelActionPlan(undefined)).toBeNull();
    expect(modelActionPlan(null)).toBeNull();
    expect(modelActionPlan('1. Do it')).toBeNull();
  });
  test('a plan keeps its non-blank steps in order', () => {
    expect(modelActionPlan(['1. A', '', '2. B', 3])).toEqual(['1. A', '2. B']);
  });
});

// QA 44adc3b1d5b0: the helper only protects the page if the page asks it — for the
// fallback, for the origin line and for the chip, and nowhere a plain `||` or truthiness.
// The plan is shown on Economics (3.9.3: `lib/economics-plan.ts` decides it once, the view reads that one decision).
test('the plan and its origin are decided through modelActionPlan wherever it is shown', () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
  const analyzePage = read('app', '(app)', 'project', '[projectId]', 'analyze', 'page.tsx');
  expect(analyzePage, 'Analyze reads the action plan again').not.toMatch(/plainEnglishActionPlan/);
  const planModule = read('lib', 'economics-plan.ts');
  const exportModule = read('lib', 'analysis-export.ts');
  expect(planModule).toContain("import { modelActionPlan } from './action-plan';");
  expect(exportModule).toContain("import { modelActionPlan } from '@/lib/action-plan';");
  // Every read of the plan goes through the helper (QA f0cde36e47bf).
  expect(planModule.match(/plainEnglishActionPlan/g)).toHaveLength(1);
  expect(planModule).toContain('modelActionPlan(value.plainEnglishActionPlan)');
  const GUARDED = /modelActionPlan\(\s*[a-zA-Z]+\.businessValueAnalysis\?\.plainEnglishActionPlan\s*\)/g;
  const reads = exportModule.match(/businessValueAnalysis\?\.plainEnglishActionPlan/g)?.length ?? 0;
  expect(reads, 'the plan is read somewhere without modelActionPlan').toBe(exportModule.match(GUARDED)?.length ?? 0);
  expect(reads).toBeGreaterThanOrEqual(1);
  // The title, the origin line and the mark all read that one decision.
  const view = read('components', 'economics', 'EconomicsView.tsx');
  expect(view).not.toContain('plainEnglishActionPlan');
  expect(view).toContain('data-action-plan-origin={p.plan.origin}');
  expect(view).toMatch(/p\.plan\.origin === 'model' \? \([\s\S]{0,60}<Pill tone="draft">AI-generated draft<\/Pill>/);
});

// Owner, 03.10.2026: without the model's narrative the page claims none: no empty box, no button that writes one.
test('without a plan of the model the page says so and shows the general steps as general', () => {
  const none = economicsPlanOf(null);
  expect(none).toMatchObject({ origin: 'generic', assetScore: null, debtLevel: null, drivers: [] });
  expect(none.steps).toHaveLength(3);
  expect(economicsPlanOf({ businessValueAnalysis: { plainEnglishActionPlan: ['', ' '] } }).origin).toBe('generic');
  const written = economicsPlanOf({ businessValueAnalysis: { plainEnglishActionPlan: ['1. Call SAP', '2. Test it'], legacyAssetScore: 70 } });
  expect(written).toMatchObject({ origin: 'model', steps: ['Call SAP', 'Test it'], assetScore: 70 });
  const src = fs.readFileSync(path.join(__dirname, '..', 'components', 'economics', 'EconomicsView.tsx'), 'utf8');
  expect(src).toContain('These steps are the same for every program and price nothing.');
  expect(src).not.toContain('<NotGenerated');
});
