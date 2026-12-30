import { useCallback, useEffect, useMemo, useState } from 'react';
import { BUSINESS_RULES_ID, useIsOwner } from '@/components/workspace/BusinessRulesEditor';
import { useCustomerTexts } from '@/hooks/useCustomerTexts';
import { useModelAvailability } from '@/hooks/useModelAvailability';
import { usePlainWording } from '@/hooks/usePlainWording';
import { useProcessStates } from '@/hooks/useProcessStates';
import { buildProcessFactsFor } from '@/lib/abap/process-facts';
import { explainBusinessRules, type RuleSetExplanation } from '@/lib/abap/business-rule-set-explain';
import { wordingEngine } from '@/lib/abap/plain-language';
import { plainWordingFor } from '@/lib/business-card';
import { ANSWERS_READING, NO_BUSINESS_QUESTIONS, businessAnswersOf, type BusinessAnswersReading } from '@/lib/design-business-answers';
import type { SourceReading } from '@/lib/first-look';
import { plainModelEnabled, rulePlainSentences, type PlainRange, type PlainWordingRecord, type WordedSentence } from '@/lib/plain-wording';
import type { StateChoiceInput, StateEntry } from '@/lib/process-states';
import { recordRuleChoices } from '@/lib/rule-record-client';
import { editorRules, ruleEntries, type EditorRule } from '@/lib/rules-editor';
import { engineVersionOfProject } from '@/lib/run-engine-version';
import type { Project } from '@/lib/types';
import { rulesReadRefusal } from '@/lib/workspace-messages';

export interface RuleQuestionsState {
  /** `none`: no source, or a source without a rule. */
  state: 'reading' | 'ready' | 'none' | 'failed';
  explanation: RuleSetExplanation | null;
  entries: Readonly<Record<string, StateEntry>>;
  rules: EditorRule[];
  owner: boolean;
  busy: boolean;
  error: string | null;
  /** The last answer was stored on this visit. */
  recorded: boolean;
  onRecord: (choices: StateChoiceInput[]) => void;
  say: (text: string, anchor: PlainRange | null) => WordedSentence;
  /** Set when the rewording waits for the owner's click. */
  askNow: (() => void) | null;
  registerHref: string;
}

/**
 * The business rules of a project with the answers on record, and the way to store one: read by Design's Business
 * view and by the Decide page. What is answered is told through `onAnswers`; the page gates the solution design with it.
 */
export function useRuleQuestions({ project, projectId, reading: given, plainWording, onAnswers }: { project: Project | null; projectId: string; reading?: SourceReading | null; plainWording?: PlainWordingRecord | null; onAnswers?: (reading: BusinessAnswersReading) => void }): RuleQuestionsState {
  const source = typeof project?.legacyCode === 'string' ? project.legacyCode : '';
  // The rules and their explanation are read for the engine of the project's signed run (3.0.20).
  const engineVersion = engineVersionOfProject(project);
  const owner = useIsOwner(project);
  // What was read, and of which source and engine: another source starts without the reading before it.
  const readKey = `${engineVersion ?? ''}\u0000${source}`;
  const [read, setRead] = useState<{ key: string; reading: SourceReading | null } | null>(null);
  useEffect(() => {
    if (given !== undefined || !source.trim()) return;
    let cancelled = false;
    import('@/lib/first-look')
      .then((m) => (cancelled ? null : m.readSource(source, engineVersion)))
      .catch(() => null)
      .then((reading) => {
        if (!cancelled) setRead({ key: readKey, reading });
      });
    return () => {
      cancelled = true;
    };
  }, [given, source, engineVersion, readKey]);
  const own = read !== null && read.key === readKey ? read : null;
  const readFailed = own !== null && own.reading === null;
  const reading = given ?? own?.reading ?? null;
  const { outcome, reload } = useProcessStates(projectId, source.trim().length > 0);
  const view = outcome?.ok ? outcome.view : null;
  const entries = useMemo(() => ruleEntries(view), [view]);
  // 3.1.0 (H5b): the project's customer texts — a question that says one is marked.
  const customerTexts = useCustomerTexts(projectId);
  const explanation = useMemo(() => {
    if (!reading || !source) return null;
    try {
      return explainBusinessRules(source, reading.ruleSet, buildProcessFactsFor(source, engineVersion), engineVersion, customerTexts);
    } catch {
      return null;
    }
  }, [reading, source, engineVersion, customerTexts]);
  const rules = useMemo(() => (reading ? editorRules(reading.ruleSet, plainWordingFor(source, reading.skeleton, wordingEngine(engineVersion))) : []), [reading, source, engineVersion]);
  const availability = useModelAvailability();
  const sentences = useMemo(() => (explanation ? rulePlainSentences(explanation) : null), [explanation]);
  const wording = usePlainWording({
    projectId,
    scope: 'rules',
    source,
    sentences,
    owner,
    active: explanation !== null,
    modelEnabled: plainModelEnabled(availability),
    autoAllowed: availability.autoSteps,
    initial: plainWording ?? null,
  });
  // What the page hears: still reading, no question at all, or every question with its answer.
  const answersReading = useMemo<BusinessAnswersReading>(() => {
    if (!project) return ANSWERS_READING;
    if (!source.trim() || readFailed) return NO_BUSINESS_QUESTIONS;
    if (!reading) return ANSWERS_READING;
    if (reading.ruleSet.rules.length === 0 || !explanation) return NO_BUSINESS_QUESTIONS;
    if (explanation.questions.length === 0) return NO_BUSINESS_QUESTIONS;
    if (outcome === null) return ANSWERS_READING;
    return businessAnswersOf(explanation, entries);
  }, [project, source, readFailed, reading, explanation, outcome, entries]);
  useEffect(() => {
    onAnswers?.(answersReading);
  }, [onAnswers, answersReading]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recorded, setRecorded] = useState(false);
  const onRecord = useCallback(
    (choices: StateChoiceInput[]) => {
      if (choices.length === 0) return;
      setBusy(true);
      setError(null);
      setRecorded(false);
      void recordRuleChoices({ projectId, view, outcome, choices })
        .then((result) => {
          if (result.ok) setRecorded(true);
          else {
            setError(result.text);
            if (result.moved) void reload();
          }
        })
        .catch(() => setError(rulesReadRefusal('unreachable')))
        .finally(() => setBusy(false));
    },
    [projectId, view, outcome, reload],
  );

  const none = !source.trim() || (reading !== null && reading.ruleSet.rules.length === 0);
  return {
    state: !project ? 'reading' : none ? 'none' : readFailed || (reading !== null && !explanation) ? 'failed' : !reading ? 'reading' : 'ready',
    explanation,
    entries,
    rules,
    owner,
    busy,
    error,
    recorded,
    onRecord,
    say: wording.say,
    askNow: wording.askNow,
    registerHref: `/project/${encodeURIComponent(projectId)}?view=it#${BUSINESS_RULES_ID}`,
  };
}
