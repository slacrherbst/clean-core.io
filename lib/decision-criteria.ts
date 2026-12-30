/**
 * What the code says for and against each of the four options (engine 6b, 3.9.4), in place of one option "the evidence
 * points to". Engine 6 proposed a rebuild as soon as SAP named a single successor, for 221 of 320 learning programs.
 * A successor says that a rebuild is possible, not that it is the better way, so nothing here names a first option:
 *
 *   Keep      against: it writes to SAP tables, fills in SAP screens, uses native SQL or changes SAP code. For: none of
 *             that was found. Not known: it writes to a table whose name is only set at run time.
 *   Rebuild   for: what stands in the way is how it is built. Against: only reads and calls have to be adapted.
 *   Standard  against: it hooks into an SAP function already, or keeps its own data. Not known: everything else. A
 *             function our library names is a reason to look, never "the standard fits".
 *   Retire    only usage figures speak for or against it, and a measured zero is not "can be retired".
 *
 * Pure and small, so a client component can use it. The findings route sends the criteria of the code
 * (`codeCriteria`); usage, fit and contract are added where the options are shown (`lib/decision-option-signals.ts`).
 * A view: never stored, never signed.
 */
import type { StandardAnswer } from './abap/standard-answer';
import { engineReads394Apply } from './abap/engine-reads-394-gate';
import type { DecisionOption } from './decision-options';

export type CriterionSide = 'for' | 'against' | 'unknown';
export type CriterionKey =
  | 'hard' | 'no-hard' | 'open-write' | 'blocking' | 'fit-unread'
  | 'built-form' | 'adapt' | 'contract' | 'successors'
  | 'hook' | 'own-data' | 'standard-known' | 'standard-none'
  | 'usage-none' | 'usage-zero' | 'usage-runs' | 'usage-short'
  | 'code-unread';

export interface OptionCriterion {
  option: DecisionOption;
  side: CriterionSide;
  key: CriterionKey;
  /** One plain sentence without its full stop. */
  title: string;
  /** What it means, one or two sentences. */
  text?: string;
  lines: Array<[number, number]>;
}

/** What of a finding is read here. */
export interface CriteriaFinding {
  kind: string;
  title: string;
  objectName?: string | null;
  lineStart: number;
  lineEnd?: number | null;
  notReached?: true;
}

export interface CodeCriteriaSource {
  findings: readonly CriteriaFinding[];
  standard: Pick<StandardAnswer, 'matches'> | null;
  /** The text of the program, for the two signs no finding carries. */
  source: string;
}

/** What stands in the way of keeping a program as it is, by finding. */
const HARD: Readonly<Record<string, string>> = {
  'standard-table-write': 'writes directly to SAP tables',
  bdc: 'fills in SAP screens by itself',
  'batch-input': 'fills in SAP screens by itself',
  'native-sql': 'uses native SQL',
  modification: 'changes SAP code',
};
const SESSION = /\bBDC_(?:INSERT|OPEN_GROUP)\b/i;
const USER_EXIT = /^\s*FORM\s+userexit_\w+/i;
const OPEN_WRITE = /^\s*(?:UPDATE|MODIFY|INSERT(?:\s+INTO)?|DELETE\s+FROM)\s+\(/i;

const listOf = (xs: readonly string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

function linesOf(rows: readonly CriteriaFinding[], limit = 8): Array<[number, number]> {
  const seen = new Map<number, [number, number]>();
  for (const r of rows) if (!seen.has(r.lineStart)) seen.set(r.lineStart, [r.lineStart, r.lineEnd ?? r.lineStart]);
  return [...seen.values()].sort((a, b) => a[0] - b[0]).slice(0, limit);
}

function rowsOf(source: string, sign: RegExp): Array<[number, number]> {
  return source.split(/\r?\n/).flatMap((text, i): Array<[number, number]> => (sign.test(text) ? [[i + 1, i + 1]] : [])).slice(0, 8);
}

/** The criteria that follow from the code alone. */
export function codeCriteria({ findings, standard, source }: CodeCriteriaSource): OptionCriterion[] {
  const out: OptionCriterion[] = [];
  const put = (option: DecisionOption, side: CriterionSide, key: CriterionKey, title: string, text?: string, lines: Array<[number, number]> = []) =>
    out.push({ option, side, key, title, ...(text ? { text } : {}), lines });
  const reached = findings.filter((f) => !f.notReached);
  const of = (...kinds: string[]) => reached.filter((f) => kinds.includes(f.kind));

  const found = [...of(...Object.keys(HARD)), ...of('classic-api').filter((f) => SESSION.test(f.title))];
  const hard = [...new Set(found.map((f) => HARD[f.kind] ?? HARD.bdc))];
  const exits = rowsOf(source, USER_EXIT);
  if (exits.length > 0) hard.push('sits in the user exits of SAP code');
  const openWrites = rowsOf(source, OPEN_WRITE);

  if (hard.length > 0) {
    const lines = [...linesOf(found), ...exits].sort((a, b) => a[0] - b[0]).slice(0, 8);
    put('keep', 'against', 'hard', `It ${listOf(hard)}`, 'It can break with an SAP upgrade.', lines);
    put('rebuild', 'for', 'built-form', 'What stands in the way is how it is built, not what it does', 'The same work can be done through interfaces SAP supports.', lines);
  } else if (openWrites.length > 0) {
    put('keep', 'unknown', 'open-write', 'Whether it writes to SAP tables', 'It writes to a table whose name is only set when the program runs.', openWrites);
  } else {
    put('keep', 'for', 'no-hard', 'No direct write to an SAP table and no filled-in SAP screen was found');
    const reads = of('standard-table-read', 'unreleased-api', 'unreleased-class', 'classic-api', 'rfc-call');
    put(
      'rebuild',
      'against',
      'adapt',
      reads.length > 0 ? 'Only reads and calls have to be adapted' : 'Nothing found needs another form',
      reads.length > 0 ? 'That can be done step by step in the program as it is.' : undefined,
      linesOf(reads),
    );
  }

  const known = standard?.matches ?? [];
  if (known.length > 0) {
    put(
      'standard',
      'unknown',
      'standard-known',
      `Whether an SAP function that looks like this work does it well enough: ${listOf(known.slice(0, 3).map((m) => m.name))}`,
      'The code shows a likeness, not a fit. Nothing was checked in your system.',
    );
  } else {
    put('standard', 'unknown', 'standard-none', 'Whether SAP standard does this work', 'Our library names no function for it. That does not mean that SAP has none.');
  }
  const hooks = of('hook-implementation');
  if (hooks.length > 0 || exits.length > 0)
    put('standard', 'against', 'hook', 'The SAP function is in use already', 'This code adds own rules to it.', hooks.length > 0 ? linesOf(hooks) : exits);
  const own = of('custom-table-write');
  if (own.length > 0) put('standard', 'against', 'own-data', 'It keeps its own data in own tables', 'SAP standard does not fill them.', linesOf(own));
  return out;
}

/**
 * The criteria the options of one run are shown with: `undefined` for a run of an engine before 3.9.4, which keeps its
 * reading, and `null` while its findings are not read.
 */
export function criteriaOfRun(
  engineVersion: string | null | undefined,
  findings: { optionCriteria?: readonly OptionCriterion[] } | null | undefined,
): readonly OptionCriterion[] | null | undefined {
  return engineReads394Apply(engineVersion) ? (findings?.optionCriteria ?? null) : undefined;
}

/** The criteria of one option in one paragraph, for a card, a table cell and the printed page. */
export function criteriaSentence(criteria: readonly OptionCriterion[]): string {
  const part = (side: CriterionSide, word: string) => {
    const items = criteria.filter((c) => c.side === side).map((c) => c.title.replace(/\.$/, ''));
    return items.length > 0 ? `${word}: ${items.join('; ')}.` : '';
  };
  return [part('for', 'For'), part('against', 'Against'), part('unknown', 'Not known')].filter(Boolean).join(' ');
}
