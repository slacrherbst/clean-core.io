import type { TalkingPoint } from './types';

/**
 * What a reader should meet first.
 *
 * First comes what can go wrong with goods, money or stored records; then the rules of the business that may surprise;
 * after them the remarks that are true of many programs; and at the very end one sentence, at most, on how the program
 * reports. Inside a group the weight of the point decides, then the source.
 */
const HARM = new Set([
  'stored-before-the-step', 'saved-inside-the-call', 'rollback-takes-earlier-work', 'file-before-booking', 'closed-before-entered', 'marked-done-although-failed', 'saved-before-next-step',
  'group-in-pieces', 'test-run-leaves-traces', 'problems-never-shown', 'error-became-note', 'never-saved', 'step-never-runs', 'step-caught-before', 'part-switched-off', 'past-the-standard',
  'permission-for-a-part', 'lock-kept', 'message-never-appears', 'input-deleted-first', 'previous-record-used-again', 'value-of-previous-record', 'value-carried-over', 'failure-counts-as-zero',
  'total-over-currencies', 'unit-not-converted', 'last-record-for-all', 'second-person-by-last-change', 'setting-switches-checks-off', 'listed-without-answer',
]);
const REMARK = new Set([
  'fixed-recipient', 'left-out-without-a-note', 'recognised-by-number-part', 'stock-of-all-locations', 'only-normal-documents', 'calendar-days-counted',
  'fixed-organization', 'result-never-checked', 'step-is-empty', 'step-does-nothing', 'only-one-unit-converted',
]);

/** How the program reports in general: true of many programs, and one such sentence is enough. */
const HABIT = new Set(['only-a-warning', 'first-problem-only']);

const group = (p: TalkingPoint): number => (HARM.has(p.kind) ? 0 : HABIT.has(p.kind) ? 3 : REMARK.has(p.kind) ? 2 : 1);

/** Kinds that look at the same thing from two sides. Two points of one family on the same lines say the same twice. */
const FAMILIES: readonly (readonly string[])[] = [
  ['previous-record-used-again', 'value-of-previous-record', 'value-carried-over'],
  ['ends-before-the-checks', 'check-skipped-when-missing', 'left-out-without-a-note', 'missing-value-is-zero', 'first-problem-only'],
  ['default-when-not-found', 'missing-value-replaced'],
  ['file-before-marked', 'file-before-booking'],
  ['listed-without-answer', 'value-carried-over', 'kind-without-treatment'],
  ['valid-today-not-then', 'only-open-ended'],
  ['only-one-direction-checked', 'left-out-without-a-note'],
  ['checks-left-out', 'named-person'],
  ['step-does-nothing', 'step-is-empty'],
];

function sameThing(a: TalkingPoint, b: TalkingPoint): boolean {
  const family = FAMILIES.findIndex((f) => f.includes(a.kind) && f.includes(b.kind));
  if (family < 0) return false;
  if (a.lineStart === b.lineStart || (a.kind !== b.kind && (a.proof.includes(b.lineStart) || b.proof.includes(a.lineStart)))) return true;
  // The same left-over value: the lines that prove one point prove the other.
  return family === 0 && a.proof.filter((x) => b.proof.includes(x)).length >= Math.min(2, a.proof.length, b.proof.length);
}

/** The points in the order of what matters, without a second one that says the same. */
export function inOrder(points: readonly TalkingPoint[]): TalkingPoint[] {
  const sorted = [...points].sort((a, b) => group(a) - group(b) || b.weight - a.weight || a.lineStart - b.lineStart);
  const once = sorted.filter((p, i) => !sorted.slice(0, i).some((q) => sameThing(p, q)));
  const habit = once.find((p) => HABIT.has(p.kind));
  return once.filter((p) => !HABIT.has(p.kind) || p === habit);
}
