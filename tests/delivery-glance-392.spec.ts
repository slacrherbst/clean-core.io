import { test, expect } from '@playwright/test';
import { finishDeliveryPackage, type BundleEntry, type DeliveryFacts } from '../lib/delivery-package';
import { deliveryFactsOf, ruleFactsFromSource } from '../lib/delivery-facts';
import { readGlance } from '../lib/delivery-glance';
import { standardAnswerOf } from '../lib/standard-library';
import { sha256Hex } from '../lib/artefact-digest';
import { buildNodeScaffold, buildRapScaffold } from '../lib/transformation';
import { planOf, poDemo } from './helpers/transformation-scaffold';
import type { HandoverProject } from '../lib/handover';

/**
 * The first page of the delivery package (release 3.9.2, `lib/delivery-glance.ts`): what is done, what is open and what
 * the reader has to test or decide, then whether SAP standard could do the task. It is written from the facts of the pages
 * below it, so the two can never disagree; the package of an older run has neither section. Server-free.
 */

const SOURCE = poDemo().replace(/\r\n/g, '\n');
const { facts: engineFacts, plan } = planOf(SOURCE);
const filesOf = (files: ReadonlyArray<{ path: string; content: string }>): BundleEntry[] => files.map((f) => ({ path: f.path, content: f.content }));
const RAP = filesOf(buildRapScaffold(plan, engineFacts).files);
const CAP = filesOf(buildNodeScaffold(plan, engineFacts).files);

function factsOf(engineVersion: string, over: Partial<DeliveryFacts> = {}): DeliveryFacts {
  const facts = deliveryFactsOf(
    { id: 'p', name: 'PO approval', legacyCode: SOURCE, activeRunId: 'run', inputFingerprint: { sha256: sha256Hex(SOURCE), fileName: 'Z_MM_PO_APPROVAL.abap', lineCount: SOURCE.split('\n').length } } as unknown as HandoverProject,
    {
      phases: [],
      rules: ruleFactsFromSource(SOURCE, undefined, engineVersion.slice(1)),
      score: { signed: null, edition: null, rule: 'custom-writes-charged', engineVersion: null, model: null, unread: null },
      generatedAt: '2026-12-30T00:00:00Z',
      appVersion: 'v3.9.2',
      referenceSection: '',
      documentationFromEngine: true,
    },
  );
  return { ...facts, route: 'abap-cloud', run: { ...facts.run, engineVersion }, standard: standardAnswerOf(SOURCE, '3.9.2'), ...over };
}

const statusOf = (facts: DeliveryFacts, entries = RAP): string =>
  finishDeliveryPackage({ entries, facts, layout: 'package' }).files.find((f) => f.path === 'STATUS.md')!.content;

const TITLES = ['Done', 'Open', 'For you to test or decide'] as const;
/** The lines of the three lists. */
function listsOf(status: string): Record<(typeof TITLES)[number], string[]> {
  const page = status.slice(status.indexOf('## At a glance'), status.indexOf('## The record'));
  return Object.fromEntries(TITLES.map((title) => {
    const from = page.indexOf(`**${title}**`);
    expect(from, title).toBeGreaterThan(-1);
    const rest = page.slice(from + title.length + 4);
    return [title, rest.slice(0, rest.search(/\n\*\*|\nEach point|\n## /)).split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2))];
  })) as Record<(typeof TITLES)[number], string[]>;
}

const tests = (status: DeliveryFacts['tests']['status'], sentence: string, detail: string[] = []): Partial<DeliveryFacts> => ({ tests: { status, scenarios: 12, sentence, detail } });
const MOCKS = ['Run on 30 Dec 2026, in the test runner against mocks (Demonstrated · mock), not against an SAP system; exit code 0.'];

test.describe('the first page of the package', () => {
  test('a run of 3.9.2 opens with the three lists and the answer on SAP standard; both routes', () => {
    for (const [entries, route] of [[RAP, 'abap-cloud'], [CAP, 'side-by-side']] as const) {
      const status = statusOf(factsOf('v3.9.2', { route }), entries);
      const headings = [...status.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
      expect(headings.slice(0, 3)).toEqual(['At a glance', 'Could SAP standard already do this?', 'The record']);
      const lists = listsOf(status);
      expect(lists.Done).toContain('The program is analysed and the analysis is signed.');
      expect(lists.Open).toContain('The target is not decided yet.');
      expect(lists['For you to test or decide'].length).toBeGreaterThan(1);
      // A source named twice for one function is said once.
      for (const row of status.split('\n').filter((l) => l.startsWith('| ') && l.includes('github.com'))) {
        const sources = row.split('|').map((c) => c.replace(/\\$/, '').trim()).filter((c) => c.includes('https://'));
        expect(new Set(sources).size, row).toBe(sources.length);
      }
    }
  });

  test('a run of 3.9.1 keeps its page to the byte: the new one is that page with the two sections in front', () => {
    for (const entries of [RAP, CAP]) {
      const old = statusOf(factsOf('v3.9.1'), entries);
      expect(old).not.toContain('## At a glance');
      expect(old).not.toContain('Could SAP standard already do this?');
      expect(old).not.toContain('## The record');
      // The answer on SAP standard is no part of an older run, handed in or not.
      expect(statusOf(factsOf('v3.9.1', { standard: null }), entries)).toBe(old);
      // The register of 3.9.2 reads more rules: the same facts, so only the page can differ.
      const now = statusOf(factsOf('v3.9.2', { rules: factsOf('v3.9.1').rules }), entries);
      const withoutPage = now.slice(0, now.indexOf('## At a glance')) + now.slice(now.indexOf('## The record') + '## The record\n\n'.length);
      expect(withoutPage.replace('(engine v3.9.2)', '(engine v3.9.1)')).toBe(old);
    }
  });

  test('without an answer on SAP standard the section is left out, never empty', () => {
    expect(statusOf(factsOf('v3.9.2', { standard: null }))).not.toContain('Could SAP standard already do this?');
  });
});

test.describe('every line comes from the facts', () => {
  test('the parts of the package stand in the list of their state, each once, as the table below says', () => {
    const status = statusOf(factsOf('v3.9.2', { route: 'side-by-side' }), CAP);
    const lists = listsOf(status);
    const LINE: Record<string, [list: 'Done' | 'Open', start: string]> = {
      implemented: ['Done', 'In the package, not run in an SAP system by Clean-Core.io:'],
      'to-check': ['Open', 'Complete here, to be checked in your environment:'],
      open: ['Open', 'Generated, not finished:'],
      stub: ['Open', 'Only a sketch:'],
      proposed: ['Open', 'Proposed, not running:'],
      missing: ['Open', 'Not in this package:'],
    };
    const { capabilities } = JSON.parse(finishDeliveryPackage({ entries: CAP, facts: factsOf('v3.9.2', { route: 'side-by-side' }), layout: 'package' }).files.find((f) => f.path === 'manifest.json')!.content) as { capabilities: Array<{ label?: string; capability?: string; status: string }> };
    expect(capabilities.length).toBeGreaterThan(5);
    const all = [...lists.Done, ...lists.Open].join('\n').toLowerCase();
    for (const c of capabilities) {
      const label = (c.label ?? c.capability)!.toLowerCase();
      const [list, start] = LINE[c.status];
      expect(lists[list].find((l) => l.startsWith(start))?.toLowerCase(), `${label} (${c.status})`).toContain(label);
      expect(all.split(label).length - 1, label).toBe(1);
    }
  });

  test('the rules: decided and open add up to the register, and nothing decided is not said as done', () => {
    const base = factsOf('v3.9.2');
    const rules = base.rules as Extract<DeliveryFacts['rules'], { state: 'read' }>;
    const at = (counts: Partial<typeof rules.counts>) =>
      listsOf(statusOf({ ...base, rules: { ...rules, counts: { ...rules.counts, keep: 0, change: 0, drop: 0, clarify: 0, undecided: 0, ...counts } } }));
    expect(at({ undecided: 5 }).Open).toContain('5 of 5 business rules are not decided yet.');
    expect(at({ undecided: 5 }).Done.join()).not.toContain('business rule');
    const some = at({ keep: 1, change: 2, clarify: 1, undecided: 1 });
    expect(some.Done).toContain('3 of 5 business rules are decided.');
    expect(some.Open).toContain('2 of 5 business rules are not decided yet.');
    expect(at({ keep: 4, undecided: 1 }).Open).toContain('1 of 5 business rules is not decided yet.');
    expect(at({ keep: 5 }).Open.join()).not.toContain('business rule');
  });

  test('the tests: what a passed run was, mocks or the own SAP system, is said as recorded; any other state is open', () => {
    const passed = listsOf(statusOf(factsOf('v3.9.2', tests('passed', 'All 12 scenarios passed.', MOCKS))));
    expect(passed.Done).toContain('All 12 scenarios passed against mocks, not against an SAP system.');
    const own = 'ABAP Unit result imported from your own SAP system: 12 passed.';
    const outside = listsOf(statusOf(factsOf('v3.9.2', tests('passed', own))));
    expect(outside.Done).toContain(own);
    expect(outside.Done.join()).not.toContain('mocks');
    for (const [status, said] of [
      ['failed', 'The last test run failed.'], ['incomplete', 'The last test run gave no result for every scenario.'],
      ['stale', 'The tests belong to an earlier version of the program or the code.'], ['closed-not-verified', 'Testing was closed without a test result.'],
      ['not-run', 'The tests have not been run.'],
    ] as const) {
      const lists = listsOf(statusOf(factsOf('v3.9.2', tests(status, 'x.'))));
      expect(lists.Open, status).toContain(said);
      expect(lists.Done.join(), status).not.toMatch(/passed/);
    }
  });

  test('the analysis and the target: done only when signed for this source and confirmed on this run', () => {
    const base = factsOf('v3.9.2');
    const changed = listsOf(statusOf({ ...base, source: { ...base.source, matchesSignedRun: false } }));
    expect(changed.Open).toContain('The program was changed after the signed analysis.');
    expect(changed.Done.join()).not.toContain('signed');
    // Without a digest nothing shows a change.
    const unknown = listsOf(statusOf({ ...base, source: { ...base.source, sha256: null, matchesSignedRun: false } }));
    expect(unknown.Open).toContain('The program could not be compared with the signed analysis.');
    expect(unknown.Open.join()).not.toContain('was changed');
    const decided = listsOf(statusOf({ ...base, decision: { ...base.decision, state: 'confirmed', option: 'Keep', optionKey: null } }));
    expect(decided.Done).toContain('The target is decided and confirmed.');
    expect([...decided.Open, ...decided['For you to test or decide']].join()).not.toMatch(/target/);
    const earlier = listsOf(statusOf({ ...base, decision: { ...base.decision, state: 'confirmed-earlier-run', option: 'Keep' } }));
    expect(earlier.Open).toContain('The target was confirmed for an earlier analysis, not for this one.');
    expect(earlier.Done.join()).not.toContain('target');
  });

  test('missing parts of the code and tasks without a released interface are counted, one or many', () => {
    const glance = (blockers: number, openDecisions: string[]) => readGlance({ facts: factsOf('v3.9.2'), capabilities: [], blockers, openDecisions, steps: [] }).open;
    expect(glance(1, ['a'])).toEqual(expect.arrayContaining(['1 part of the generated code is missing or fails the checks.', 'For 1 thing the program does, we know no released SAP interface.']));
    expect(glance(2, ['a', 'b'])).toEqual(expect.arrayContaining(['2 parts of the generated code are missing or fail the checks.', 'For 2 things the program does, we know no released SAP interface.']));
    expect(glance(0, []).join()).not.toMatch(/generated code|interface/);
  });
});

test.describe('it reads well', () => {
  test('whole sentences: each step on the page begins a step below, and is cut at the end of a sentence only', () => {
    for (const [entries, route] of [[RAP, 'abap-cloud'], [CAP, 'side-by-side']] as const) {
      for (const state of ['not-run', 'failed', 'stale', 'closed-not-verified'] as const) {
        const status = statusOf(factsOf('v3.9.2', { route, ...tests(state, 'x.') }), entries);
        const lists = listsOf(status);
        for (const line of Object.values(lists).flat()) {
          expect(line).toMatch(/^[A-Z0-9].*[.]$/);
          expect((line.match(/`/g) ?? []).length % 2, line).toBe(0);
          expect((line.match(/\(/g) ?? []).length, line).toBe((line.match(/\)/g) ?? []).length);
          expect(line).not.toMatch(/\b(?:null|undefined|NaN)\b/);
        }
        const steps = status.slice(status.indexOf('## Next steps'));
        for (const line of lists['For you to test or decide']) {
          const said = line.slice(0, -1);
          const at = steps.indexOf(`. ${said}`);
          expect(at, line).toBeGreaterThan(-1);
          expect(steps.slice(at + 2 + said.length), line).toMatch(/^(?:[.:]\s|\n)/);
        }
      }
    }
  });
});
