/**
 * What the demo's Analyze stands on (3.9.3): the reading a project gets in its three views, on the example the engine
 * read. The same functions as behind a project's page (`AnalyzeBusiness`, `AnalyzeIt`, `AnalyzeManagement`), run once on
 * the server over the example file. Nothing here is a run, a signature or a decision, and no model is asked.
 *
 * Server-only: reads the file and reaches the catalog.
 */
import type { CloudReadinessGrade } from '@/lib/abap/abcd-classification';
import { STANDARD_ANSWER_LIMIT } from '@/lib/abap/standard-answer';
import { changeRisks, mainSequence } from '@/lib/analyze-it';
import { buildItView, itGlance } from '@/lib/analyze-it-view';
import { managementLevelMix, managementRisks } from '@/lib/analyze-management';
import { consequencesOf, distanceOf, neededAnswers, purposeOf, stakesOf, standardRowsOf } from '@/lib/analyze-management-view';
import { readBusinessView } from '@/lib/analyze-business-view';
import { proposeEffort, proposeMaintenanceBaseline } from '@/lib/cost-assumptions';
import { initialCostAssumptions } from '@/lib/cost-options';
import { costBasisOf } from '@/lib/decide';
import { weighsOnly } from '@/lib/decide-view';
import { OPTION_SIGNAL_WORDS } from '@/lib/decision-option-signals';
import { demoDecideFacts } from '@/lib/demo-decide';
import { DEMO_SUBJECT } from '@/lib/demo-marks';
import { buildDemoWorkspace } from '@/lib/demo-workspace';
import { catalogLookupTargetOf } from '@/lib/assessment-target';
import { buildClassModel } from '@/lib/abap/class-model-resolver';
import { itObjects } from '@/lib/it-objects';
import { openQuestions } from '@/lib/open-questions';
import { coverageReading, missingParts, riskReading, statementsRead } from '@/lib/run-readings';
import { scoreHeroModel } from '@/lib/score-hero';
import { scoreRuleFor } from '@/lib/score-rule';
import { shortRoute } from '@/components/analyze/analysis-answer';
import { standardTouch } from '@/lib/standard-touch';
import { APP_VERSION } from '@/lib/version';
import { notDetermined } from '@/lib/workspace-model';

export type DemoAnalyzeData = ReturnType<typeof buildDemoAnalyze>;

export function buildDemoAnalyze() {
  const data = buildDemoWorkspace();
  const { demo, source, project, itFindings, processMap } = data;
  const a = demo.analyze;
  const score = a.cleanCoreScore;
  // The parse itself stays on the server: the page needs its result only.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { reading: _parse, ...reading } = readBusinessView({ source, engineVersion: APP_VERSION });

  // ── IT ──
  const missing = missingParts(buildClassModel([{ file: demo.sourceFile, content: source }]).missing, a.coverage);
  const gaps = (a.coverage && !a.coverage.complete ? a.coverage.gaps : []).map((g) => ({ label: g.label, count: g.count, firstLine: g.firstLine }));
  const objects = itObjects({ inventory: project.codeInventory, coupling: project.dataCoupling, uses: itFindings.uses, findings: itFindings.rows, code: source });
  const model = scoreHeroModel(a.scoreBreakdown, a.findings, gaps, scoreRuleFor(demo.deployment, APP_VERSION));
  const risk = riskReading(a.findings, APP_VERSION);
  const coverage = coverageReading({ gaps, points: a.scoreBreakdown.unassessedPoints, statements: statementsRead(source, APP_VERSION), missing });
  const it = {
    view: buildItView({ source, engineVersion: APP_VERSION, score, breakdown: a.scoreBreakdown, findings: a.findings, gaps, missingParts: missing, edition: demo.deployment, objects }),
    glance: itGlance({ score, risk, coverage, route: shortRoute(demo.design.recommendedRoute), chosen: false }),
    sequence: mainSequence(_parse.skeleton),
    risks: changeRisks({ model, missingObjects: missing.length, notAssessedPlaces: gaps.reduce((n, g) => n + Math.max(0, g.count), 0) }),
    model,
    gaps,
    missing,
    objects,
    touch: standardTouch(itFindings),
    ddicTypes: itFindings.ddicTypes ?? [],
  };

  // ── Management ──
  const facts = demoDecideFacts(data);
  const risks = managementRisks(itFindings.rows);
  const questions = openQuestions({ open: notDetermined(project), project, rules: null, catalog: null });
  const standard = itFindings.standard ?? null;
  const { purpose, settles } = purposeOf({ ...reading, reading: _parse });
  const full = { ...reading, reading: _parse };
  const loc = demo.economics.loc;
  const standardRows = standardRowsOf(standard, full);
  const management = {
    purpose,
    settles,
    stakes: stakesOf({ reading: full, risks, usageKnown: false }),
    standard: { rows: standardRows, sentence: standard?.sentence ?? null, limit: standard ? STANDARD_ANSWER_LIMIT : null },
    cost: costBasisOf({ stored: null, seed: initialCostAssumptions(), proposals: { effort: proposeEffort(loc), baseline: proposeMaintenanceBaseline(loc, score) } }),
    options: facts.cards.map((c) => ({ option: c.option, label: c.label, meaning: c.meaning, signal: OPTION_SIGNAL_WORDS[c.signal], reason: c.reason, indicated: c.option === facts.indicated, chosen: false })),
    weighs: weighsOnly(facts),
    consequences: consequencesOf({ findings: itFindings.rows, reading: full }),
    risks,
    distance: distanceOf(score, null),
    levels: managementLevelMix(itFindings.rows),
    needs: neededAnswers({ standard: standardRows.length, usageKnown: false, groups: questions.groups, reading: full, decided: false }),
    stillOpen: questions.groups.filter((g) => g.end === 'open' && g.owner === 'IT' && g.action !== 'add-usage').map((g) => ({ key: g.action, title: g.title, count: g.count })),
  };

  return {
    /** What the reader calls the program, and the name it carries in the system. */
    title: DEMO_SUBJECT,
    projectName: demo.title,
    fileName: demo.sourceFile,
    source,
    rail: demo.rail,
    deployment: demo.deployment,
    catalogTarget: catalogLookupTargetOf(project),
    catalogVersion: demo.catalogVersion,
    lines: demo.totalLines,
    score,
    breakdown: a.scoreBreakdown,
    findings: a.findings,
    levels: a.levels as Record<string, CloudReadinessGrade>,
    steps: a.processSteps,
    notes: a.notes,
    coverage: a.coverage,
    design: { route: demo.design.recommendedRoute, targetArtifact: demo.design.targetArtifact, confidence: demo.design.confidenceScore, rationale: demo.design.rationale, assumptions: demo.design.assumptions },
    questions,
    processMap,
    reading,
    it,
    management,
  };
}
