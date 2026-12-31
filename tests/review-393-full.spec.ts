import { spawnSync } from 'node:child_process';
import { test, expect } from '@playwright/test';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { branchesCaughtBefore } from '../lib/abap/talking-points/effect/ladders';
import type { Project } from '../lib/types';
import { workflowSteps } from '../lib/workflow-steps';

/** Three findings of the review of 3.9.3: a copied table is not SAP's, text is no number, and no "Ready" over an unreadable run. */

test('from 3.9.5 the schema decides whose table it is, also for a name SAP knows', () => {
  const titles = (schema: string, engineVersion: string) =>
    buildAbapEvidence(`REPORT z.\nSTART-OF-SELECTION.\nEXEC SQL.\nUPDATE ${schema}VBAK SET A = 1\nENDEXEC.`, 'Z.abap', 'private', undefined, engineVersion)
      .findings.filter((f) => f.objectName === 'VBAK').map((f) => `${f.severity}: ${f.title}`);
  expect(titles('DWH.', '3.9.5')).toEqual(['High: Direct Write to Table VBAK of Database Schema DWH']);
  for (const [schema, engine] of [['DWH.', '3.9.4'], ['SAPHANADB.', '3.9.5'], ['', '3.9.5']]) expect(titles(schema, engine).join(), `${schema} ${engine}`).toContain('Critical: CRITICAL: Direct Write to SAP Standard Table VBAK');
});

test('a character field against quoted values is no range of numbers', () => {
  const said = (type: string, engineVersion = '3.9.5', [low, high] = ["'2'", "'10'"]) =>
    branchesCaughtBefore(`REPORT z.\nDATA gv_days TYPE ${type}.\nSTART-OF-SELECTION.\n  IF gv_days >= ${low}.\n    WRITE / 'a'.\n  ELSEIF gv_days = ${high}.\n    WRITE / 'b'.\n  ENDIF.`, { engineVersion }).map((x) => x.kind);
  for (const type of ['c LENGTH 2', 'string', 'char2', 'n LENGTH 2']) expect(said(type), type).toEqual([]);
  // Numbers stay numbers, also where the source quotes them; so does an unquoted value.
  for (const type of ['i', 'p LENGTH 5 DECIMALS 2']) expect(said(type), type).toEqual(['step-caught-before']);
  expect(said('c LENGTH 2', '3.9.5', ['2', '10'])).toEqual(['step-caught-before']);
  expect(said('c LENGTH 2', '3.9.4')).toEqual(['step-caught-before']);
});

test('Delivery is not ready over a signed run that cannot be read', () => {
  const project = { name: 'x', activeRunId: 'run-1234567890', sourceCode: 'REPORT z.', documentation: '# Doc', generatedCode: 'x' } as unknown as Project;
  const delivery = (p: Project) => workflowSteps(p).find((s) => s.key === 'delivery')!;
  expect(delivery({ ...project, _runLoadFailed: true })).toMatchObject({ state: 'partial', badge: 'Review only' });
  expect(delivery({ ...project, _runLoadFailed: true }).detail).toContain('signed run could not be read');
  expect(delivery(project).detail).not.toContain('could not be read');
});

test('the acceptance run against a server takes no configuration from outside', () => {
  const run = (mode: string) => spawnSync(process.execPath, ['scripts/release/acceptance.mjs', '--mode', mode, '--base-url', 'http://localhost:1', '--config', 'other.config.ts'], { encoding: 'utf8' });
  for (const mode of ['rendered', 'all']) expect(run(mode).stdout + run(mode).stderr, mode).toContain('--config is for --mode source only');
  expect(run('all').stdout).not.toContain('source guards');
});
