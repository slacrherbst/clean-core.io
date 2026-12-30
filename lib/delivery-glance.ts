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
import type { Capability, DeliveryFacts, PackageStatus } from './delivery-package';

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

/** A label inside a sentence: "User interface" → "user interface", "HTTP service" as it is. */
const inSentence = (label: string): string => (/^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label);

/** What is open of the parts of the package, one line per state. */
const OPEN_PARTS: ReadonlyArray<[PackageStatus, string]> = [
  ['to-check', 'Complete here, to be checked in your environment'],
  ['open', 'Generated, not finished'],
  ['stub', 'Only a sketch'],
  ['proposed', 'Proposed, not running'],
  ['missing', 'Not in this package'],
];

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
  const parts = (status: PackageStatus): string => capabilities.filter((c) => c.status === status).map((c) => inSentence(c.label)).join(', ');

  if (facts.run.id && facts.source.matchesSignedRun) done.push('The program is analysed and the analysis is signed.');
  else if (facts.run.id) {
    // Without a digest nothing shows a change, only that the two cannot be compared.
    open.push(facts.source.sha256 ? 'The program was changed after the signed analysis.' : 'The program could not be compared with the signed analysis.');
  }
  else open.push('There is no signed analysis of this program.');

  if (facts.decision.state === 'confirmed') done.push('The target is decided and confirmed.');
  else if (facts.decision.state === 'confirmed-earlier-run') open.push('The target was confirmed for an earlier analysis, not for this one.');
  else open.push('The target is not decided yet.');

  if (facts.rules.state === 'read') {
    const k = facts.rules.counts;
    const undecided = k.undecided + k.clarify;
    const total = k.keep + k.change + k.drop + undecided;
    const of = (n: number, words: string): string => `${n} of ${count(total, 'business rule')} ${n === 1 ? 'is' : 'are'} ${words}.`;
    if (undecided < total) done.push(of(total - undecided, 'decided'));
    if (undecided > 0) open.push(of(undecided, 'not decided yet'));
  }

  // "Implemented" is a statement about the files, never about a run (`PACKAGE_STATUS_LEGEND`).
  const written = parts('implemented');
  if (written) done.push(`In the package, not run in an SAP system by Clean-Core.io: ${written}.`);
  for (const [status, words] of OPEN_PARTS) {
    const names = parts(status);
    if (names) open.push(`${words}: ${names}.`);
  }
  if (input.blockers > 0) open.push(`${count(input.blockers, 'part')} of the generated code ${input.blockers === 1 ? 'is' : 'are'} missing or ${input.blockers === 1 ? 'fails' : 'fail'} the checks.`);
  if (input.openDecisions.length > 0) open.push(`For ${count(input.openDecisions.length, 'thing')} the program does, we know no released SAP interface.`);

  const t = facts.tests;
  const mocks = t.detail.some((d) => d.includes('against mocks'));
  if (t.status === 'passed') done.push(mocks ? `${t.sentence.replace(/\.$/, '')} against mocks, not against an SAP system.` : t.sentence);
  else if (t.status === 'failed') open.push('The last test run failed.');
  else if (t.status === 'incomplete') open.push('The last test run gave no result for every scenario.');
  else if (t.status === 'stale') open.push('The tests belong to an earlier version of the program or the code.');
  else if (t.status === 'closed-not-verified') open.push('Testing was closed without a test result.');
  else if (t.scenarios > 0) open.push('The tests have not been run.');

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
