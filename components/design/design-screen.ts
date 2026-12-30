import type { ReactNode } from 'react';
import type { ArchitectureContract } from '@/lib/architecture-contract';
import type { StoredRouteSource } from '@/lib/design-recommendation';
import type { DesignReading } from '@/lib/design-reading';
import type { ManagementMoney, DesignWay } from '@/lib/design-view';
import type { DesignDecision } from '@/lib/design-views';
import type { RuleSetExplanation } from '@/lib/abap/business-rule-set-explain';
import type { SpecCardState } from '@/lib/requirements-spec';
import type { EditorRule } from '@/lib/rules-editor';
import type { StateChoiceInput, StateEntry } from '@/lib/process-states';
import type { WordedSentence } from '@/lib/plain-wording';
import type { WorkspaceView } from '@/lib/workspace-model';

/** The rules of the program with the answers on record, as Design's Business view asks them. */
export interface DesignRules {
  state: 'reading' | 'ready' | 'none' | 'failed';
  explanation: RuleSetExplanation | null;
  entries: Readonly<Record<string, StateEntry>>;
  /** The rules with their code, for "More about this rule". */
  rules: readonly EditorRule[];
  /** False for an invited reader: the answers are shown, nothing can be picked. */
  owner: boolean;
  busy: boolean;
  error: string | null;
  onRecord: (choices: StateChoiceInput[]) => void;
  /** A sentence as a model reworded it, where one did; the engine's otherwise. */
  say: (text: string, anchor: { lineStart: number; lineEnd: number } | null) => WordedSentence;
  /** Offers the rewording, where the account asks for it (`AskOnClick`). */
  ask?: ReactNode;
  /** The rule register of Analyze, or null where there is none. */
  registerHref: string | null;
  /** What happens with an answer, in one sentence ("In the demo your answers stay in this tab."). */
  note?: string;
}

/** Everything the three views of Design are drawn from. No Firestore, no account, no API: two pages fill it. */
export interface DesignScreen {
  /** The program's business name, or its technical one. */
  name: string;
  reading: DesignReading | null;
  /** Why there is no reading: still being read, or the reason in words. */
  readingState: 'reading' | 'ready' | { reason: string };
  contract: ArchitectureContract | null;
  /** A route stored on the project or its run that differs from the contract's, named as what it is. */
  routeNote?: { source: StoredRouteSource; text: string } | null;
  /** The target system in words: "SAP Cloud ERP Private, assumed". */
  target: string;
  decision: DesignDecision;
  /** The design left what Economics priced. */
  outside: boolean;
  money: ManagementMoney;
  rules: DesignRules;
  hrefs: {
    decide: string;
    economics: string;
    build: string;
    requirements: string;
    view: (view: WorkspaceView, hash?: string) => string;
  };
  /** The state of the requirements workspace in words, and why it cannot be opened right now. */
  requirements: { kind: SpecCardState['kind']; state: string; wait: string | null };
  /** The design document: the document, or where it is written. Always one block, never left out. */
  document: { note: string; open: boolean; content: ReactNode; actions?: ReactNode; /** Where the design is written, while it is not and the reader may write it. */ writeHref?: string | null };
  /** Further technical folds: why this route, classic concepts and their successors. */
  folds: ReadonlyArray<{ key: string; title: string; note?: string; content: ReactNode }>;
  /** Management: what the owner can do with the target on record. */
  targetAction?: ReactNode;
  /** A rebuild is decided, and the design on record is from before 3.0 and names no target. */
  olderForm?: boolean;
  /** The decision is still open: it is the next step before the new code, or what an invited reader waits for. */
  decideFirst?: { text: string; label: string } | null;
  /** The reader may not decide: said in place of the button. */
  readerNote?: string | null;
}

export interface DesignViewContext {
  screen: DesignScreen;
  way: DesignWay;
  setWay: (way: DesignWay) => void;
}
