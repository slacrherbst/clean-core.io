/**
 * The action plan at the end of Economics, as data: the steps a language model wrote with the analysis, or the page's
 * general advice, which is the same for every program and says so. Read through the one shared reader, which masks every
 * amount (`lib/money-honesty.ts`): nothing in it prices anything.
 */
import { modelActionPlan } from './action-plan';
import { readStoredAnalysis } from './money-honesty';
import type { AnalysisData } from './types';

export interface EconomicsPlan {
  origin: 'model' | 'generic';
  steps: string[];
  /** The model's own estimates, where it gave them. */
  assetScore: number | null;
  debtLevel: string | null;
  drivers: string[];
}

const GENERAL_ADVICE = [
  'Check each function against SAP standard in your own workshop before anything is rebuilt.',
  'Retire old workarounds only after that check, with a look at the data and the agreement of the department.',
  'Rebuild what is truly your own as an extension that survives SAP upgrades.',
];

export function economicsPlanOf(analysis: unknown): EconomicsPlan {
  const value = analysis ? readStoredAnalysis<AnalysisData>(analysis)?.businessValueAnalysis : null;
  const steps = value ? modelActionPlan(value.plainEnglishActionPlan) : null;
  return {
    origin: steps ? 'model' : 'generic',
    steps: (steps ?? GENERAL_ADVICE).map((s) => s.replace(/^\d+\.\s*/, '')),
    assetScore: value?.legacyAssetScore ?? null,
    debtLevel: value?.technicalDebtLevel ?? null,
    drivers: Array.isArray(value?.valueDrivers) ? value.valueDrivers.filter((d): d is string => typeof d === 'string') : [],
  };
}
