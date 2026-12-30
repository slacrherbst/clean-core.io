import demoRelease from '@/lib/demo-release.json';
import { getObjectDimensions } from '@/lib/abap/catalog-service';

/**
 * What the landing page (roadmap row 3.5.0, item 7) reads from the engine, so
 * nothing on it is typed that the engine could say.
 *
 * Server only: reads the example file.
 */

/**
 * The figures of the demo program as the release regenerated them
 * (`lib/demo-release.json`, held by `tests/demo-release-guard.spec.ts`).
 */
export const DEMO_FIGURES = demoRelease.figures;

/**
 * The business sentence for each rule the hero names (`pickHeroRules`, held by
 * `tests/landing-hero-rules.spec.ts`), keyed by the condition as the code
 * writes it. The page shows the condition and its line beside the sentence;
 * a rule the engine picks that has no sentence here falls back to the
 * engine's plain phrase.
 */
export const RULE_SENTENCES: Record<string, { text: string; effect: string }> = {
  'lv_dev_pct > 5': { text: 'A price more than 5 % above the agreed price holds the requisition for a buyer.', effect: 'changes the outcome' },
  "gs_eban-werks = '1000'": { text: 'Requisitions for plant 1000 skip the limit check.', effect: 'hard-coded in the program' },
  "gv_emergency = abap_true AND gv_amount <= '50000.00'": { text: 'Emergencies up to 50,000.00 are approved by the department head.', effect: 'decides who approves' },
};

/**
 * The SAP objects of the demo on the A–D ladder, each with the line that uses
 * it. Levels are read from the catalog at render time; the own write to an SAP
 * table is level D by the level concept's own words (writes to SAP tables).
 */
export function demoLadder(): Array<{ level: 'A' | 'B' | 'C' | 'D'; objects: Array<{ label: string; code: string; line: number; source: 'catalog' | 'code' }> }> {
  const graded = [
    { label: '', code: 'BAPI_PO_CREATE1', line: 475 },
    { label: 'Batch input into', code: 'ME21N', line: 515 },
  ].map((o) => ({ ...o, level: getObjectDimensions(o.code).graded.grade, source: 'catalog' as const }));
  const own = { label: 'Direct write to SAP table', code: 'EBAN', line: 240, level: 'D', source: 'code' as const };
  return (['A', 'B', 'C', 'D'] as const).map((level) => ({
    level,
    objects: [...graded, own].filter((o) => o.level === level).map(({ label, code, line, source }) => ({ label, code, line, source })),
  }));
}
