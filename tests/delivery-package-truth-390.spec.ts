import { test, expect } from '@playwright/test';
import { finishDeliveryPackage, type BundleEntry, type DeliveryFacts } from '../lib/delivery-package';
import { deliveryFactsOf, ruleFactsFromSource, scoreFactsOf } from '../lib/delivery-facts';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { proofRows, travelsOpen, type DeliveryFacts as ViewFacts } from '../lib/delivery-view';
import { generateUserAttestations } from '../lib/audit-pack';
import { attestationsOf } from '../lib/audit-pack-build';
import { ruleRegisterMarkdown } from '../lib/rule-register';
import { sha256Hex } from '../lib/artefact-digest';
import { resolveIncludes } from '../lib/abap/include-resolution';
import { linesWithFiles, mainObjectTypeOf, sourceFilesOf, withFileLines } from '../lib/source-files';
import type { HandoverProject } from '../lib/handover';

/**
 * The delivery package says who wrote which part, which files were uploaded, how much of the code is written and what
 * the activation check read (3.9.0; an external reader of three packages concluded the opposite of each).
 */

const FILES = {
  'zpay.abap': ['REPORT zpay.', 'INCLUDE zpay_top.', 'START-OF-SELECTION.', '  PERFORM check_user.', 'INCLUDE zpay_sub.'].join('\n'),
  'zpay_top.abap': ["CONSTANTS gc_cutoff TYPE d VALUE '20201231'.", 'DATA gv_budat TYPE d.', 'CLASS lcl_log DEFINITION.', 'ENDCLASS.'].join('\n'),
  'zpay_sub.abap': [
    'FORM check_user.',
    "  AUTHORITY-CHECK OBJECT 'F_BKPF_BUK' ID 'ACTVT' FIELD '01'.",
    '  IF gv_budat < gc_cutoff.',
    "    MESSAGE 'Too old' TYPE 'E'.",
    '  ENDIF.',
    'ENDFORM.',
  ].join('\n'),
};
const JOINED = resolveIncludes(FILES).source;
const lineOf = (text: string) => JOINED.split('\n').findIndex((l) => l.includes(text)) + 1;

const MODEL = { provider: 'google-gemini', modelId: 'gemini-test', byok: false, generatedAt: '2026-12-29', appVersion: 'v3.9.0' };
const UNKNOWN = { provider: null, modelId: null, byok: null, generatedAt: null, appVersion: null };

function factsOf(source: string, over: Partial<DeliveryFacts> = {}): DeliveryFacts {
  const facts = deliveryFactsOf(
    { id: 'p', name: 'ZPAY', legacyCode: source, activeRunId: 'run', inputFingerprint: { sha256: sha256Hex(source), fileName: 'ZPAY.abap', lineCount: source.split('\n').length } } as unknown as HandoverProject,
    {
      phases: [],
      rules: ruleFactsFromSource(source, undefined, 'v3.9.0'),
      score: { signed: null, edition: null, rule: 'custom-writes-charged', engineVersion: null, model: null, unread: null },
      generatedAt: '2026-12-29T00:00:00Z',
      appVersion: 'v3.9.0',
      referenceSection: '',
      documentationFromEngine: true,
    },
  );
  return {
    ...facts,
    route: 'abap-cloud',
    run: { ...facts.run, model: { participation: 'none', provider: null, modelId: null, byokUsed: false } },
    ai: { code: MODEL, tests: null, analysis: null, design: UNKNOWN, sop: null, documentation: null },
    ...over,
  };
}

const generation = (written: number) =>
  ({
    path: 'engine-led', fallbackReason: null, basis: [], elapsedMs: null, contextDigest: null,
    engine: {
      status: written === 2 ? 'complete' : 'partial', units: 2, written, repaired: 0,
      // The title does not say "authorization": the original's lines do.
      notWritten: written === 2 ? [] : [{ unitId: 'U01', title: 'Check user', reason: 'refused' }],
      failing: [], checks: [], notRun: [], scaffoldFindings: [], callsUsed: 1, budget: 2, rounds: 0, stop: 'done',
      scaffoldVersion: 25, scaffoldDigest: 'a'.repeat(64), planDigest: 'b'.repeat(64),
    },
    activation: {
      v: 1, abaplint: '2.120.54', config: 'shipped', files: 1, paths: ['src/zcl_pay.clas.abap'], failedFiles: 0, parserErrors: 0, syntaxErrors: 0,
      unresolved: 0, unresolvedNames: [], lint: 0, activatable: true, stubs: [], findings: [],
    },
  }) as unknown as DeliveryFacts['generation'];

const entries: BundleEntry[] = [
  { path: 'src/zcl_pay.clas.abap', content: 'CLASS zcl_pay DEFINITION PUBLIC.\nENDCLASS.\nCLASS zcl_pay IMPLEMENTATION.\nENDCLASS.\n' },
  { path: 'src/zpay.bdef.asbdef', content: 'managed;\n' },
  { path: 'src/zpay.srvb.xml', content: '<abapGit/>' },
  { path: 'docs/solution-design.md', content: '# Design\n' },
  {
    path: 'traceability.json',
    origin: 'engine',
    content: JSON.stringify({ functions: [{ unitId: 'U01', file: 'src/zcl_pay.clas.abap', owner: 'fill', abap: [{ lineStart: lineOf('FORM check_user.'), lineEnd: lineOf('ENDFORM.') }] }], units: [{ unitId: 'U02', file: 'src/zcl_pay.clas.abap', filledBy: 'model' }] }),
  },
];
const build = (facts: DeliveryFacts) => {
  const out = finishDeliveryPackage({ entries, facts, layout: 'package' });
  return (path: string) => out.files.find((f) => f.path === path)!.content;
};

test.describe('who wrote what', () => {
  test('README and STATUS name every part with its writer, and never deny the model that wrote the code', () => {
    const file = build(factsOf(JOINED, { generation: generation(1) }));
    for (const name of ['README.md', 'STATUS.md']) {
      expect(file(name)).toContain('| Analysis: findings, business rules, score | Clean-Core.io engine, from the source | — |');
      expect(file(name)).toContain('| Analysis: summary text | None written: no language model took part in the signed analysis | — |');
      expect(file(name)).toContain('| Solution design | Language model | Provider and model not recorded |');
      expect(file(name)).toContain('a language model wrote 1 of 2 function bodies | Google Gemini · gemini-test · the platform key |');
    }
    expect(file('STATUS.md')).not.toContain('none of it was written by a language model');
    expect(file('STATUS.md')).toContain('Other parts of the package were written by one');
    // The mandated marking stays as it was.
    expect(file('src/zcl_pay.clas.abap')).toContain('Generated with AI assistance (Google Gemini gemini-test) by Clean-Core.io');
  });

  test('the audit pack says it in the file the signature does not vouch for, and only there', () => {
    const attested = attestationsOf({
      analysis: 'x',
      auditMetadata: { modelCard: { modelParticipation: 'none' } },
      solutionDesign: '# d',
      generatedCode: 'code',
      generationBinding: { path: 'engine-led', model: { v: 1, provider: 'google-gemini', modelId: 'gemini-test', byok: false, generatedAt: '2026-12-29T00:00:00.000Z', appVersion: 'v3.9.0' } },
    });
    const text = generateUserAttestations(attested, { projectId: 'p', runId: 'r' });
    expect(text).toContain('| Solution design | Language model: provider and model not recorded |');
    expect(text).toContain('| Code | Clean-Core.io engine wrote the frame, a language model the function bodies: ');
    expect(text).not.toContain('Analysis: summary text');
    // Without the reading the file is the one older packs carry.
    expect(generateUserAttestations({}, { projectId: 'p', runId: 'r' })).not.toContain('Who wrote which part');
  });
});

test.describe('what was uploaded', () => {
  test('a joined text names its files, in order, with their lines', () => {
    const files = sourceFilesOf(JOINED)!;
    expect(files.map((f) => f.object)).toEqual(['zpay', 'zpay_top', 'zpay_sub']);
    const l = lineOf('AUTHORITY-CHECK');
    expect(linesWithFiles([l], files)).toBe(`${l} (zpay_sub, line 2)`);
    expect(withFileLines(`line ${l} · lines ${l} to ${l + 1}`, files)).toBe(`line ${l} (zpay_sub, line 2) · lines ${l} to ${l + 1} (zpay_sub, lines 2 to 3)`);

    const file = build(factsOf(JOINED, { generation: generation(1) }));
    expect(file('STATUS.md')).toMatch(/\| Uploaded source \| 3 files, joined in this order .*`zpay_top\.abap` \(lines \d+ to \d+\), `zpay_sub\.abap`/);
    expect(file('docs/rule-register.md')).toMatch(/line \d+ \(zpay_sub, line 3\)/);
    expect((JSON.parse(file('manifest.json')) as { source: { files: Array<{ file: string | null }> } }).source.files.map((f) => f.file)).toEqual([null, 'zpay_top.abap', 'zpay_sub.abap']);
  });

  test('one text is one text, and a text whose markers do not pair up is not recorded', () => {
    expect(sourceFilesOf(FILES['zpay_sub.abap'])).toEqual([]);
    expect(sourceFilesOf(JOINED.replace(/^\*<<<.*$/m, ''))).toBeNull();
    const file = build(factsOf(FILES['zpay_sub.abap']));
    expect(file('STATUS.md')).toContain('| Uploaded source | One text. No join of several files is recorded in it. |');
    expect(file('docs/rule-register.md')).not.toContain('(zpay_sub');
    const other = factsOf(JOINED);
    expect(build({ ...other, source: { ...other.source, files: null } })('README.md')).toContain('**Uploaded source:** Not recorded');
  });
});

test('the type is the uploaded main object, not a local class in it', () => {
  expect(mainObjectTypeOf(JOINED)).toBe('Report');
  expect(mainObjectTypeOf('* text\nREPORT zx.\nCLASS lcl DEFINITION.\nENDCLASS.')).toBe('Report');
  expect(mainObjectTypeOf('CLASS zcl_x DEFINITION PUBLIC.\nENDCLASS.')).toBe('Class');
  expect(mainObjectTypeOf('FUNCTION z_get.\nENDFUNCTION.')).toBe('Function Module');
  expect(mainObjectTypeOf('DATA: BEGIN OF s,\n  report TYPE string,\n END OF s.\nFORM f.\nENDFORM.')).toBe('Form Routine');
  expect(mainObjectTypeOf('WRITE 1.')).toBe('ABAP Source');
});

test.describe('how much of the code is there', () => {
  test('an incomplete generation says so in both titles, with the consequence for the authorization check', () => {
    const file = build(factsOf(JOINED, { generation: generation(1) }));
    expect(file('README.md').split('\n')[0]).toBe('**Incomplete generation - 1 of 2 units failing**');
    expect(file('STATUS.md').split('\n')[0]).toMatch(/: incomplete generation - 1 of 2 units failing$/);
    expect(file('README.md')).toContain('**Functions:** 1 of 2 written.');
    expect(file('README.md')).toContain('The authorization check is not written: do not run this code before it is.');
    expect(file('README.md')).toContain('Incomplete scaffold: ABAP objects');
    expect(file('README.md') + file('STATUS.md') + file('manifest.json')).not.toMatch(/delivered implementation/i);
  });

  test('a complete generation carries no such title and no warning', () => {
    const readme = build(factsOf(JOINED, { generation: generation(2) }))('README.md');
    expect(readme.split('\n')[0]).not.toContain('incomplete');
    expect(readme).toContain('**Functions:** 2 of 2 written.');
    expect(readme).not.toContain('is not written');
  });

  test('the activation check says how many sources it read, everywhere, and never "activatable"', () => {
    const file = build(factsOf(JOINED, { generation: generation(1) }));
    const words = 'abaplint 2.120.54 read 1 of 3 source files and found no parser or syntax error in them; 2 not read (no parser for .asbdef, .srvb.xml)';
    for (const name of ['README.md', 'STATUS.md', 'checks/abaplint.md']) {
      expect(file(name)).toContain(words);
      expect(file(name)).not.toContain('activatable as far as');
    }
  });

  test('the service binding is published by hand, and its unpublished form is explained', () => {
    expect(build(factsOf(JOINED, { generation: generation(1) }))('README.md')).toMatch(/Publish the service binding `ZPAY` in ADT\. It ships unpublished/);
  });

  test('the Delivery page agrees', () => {
    const facts = { chain: [{ key: 'transformation', state: 'on-record' }], phases: [], parts: { code: true } } as unknown as ViewFacts;
    const project = { generationBinding: generation(1), auditMetadata: { modelCard: { modelParticipation: 'none' } } } as unknown as HandoverProject;
    expect(travelsOpen(project, facts)[0].title).toContain('incomplete generation - 1 of 2 functions written');
    expect(proofRows(project, facts).find((r) => r.key === 'model')!.restsOn).toContain('in the signed analysis');
  });
});

test('decided rules and open decision points are told apart', () => {
  const facts = factsOf(JOINED);
  const file = build({ ...facts, decision: { ...facts.decision, openDecisionPoints: 7 } });
  for (const name of ['STATUS.md', 'docs/decision.md']) expect(file(name)).toContain('Counted apart from the business rules: 7 decision points without an answer');
  expect(build(facts)('STATUS.md')).not.toContain('Counted apart from the business rules');
});

test.describe('dates in the rule register', () => {
  const register = (source: string, version: string) => {
    const text = ruleRegisterMarkdown(ruleFactsFromSource(source, undefined, version)).join('\n');
    return text.slice(text.indexOf('## Rules by business topic'));
  };
  const DATED = `${FILES['zpay_top.abap']}\n${FILES['zpay_sub.abap']}`;

  test('a date constant reads as a date, and the example names the day beside it', () => {
    const text = register(DATED, 'v3.9.0');
    expect(text).toContain('below 31 Dec 2020');
    expect(text).toContain('30 Dec 2020');
    expect(text).not.toMatch(/20,201,23\d|2020123\d/);
  });

  test('an amount of the same digits stays an amount', () => {
    const amount = DATED.replace("TYPE d VALUE '20201231'", 'TYPE i VALUE 20201231').replace(/gv_budat TYPE d/, 'gv_budat TYPE i');
    expect(register(amount, 'v3.9.0')).toContain('20,201,231');
    expect(register(amount, 'v3.9.0')).not.toContain('Dec 2020');
  });

  test('a run of 3.8.0 reads as before', () => {
    expect(register(DATED, 'v3.8.0')).toContain('20,201,231');
  });
});

/** 3.9.1: what a package calls itself while its way to the SAP data is open, and the three readings beside the score. */
test.describe('a package that is not connected to SAP', () => {
  const access = "CLASS zcl_pay_access DEFINITION PUBLIC.\nENDCLASS.\nCLASS zcl_pay_access IMPLEMENTATION.\n  METHOD read_items.\n    RAISE EXCEPTION NEW zcx_pay_access( object = 'BSIK' ).\n  ENDMETHOD.\nENDCLASS.\n";
  const packageOf = (files: BundleEntry[], engineVersion: string | null, over: Partial<DeliveryFacts> = { generation: generation(2) }) => {
    const facts = factsOf(JOINED, over);
    const out = finishDeliveryPackage({ entries: files, facts: { ...facts, run: { ...facts.run, engineVersion } }, layout: 'package' });
    return ['README.md', 'STATUS.md', 'manifest.json'].map((path) => out.files.find((f) => f.path === path)!.content);
  };
  const open: BundleEntry[] = [...entries, { path: 'src/zcl_test_pay.clas.abap', content: access }];
  const DRAFT = 'Rebuild draft, SAP connection open';

  test('it is a rebuild draft in README, STATUS and manifest, and never a delivered implementation', () => {
    for (const text of packageOf(open, 'v3.9.1')) {
      expect(text).toContain(DRAFT);
      expect(text).not.toMatch(/delivered implementation/i);
    }
  });

  test('connected accesses, an unfinished generation and an older run keep their own words', () => {
    for (const text of packageOf(entries, 'v3.9.1')) expect(text).not.toContain(DRAFT);
    for (const text of packageOf(open, 'v3.9.1', { generation: generation(1) })) expect(text).toContain('Incomplete scaffold');
    for (const text of packageOf(open, 'v3.9.0')) expect(text).toContain('Delivered implementation');
    for (const text of packageOf(open, null)) expect(text).not.toContain(DRAFT);
  });

  test('a Node package without an SAP client follows the same rule', () => {
    const node: BundleEntry[] = [
      { path: 'package.json', content: JSON.stringify({ name: 'pay', scripts: { start: 'node server.js' }, dependencies: { express: '4.0.0' } }) },
      { path: 'server.js', content: "const app = require('express')();\napp.get('/items', (q, r) => r.json([]));\napp.listen(3000);\n" },
    ];
    for (const text of packageOf(node, 'v3.9.1', { route: 'side-by-side' })) {
      expect(text.toLowerCase()).toContain(DRAFT.toLowerCase());
      expect(text).not.toMatch(/delivered implementation/i);
    }
    for (const text of packageOf(node, 'v3.9.0', { route: 'side-by-side' })) expect(text).not.toMatch(/rebuild draft/i);
  });

  test('decision.md tells effort, risk and coverage apart, for a run of 3.9.1', () => {
    const source = "REPORT zr.\nDATA gt TYPE TABLE OF lfa1.\nREAD TABLE gt INTO DATA(ls) INDEX 1.\nUPDATE lfa1 SET name1 = 'X' WHERE lifnr = '1'.\nWRITE ls-name1.\n";
    const findings = buildAbapEvidence(source, 'ZR.abap').findings;
    const decision = (engineVersion: string) => {
      const score = scoreFactsOf(
        { id: 'p', name: 'ZR', legacyCode: source, activeRunId: 'run', cleanCoreScore: 1 } as unknown as HandoverProject,
        { findings, coverage: null } as unknown as Parameters<typeof scoreFactsOf>[1],
      );
      return build(factsOf(source, { score: { ...score, signed: score.signed ?? 80, engineVersion } }))('docs/decision.md');
    };
    expect(decision('v3.9.1')).toMatch(/The score measures effort: .* It is no statement about risk\. \d+ findings? in code a run reaches carr(?:y|ies) no points .*: \d+ (?:Critical|High|Medium|Low)/);
    expect(decision('v3.9.0')).not.toContain('The score measures effort');
  });
});
