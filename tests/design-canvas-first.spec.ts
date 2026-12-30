import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readSource } from '../lib/first-look';
import { buildProcessFacts } from '../lib/abap/process-facts';
import { explainBusinessRules } from '../lib/abap/business-rule-set-explain';
import { applyStateChoices, type StateChoiceInput, type StateEntry } from '../lib/process-states';
import { changesTarget, questionChoices, targetQuestionGroups } from '../lib/rule-questions';
import { editorRules } from '../lib/rules-editor';
import { plainWordingFor } from '../lib/business-card';
import { questionsChangeTarget, questionsWithoutImpact, wt } from '../lib/workspace-messages';

/**
 * Owner decision 22.10.2026 (roadmap 3.0.21, ADR-106 amending ADR-102's page
 * order): the Design page reads canvas first.
 *
 *   1. the canvas is the page's picture; the questions for the business stand
 *      beside it (below it on a phone) — the ones that change the target on
 *      top ("N questions change the target"), the others folded ("+ M without
 *      impact on the target"), by a deterministic rule (`changesTarget`);
 *   2. since 3.9.3 the three views are pages of their own: the questions in Business, the target in IT;
 *   3. the design is still written only on the owner's click (ADR-102).
 *
 * Server-free: pure functions, server-side renders and source guards.
 */

const ROOT = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const PO = read('public/starter-examples/Z_MM_PO_APPROVAL.abap');
const PAGE = 'app/(app)/project/[projectId]/design/page.tsx';
const ACCOUNT = { uid: 'u1', name: 'Buyer A' };

function explain(source: string) {
  const reading = readSource(source);
  return { ex: explainBusinessRules(source, reading.ruleSet, buildProcessFacts(source)), reading };
}

const entriesOf = (choices: StateChoiceInput[]) =>
  Object.fromEntries(
    applyStateChoices([], choices, { account: ACCOUNT, confirmedAt: '2026-10-22T10:00:00.000Z', revision: 2 }).map((e) => [e.subject, e]),
  ) as Record<string, StateEntry>;

async function load(rel: string): Promise<Record<string, unknown>> {
  const out = path.join(ROOT, 'tmp', 'design-canvas-first', String(process.pid), `${path.basename(rel, '.tsx')}.cjs`);
  await build({
    entryPoints: [path.join(ROOT, rel)],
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
  return require(out);
}

const SAY = (text: string) => ({ text, engine: text, worded: false });

test.describe('1. which questions change the target', () => {
  test('the rule: an engine proposal other than Keep, or an answer that changes or drops the rule', () => {
    const { ex } = explain(PO);
    expect(ex.questions.length).toBeGreaterThanOrEqual(3);
    const lead = (q: (typeof ex.questions)[number]) => ex.rules.find((r) => r.id === q.ruleIds[0])!;
    const kept = ex.questions.filter((q) => q.ruleIds.every((id) => ex.rules.find((r) => r.id === id)?.proposal.kind === 'keep'));
    const moved = ex.questions.filter((q) => lead(q).proposal.kind !== 'keep');
    expect(moved.length, 'the PO demo has questions whose engine proposal changes the target').toBeGreaterThan(0);
    expect(kept.length, 'and questions the engine proposes to keep as coded').toBeGreaterThan(0);
    for (const q of moved) expect(changesTarget(q, ex, null)).toBe(true);
    for (const q of kept) {
      expect(changesTarget(q, ex, null)).toBe(false);
      expect(changesTarget(q, ex, 'yes')).toBe(false);
      expect(changesTarget(q, ex, 'unsure')).toBe(false);
      // What the business says changes it, whatever the engine proposed.
      expect(changesTarget(q, ex, 'change')).toBe(true);
      expect(changesTarget(q, ex, 'drop')).toBe(true);
    }
  });

  test('the groups: open questions only, the ones that change the target first, weightiest first, five at a time', () => {
    const { ex } = explain(PO);
    const groups = targetQuestionGroups(ex, {});
    expect(groups.changing.every((s) => changesTarget(s.question, ex, s.answer))).toBe(true);
    expect(groups.quiet.every((s) => !changesTarget(s.question, ex, s.answer))).toBe(true);
    expect(groups.changingOpen + groups.quietOpen).toBe(ex.questions.length);
    expect(groups.changing.length).toBeLessThanOrEqual(5);
    // The engine's order is kept inside each group.
    const order = ex.questions.map((q) => q.id);
    const idx = groups.changing.map((s) => order.indexOf(s.question.id));
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    // Answered questions leave both groups.
    const first = groups.changing[0].question;
    const after = targetQuestionGroups(ex, entriesOf(questionChoices(first, 'yes', '')));
    expect([...after.changing, ...after.quiet].some((s) => s.question.id === first.id)).toBe(false);
    expect(after.changingOpen + after.quietOpen).toBe(ex.questions.length - 1);
  });

  test('rendered: "N questions change the target" on top, "+ M without impact on the target" folded', async () => {
    const mod = await load('components/design/RuleQuestions.tsx');
    const { ex, reading } = explain(PO);
    const rules = editorRules(reading.ruleSet, plainWordingFor(PO, reading.skeleton));
    const groups = targetQuestionGroups(ex, {});
    const html = renderToStaticMarkup(
      React.createElement(mod.RuleQuestionsView as React.FC<Record<string, unknown>>, {
        explanation: ex, entries: {}, rules, owner: true, busy: false, error: null, recorded: false, onRecord: () => {}, say: SAY, registerHref: null,
      }),
    );
    expect(html).toContain(`data-questions-changing="${groups.changingOpen}"`);
    expect(html).toContain(`>${questionsChangeTarget(groups.changingOpen)}<`);
    expect(html).toContain(wt('questions.changingNote'));
    const quiet = html.slice(html.indexOf('data-questions-quiet='));
    expect(quiet).toContain(questionsWithoutImpact(groups.quietOpen));
    expect(quiet.slice(0, quiet.indexOf('data-question="'))).toContain('data-cc-disclosure="closed"');
    // The changing ones stand before the fold.
    expect(html.indexOf('data-questions-changing=')).toBeLessThan(html.indexOf('data-questions-quiet='));
  });

  test('the words', () => {
    expect(questionsChangeTarget(1)).toBe('1 question changes the target');
    expect(questionsChangeTarget(3)).toBe('3 questions change the target');
    expect(questionsWithoutImpact(4)).toBe('+ 4 without impact on the target');
  });
});

test.describe('2. the page', () => {
  test('ADR-130: the questions stand in the Business view, the target architecture in IT; still written only on a click', () => {
    const page = read(PAGE);
    // The answers are read once for every view, so they keep reaching the page.
    expect(page).toContain('const rules = useRuleQuestions({ project, projectId: projectId as string, onAnswers: setBusinessAnswers });');
    expect(read('components/design/DesignBusiness.tsx')).toContain('id="design-questions"');
    const it = read('components/design/DesignIt.tsx');
    expect(it).toContain('id="design-canvas"');
    expect(it).not.toMatch(/id="design-questions"|<AnswerRow\b|<AnswerField\b/);
    expect(page).not.toMatch(/data-design-skip-questions|CcSegmentedControl|skipQuestions/);
    // ADR-102 stands: nothing starts a generation by itself.
    expect(page).not.toMatch(/generateDesign(?:Ref\.current)?\([^)]*'open'\)/);
  });
});
