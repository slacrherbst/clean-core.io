import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { finishDeliveryPackage, type DeliveryFacts } from '../lib/delivery-package';
import { deliveryFactsOf, ruleFactsFromSource, scoreFactsOf } from '../lib/delivery-facts';
import { travelsOpen, type DeliveryFacts as ViewFacts } from '../lib/delivery-view';
import { gapLine, readDesignAgainstPackage } from '../lib/design-package-gap';
import { deliveryZipName, incompleteGenerationOf } from '../lib/generation-completeness';
import type { HandoverProject } from '../lib/handover';
import type { AbapActivation } from '../lib/transformation/check-words';
import type { EngineLedRecord, GenerationRecord } from '../lib/transformation/generation-record';
import { workflowSteps } from '../lib/workflow-steps';

/**
 * Release 3.9.0, two statements of the delivery package.
 *
 *   - A generation whose checks still fail when the repair budget is used up is delivered, not blocked (owner
 *     decision), and the first line of README.md and the ZIP's name say "Incomplete generation - X of Y units failing";
 *     the steps to the test client name the blockers before the import. Before, it was a "review version" like any other.
 *   - Where the solution design says something the package does not deliver, the package and the page say both.
 *
 * Server-free.
 */

const SOURCE = 'REPORT zpm_close.\nSTART-OF-SELECTION.\n  INSERT zpm_log FROM @( VALUE #( ) ).\n';

const LOGIC = `CLASS zcl_pm_close_logic DEFINITION PUBLIC.
ENDCLASS.
CLASS zcl_pm_close_logic IMPLEMENTATION.
  METHOD read_notices.
    DATA(lv_a) = 1.
  ENDMETHOD.
  METHOD close_notice.
    lv_b = = 2.
  ENDMETHOD.
  METHOD run.
    read_notices( ).
  ENDMETHOD.
ENDCLASS.
`;
const LOGIC_PATH = 'src/zcl_pm_close_logic.clas.abap';
const TRACE = JSON.stringify({ units: [
  { unitId: 'U-01', fn: 'read_notices', file: LOGIC_PATH },
  { unitId: 'U-02', fn: 'close_notice', file: LOGIC_PATH },
] });
const TABLE = (fields: string[]) => `<?xml version="1.0"?><abapGit>${fields.map((f) => `<DD03P><FIELDNAME>${f}</FIELDNAME></DD03P>`).join('')}</abapGit>`;

const FILES = [
  { path: '.abapgit.xml', content: '<x/>' },
  { path: LOGIC_PATH, content: LOGIC },
  { path: 'src/zpm_close_r.bdef.asbdef', content: 'managed implementation in class zbp_pm_close_r unique;\n// event none\ndefine behavior for ZPM_CLOSE_R alias Rec { }\n' },
  { path: 'src/zpm_close_rec.tabl.xml', content: TABLE(['CLIENT', 'REC_UUID', 'LOCAL_LAST_CHANGED']) },
  { path: 'traceability.json', content: TRACE },
];

const record = (over: Partial<EngineLedRecord>, activation: AbapActivation | null = null): GenerationRecord => ({
  path: 'engine-led', fallbackReason: null, basis: [], elapsedMs: null, ...(activation ? { activation } : {}),
  engine: {
    status: 'complete', units: 7, written: 7, repaired: 0, notWritten: [], failing: [], checks: [], notRun: [], scaffoldFindings: [],
    callsUsed: 3, budget: 6, rounds: 2, stop: 'budget', scaffoldVersion: 26, scaffoldDigest: 'a'.repeat(64), planDigest: 'b'.repeat(64), ...over,
  } as EngineLedRecord,
});
const activationWith = (line: number): AbapActivation => ({
  v: 1, abaplint: '2.0.0', config: 'shipped', files: 1, paths: [LOGIC_PATH], failedFiles: 1, parserErrors: 1, syntaxErrors: 0, unresolved: 0, unresolvedNames: [], lint: 0, activatable: false, stubs: [],
  findings: [{ path: LOGIC_PATH, line, rule: 'parser_error', kind: 'parser', message: 'Statement does not exist' }],
});

const PROJECT = { id: 'p1', name: 'Notice close', legacyCode: SOURCE, activeRunId: null, createdAt: '2026-12-29T08:00:00.000Z', s4Deployment: 'private' } as unknown as HandoverProject;

function facts(generation: GenerationRecord | null): DeliveryFacts {
  const f = deliveryFactsOf(PROJECT, {
    phases: workflowSteps(PROJECT), rules: ruleFactsFromSource(SOURCE), score: scoreFactsOf(PROJECT, null),
    generatedAt: '2026-12-29T09:00:00.000Z', appVersion: 'v3.9.0', referenceSection: '', documentationFromEngine: true,
  });
  return { ...f, route: 'abap-cloud', generation: generation ? { ...generation, contextDigest: null } : null };
}
const pack = (generation: GenerationRecord | null, design?: string) => {
  const out = finishDeliveryPackage({ entries: FILES.map((f) => ({ ...f })), facts: facts(generation), layout: 'package', ...(design ? { design: { text: design, code: SOURCE } } : {}) });
  return { ...out, file: (p: string) => out.files.find((f) => f.path === p)!.content };
};

const FAILING = { status: 'not-activatable' as const, written: 6, failing: [{ unitId: 'U-05', title: 'Write the log', failure: 'the guard is missing' }], notWritten: [] };

test.describe('an incomplete generation is delivered and says so first', () => {
  test('two failing units of seven: the first README line, the ZIP name, and the blockers before the import', () => {
    const out = pack(record(FAILING, activationWith(8)));
    const readme = out.file('README.md');
    expect(readme.split('\n')[0]).toBe('**Incomplete generation - 2 of 7 units failing**');
    expect(deliveryZipName('Notice close', out.incomplete)).toBe('Notice_close_DeliveryPackage_INCOMPLETE_2_of_7_units_failing.zip');
    const steps = readme.slice(readme.indexOf('## Getting started'));
    expect(steps).toMatch(/^## Getting started\n\n1\. First close what stands in the way — Incomplete generation - 2 of 7 units failing\./);
    // What keeps the objects from activating comes first, then the other failing unit, then the import.
    const at = ['U-02 close_notice', 'U-05 Write the log', '2. Import with abapGit'].map((t) => steps.indexOf(t));
    expect(at.every((n) => n > 0), steps).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    const status = out.file('STATUS.md');
    expect(status).toContain('| Generation | **Incomplete generation - 2 of 7 units failing**');
    expect(status.slice(status.indexOf('## Next steps'))).toMatch(/^## Next steps\n\n1\. Close the blockers of the generation/);
    // Still the review version, still delivered.
    expect(readme).toContain('**Review version — not approved for production.**');
    expect(out.files.some((f) => f.path === LOGIC_PATH)).toBe(true);
  });

  test('a stub and an empty body count as failing, and a unit with two reasons counts once', () => {
    const inc = incompleteGenerationOf(record({ status: 'partial', written: 5, notWritten: [{ unitId: 'U-03', title: 'Post', reason: 'refused' }], failing: [{ unitId: 'U-03', title: 'Post', failure: 'x' }], empty: [{ unitId: 'U-04', title: 'Mail', comment: '' }] }), FILES)!;
    expect(inc.line).toBe('Incomplete generation - 2 of 7 units failing');
    expect(inc.blockers.map((b) => b.unitId)).toEqual(['U-03', 'U-04']);
  });

  test('an error outside every unit is named as that, not as a unit', () => {
    const inc = incompleteGenerationOf(record({ status: 'not-activatable' }, activationWith(11)), FILES)!;
    expect(inc.failing).toBe(0);
    expect(inc.line).toBe('Incomplete generation - 0 of 7 units failing, errors in the code around them');
    expect(inc.blockers.map((b) => b.unitId)).toEqual([null]);
  });

  test('a complete generation and one from before the record say nothing of it', () => {
    for (const g of [record({}), null]) {
      const out = pack(g);
      expect(out.incomplete).toBeNull();
      expect(out.file('README.md').split('\n')[0]).toMatch(/^# Notice close — delivery package/);
      expect(out.file('README.md')).not.toContain('Incomplete generation');
      expect(deliveryZipName('Notice close', out.incomplete)).toBe('Notice_close_DeliveryPackage.zip');
    }
  });

  test('the page names it first among what travels open, and its import steps start with the blockers', () => {
    const view = { chain: [], parts: { code: true } } as unknown as ViewFacts;
    const incomplete = incompleteGenerationOf(record(FAILING, activationWith(8)), FILES);
    expect(travelsOpen(PROJECT, view, { incomplete })[0]).toMatchObject({ key: 'incomplete-generation', title: 'Incomplete generation - 2 of 7 units failing' });
    const page = fs.readFileSync(path.join(__dirname, '..', 'app/(app)/project/[projectId]/delivery/page.tsx'), 'utf8');
    expect(page).toContain('deliveryZipName(project.name, finished.incomplete)');
    expect(page.indexOf('data-import-blockers=""')).toBeGreaterThan(page.indexOf('const importSteps: ReactNode[] = ['));
    expect(page.indexOf('data-import-blockers=""')).toBeLessThan(page.indexOf('<b>Import with abapGit</b>'));
  });
});

const design = (over: Record<string, unknown>) => JSON.stringify({
  projectName: 'Notice close',
  architectureOverview: { approachDescription: 'A RAP business object.', nodeFramework: 'SAP RAP (RESTful Application Programming)', runtimePlatform: 'SAP S/4HANA Core (Developer Extensibility)' },
  nodeAppBlueprint: { projectStructure: [], apiEndpoints: [] }, cloudServices: [], securityHardening: [], roadmap: [], ...over,
});
const keys = (text: string, files = FILES) => readDesignAgainstPackage(text, files, SOURCE)!.gaps.map((g) => g.key);

test.describe('design says X, package delivers Y', () => {
  test('promised audit fields, status and an event the package does not hold are an item of their own in STATUS.md and on the page', () => {
    const text = design({ securityHardening: [
      { category: 'Audit', requirement: 'Every record is persisted with its status and the audit fields.', packageOrConfig: '' },
      { category: 'Integration', requirement: 'A business event is raised after closing.', packageOrConfig: '' },
    ] });
    const gaps = readDesignAgainstPackage(text, FILES, SOURCE)!.gaps;
    expect(gaps.map((g) => g.key)).toEqual(['audit-fields', 'record-status', 'events']);
    expect(gapLine(gaps[0])).toBe('Design says: "Every record is persisted with its status and the audit fields." — package delivers: the record table ZPM_CLOSE_REC without created by, created at, changed by.');
    const status = pack(record({}), text).file('STATUS.md');
    const section = status.slice(status.indexOf('## Design and package'), status.indexOf('## How this code was built'));
    for (const g of gaps) expect(section).toContain(`- ${gapLine(g)}`);
    const items = travelsOpen(PROJECT, { chain: [], parts: { code: true } } as unknown as ViewFacts, { designGap: { gaps } });
    expect(items[0]).toMatchObject({ key: 'design-package', title: 'The design says more than the package delivers: 3 differences' });
    expect(items[0].detail).toContain(gapLine(gaps[0]));
  });

  test('nothing is said where the package holds what the design promises, or the design denies it', () => {
    const files = FILES.map((f) => (f.path.endsWith('.tabl.xml') ? { ...f, content: TABLE(['REC_UUID', 'STATUS', 'CREATED_BY', 'CREATED_AT', 'LOCAL_LAST_CHANGED_BY', 'LOCAL_LAST_CHANGED']) } : f));
    expect(keys(design({ securityHardening: [{ category: 'Audit', requirement: 'Each record is stored with its status and the audit fields.', packageOrConfig: '' }] }), files)).toEqual([]);
    expect(keys(design({ securityHardening: [{ category: 'UI', requirement: 'No draft handling and no business event is needed.', packageOrConfig: '' }] }))).toEqual([]);
    // Other options and later steps are not promises about this package.
    expect(keys(design({ roadmap: [{ phase: 'Later', activities: ['Add a business event.'] }], optionComparison: [{ text: 'Draft handling comes with the other option.' }] }))).toEqual([]);
    const status = pack(record({}), design({})).file('STATUS.md');
    expect(status).toContain('No difference was found in the points compared.');
  });

  test('a listed object the package does not hold, and an access layer still open behind a promised posting', () => {
    const files = [...FILES, { path: 'src/zcl_pm_close_access.clas.abap', content: '  METHOD zif~post_iw22.\n    " @cc-open ACCESS: the original posts.\n    " @cc-decision IW22 (L9): decide.\n    RAISE EXCEPTION NEW zcx( ).\n  ENDMETHOD.\n' }];
    const text = design({
      nodeAppBlueprint: { projectStructure: [{ path: 'src/zpm_alert.sco1.xml', purpose: 'Scenario' }], apiEndpoints: [] },
      cloudServices: [{ name: 'Posting', purpose: 'The notice is updated through a released API.' }],
    });
    const gaps = readDesignAgainstPackage(text, files, SOURCE)!.gaps;
    expect(gaps.map((g) => g.key)).toEqual(['objects', 'saving']);
    expect(gaps[1].delivered).toBe('an access layer in which 1 method still raises until connected, 1 of them waiting for a decision because no released API is known (TRACE.md lists them)');
  });

  test('without a design, for a CAP design or a Node package there is nothing to compare', () => {
    expect(readDesignAgainstPackage(null, FILES)).toBeNull();
    expect(readDesignAgainstPackage(JSON.stringify({ architectureOverview: { nodeFramework: 'SAP CAP' }, nodeAppBlueprint: { projectStructure: [] } }), FILES)).toBeNull();
    expect(readDesignAgainstPackage(design({}), [{ path: 'srv/service.ts', content: '' }])).toBeNull();
    expect(pack(record({})).file('STATUS.md')).not.toContain('## Design and package');
  });
});
