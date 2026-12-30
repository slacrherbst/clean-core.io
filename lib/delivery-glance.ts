/**
 * The first page of the delivery package (release 3.9.2): what is done, what is open, and what the reader still has to
 * test or decide — three short lists at the top of STATUS.md.
 *
 * It repeats no reading of its own. Every line comes from the capabilities, the decision, the rules, the tests and the
 * next steps the rest of STATUS.md is written from, so the first page can never say something else than the pages below.
 * It asks for nothing: there is no field to fill in.
 *
 * Pure: types only.
 */
import type { Capability, DeliveryFacts } from './delivery-package';

export interface Glance {
  done: string[];
  open: string[];
  yours: string[];
}

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** The first sentence of a step: the list names it, "Next steps" explains it. */
function firstSentence(text: string): string {
  const line = text.split('\n')[0].trim();
  const end = /[.:](?=\s+[A-Z`(])/.exec(line);
  return (end ? line.slice(0, end.index) : line).replace(/[.:]\s*$/, '');
}

export function readGlance(input: {
  facts: DeliveryFacts;
  capabilities: readonly Capability[];
  /** The generation's blockers, when units fail. */
  blockers: number;
  openDecisions: readonly string[];
  /** "Next steps" without the blockers' step. */
  steps: readonly string[];
}): Glance {
  const { facts, capabilities } = input;
  const done: string[] = [];
  const open: string[] = [];

  if (facts.run.id && facts.source.matchesSignedRun) done.push('The program is analysed and the analysis is signed.');
  else if (facts.run.id) open.push('The source on the project is no longer the one the signed analysis read.');
  else open.push('There is no signed analysis of this source.');

  if (facts.decision.state === 'confirmed') done.push('The target is decided and confirmed.');

  if (facts.rules.state === 'read') {
    const k = facts.rules.counts;
    const undecided = k.undecided + k.clarify;
    const total = k.keep + k.change + k.drop + undecided;
    if (total > 0) {
      if (undecided < total) done.push(`${count(total - undecided, 'business rule')} of ${total} decided.`);
      if (undecided > 0) open.push(`${count(undecided, 'business rule')} of ${total} without a decision.`);
    }
  }

  for (const c of capabilities) {
    if (c.status === 'implemented') done.push(`${c.label}: written.`);
    else if (c.status === 'to-check') open.push(`${c.label}: complete here, to be checked in your environment.`);
    else if (c.status === 'missing') open.push(`${c.label}: not in this package.`);
    else if (c.status === 'proposed') open.push(`${c.label}: proposed, not running.`);
    else if (c.status === 'stub') open.push(`${c.label}: a sketch.`);
    else open.push(`${c.label}: generated, not finished.`);
  }
  if (input.blockers > 0) open.push(`${count(input.blockers, 'part')} of the generated code ${input.blockers === 1 ? 'does' : 'do'} not pass the checks yet.`);
  if (input.openDecisions.length > 0) open.push(`${count(input.openDecisions.length, 'effect')} of the original ${input.openDecisions.length === 1 ? 'has' : 'have'} no released SAP interface we know of.`);
  if (facts.tests.status === 'passed') done.push('The tests passed against mocks, not against an SAP system.');

  return { done, open, yours: input.steps.map((s) => `${firstSentence(s)}.`) };
}

/** The three lists as Markdown. */
export function glanceLines(glance: Glance): string[] {
  const block = (title: string, items: readonly string[], none: string): string[] => [
    `**${title}**`, '', ...(items.length ? items.map((i) => `- ${i}`) : [`- ${none}`]), '',
  ];
  return [
    '## At a glance', '',
    ...block('Done', glance.done, 'Nothing is recorded as done yet.'),
    ...block('Open', glance.open, 'Nothing we know of.'),
    ...block('For you to test or decide', glance.yours, 'Nothing beyond the approval for production.'),
    ...(glance.yours.length ? ['Each point is explained under "Next steps".', ''] : []),
  ];
}
