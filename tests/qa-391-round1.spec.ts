import { execFileSync } from 'node:child_process';
import { templateText } from '../scripts/glossary/template-text';
import fs from 'node:fs';
import Module from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { looksLikeAbap } from '../lib/abap-input-check';
import { parseAtcXmlText } from '../lib/abap/atc-xml';
import { deriveBusinessRules } from '../lib/abap/business-rule-set';
import { decidingReading } from '../lib/abap/deciding-conditions';
import { buildProcessFactsFor } from '../lib/abap/process-facts';
import { buildProcessSkeletonFrom } from '../lib/abap/process-skeleton';
import { readSecurityReviewTasks } from '../lib/abap/security-review';
import { parsedSourceOf } from '../lib/abap/statement-reader';
import { talkingPoints } from '../lib/abap/talking-points';
import { parseUsage } from '../lib/abap/usage-parser';
import { generateArchitectureDecisionRecord } from '../lib/audit-pack';
import { waitsForEach } from '../lib/engine4/parallel-join';
import { gradesByLimit } from '../lib/engine4/process-lookups';
import { unitsOf } from '../lib/engine4/statement-kinds';
import { reachedCell, REACH_NOT_RECORDED } from '../lib/finding-reach';
import type { Project } from '../lib/types';
import { SMALL_REQUEST_BODY_LIMITS } from '../lib/url-validation';
import { oversizedRequests } from './helpers/oversized-request';

/** The confirmed findings of the QA review of 94b4b7453524: each reading beside the one that must stay as it was. */
const V = '3.9.1';
const labels = (source: string) => deriveBusinessRules(source, V).rules.map((r) => r.label);
const kinds = (source: string) => talkingPoints(source, { engineVersion: V }).map((p) => p.kind);

test.describe('a range another routine fills', () => {
  const report = (calls: string, forms = '') => `REPORT z.
DATA: gt TYPE TABLE OF bseg, r_x TYPE RANGE OF bukrs.
${calls}
FORM fill.
  r_x = VALUE #( ( sign = 'I' option = 'EQ' low = '1000' ) ).
ENDFORM.
FORM read_items.
  SELECT * FROM bseg INTO TABLE gt WHERE bukrs IN r_x.
ENDFORM.
${forms}`;
  const FILLED = "bukrs = '1000'";

  test('counts where the calls run it before the read', () => {
    expect(labels(report('START-OF-SELECTION.\n  PERFORM fill.\n  PERFORM read_items.'))).toContain(FILLED);
    expect(labels(report('START-OF-SELECTION.\n  PERFORM read_items.\nINITIALIZATION.\n  PERFORM fill.')), 'the event runs earlier, wherever it is written').toContain(FILLED);
    expect(labels(report('START-OF-SELECTION.\n  PERFORM prepare.\n  PERFORM read_items.', 'FORM prepare.\n  PERFORM fill.\nENDFORM.')), 'through a routine between').toContain(FILLED);
  });

  test('does not count where it runs later or nothing calls it', () => {
    expect(labels(report('START-OF-SELECTION.\n  PERFORM read_items.\n  PERFORM fill.'))).not.toContain(FILLED);
    expect(labels(report('START-OF-SELECTION.\n  PERFORM read_items.'))).not.toContain(FILLED);
  });

  test('keeps no row another routine cleared before the read', () => {
    const forms = 'FORM reset.\n  CLEAR r_x[].\nENDFORM.';
    const run = (order: string[]) => labels(report(['START-OF-SELECTION.', ...order.map((f) => `  PERFORM ${f}.`)].join('\n'), forms));
    expect(run(['fill', 'reset', 'read_items'])).not.toContain(FILLED);
    expect(run(['reset', 'fill', 'read_items'])).toContain(FILLED);
  });

  test('names a condition only where every row stands under it', () => {
    const under = (a: string, b: string) => decidingReading(parsedSourceOf(`REPORT z.
PARAMETERS: p_a AS CHECKBOX, p_b AS CHECKBOX.
DATA: gt TYPE TABLE OF bseg, r_x TYPE RANGE OF bukrs.
START-OF-SELECTION.
  IF ${a} = 'X'.
    APPEND VALUE #( sign = 'I' option = 'EQ' low = '1000' ) TO r_x.
  ENDIF.
  IF ${b} = 'X'.
    APPEND VALUE #( sign = 'I' option = 'EQ' low = '2000' ) TO r_x.
  ENDIF.
  SELECT * FROM bseg INTO TABLE gt WHERE bukrs IN r_x.`), V).conditions.flatMap((c) => c.ranges ?? []).map((r) => r.onlyUnder);
    expect(under('p_a', 'p_b')).toEqual([null]);
  });
});

test('a file name checked on one object says nothing about another', () => {
  const tasks = (checked: string, opened: string, between = '') => readSecurityReviewTasks(`REPORT z.
PARAMETERS p_file TYPE string.
DATA: lo_a TYPE REF TO zcl_f, lo_b TYPE REF TO zcl_f.
START-OF-SELECTION.
  lo_a->filename = p_file.
  lo_b->filename = p_file.
  CALL FUNCTION 'FILE_VALIDATE_NAME' EXPORTING logical_filename = 'ZX' CHANGING physical_filename = ${checked}.
  ${between}
  OPEN DATASET ${opened} FOR INPUT IN TEXT MODE ENCODING DEFAULT.`, { precisionFixes: true, engineReads: true, reads391: true }).filter((t) => t.kind === 'file-path-from-input').length;
  expect(tasks('lo_a->filename', 'lo_b->filename')).toBe(1);
  expect(tasks('lo_a->filename', 'lo_a->filename')).toBe(0);
  expect(tasks('lo_a->filename', 'lo_a->filename', 'lo_a = lo_b.'), 'another object since').toBe(1);
});

test('constants of one name in two routines each explain their own rule', () => {
  const rules = deriveBusinessRules(`REPORT z.
DATA gs TYPE ekpo.
START-OF-SELECTION.
  PERFORM a.
  PERFORM b.
FORM a.
  CONSTANTS c_limit TYPE netwr VALUE '100'.
  IF gs-netwr > c_limit.
    MESSAGE e001(zm).
  ENDIF.
ENDFORM.
FORM b.
  CONSTANTS c_limit TYPE menge_d VALUE '200'.
  IF gs-menge > c_limit.
    MESSAGE e002(zm).
  ENDIF.
ENDFORM.`, V).rules;
  const of = (label: string) => rules.find((r) => r.label === label)!.text;
  expect(of('gs-netwr > c_limit')).toContain("'100'");
  expect(of('gs-netwr > c_limit')).not.toContain("'200'");
  expect(of('gs-menge > c_limit')).toContain("'200'");
  expect(of('gs-menge > c_limit')).not.toContain("'100'");
});

test('a negated IS INITIAL is the opposite of the plain one', () => {
  const meaning = (c: string) => [...decidingReading(parsedSourceOf(`REPORT z.\nPARAMETERS p TYPE c.\nIF ${c}.\n  WRITE 'a'.\nENDIF.`), V).meanings.values()];
  expect(meaning('NOT p IS INITIAL')).toEqual(meaning('p IS NOT INITIAL'));
  expect(meaning('NOT p IS INITIAL')).not.toEqual(meaning('p IS INITIAL'));
});

test('a limit on the tries of the run grades no case', () => {
  const set = parsedSourceOf("REPORT z.\nlv_x = 'X'.").statements.filter((s) => s.kind === 'Assignment');
  expect(gradesByLimit('IF LV_AMOUNT > 1200', set)).toBe(true);
  expect(gradesByLimit('IF LV_RETRY_COUNT > 3', set)).toBe(false);
  const effects = (field: string) => {
    const facts = buildProcessFactsFor(`REPORT z.\nDATA: lv_f TYPE i, lv_level TYPE i.\nSTART-OF-SELECTION.\n  PERFORM grade USING lv_f.\nFORM grade USING ${field} TYPE i.\n  IF ${field} > 3.\n    lv_level = 2.\n  ENDIF.\nENDFORM.`, V);
    return JSON.stringify(buildProcessSkeletonFrom(facts, { engineVersion: V })).includes('business-rule');
  };
  expect(effects('iv_amount')).toBe(true);
  expect(effects('iv_retry_count')).toBe(false);
});

test('a callback that only copies a field onto itself counts no task', () => {
  const body = (line: string) => parsedSourceOf(`REPORT z.\n${line}`).statements.slice(1);
  const wait = unitsOf(parsedSourceOf('REPORT z.\nWAIT UNTIL gv_done >= 2.').statements[1].tokens);
  const both = (line: string) => waitsForEach(wait, [body(line), body(line)]);
  expect(both('gv_done = gv_done + 1.')).toBe(true);
  for (const line of ['gv_done = gv_done.', 'gv_done = gv_done + 0.', 'gv_done = 0 + gv_done.', 'gv_done = gv_done - 0.', 'gv_done += 0.', 'ADD 0 TO gv_done.']) expect(both(line), line).toBe(false);
});

test.describe('points worth a conversation', () => {
  test('the second person is compared, not only named', () => {
    const p = (condition: string) => kinds(`REPORT z.\nDATA ls_item TYPE zitem.\nSTART-OF-SELECTION.\n  SELECT SINGLE * FROM zitem INTO ls_item.\n  IF ${condition}.\n    MESSAGE e001(zm).\n  ENDIF.`);
    for (const c of ['ls_item-aenam = sy-uname', 'sy-uname EQ ls_item-aenam']) expect(p(c), c).toContain('second-person-by-last-change');
    for (const c of ["sy-uname = 'BATCH' AND ls_item-aenam IS NOT INITIAL", 'ls_item-aenam <> sy-uname']) expect(p(c), c).not.toContain('second-person-by-last-change');
  });

  test('a SORT behind the group loop did not put it in that order', () => {
    const sort = '  SORT gt BY matnr.';
    const loop = '  LOOP AT gt INTO gs.\n    AT END OF bukrs.\n      SUM.\n      WRITE gs-dmbtr.\n    ENDAT.\n  ENDLOOP.';
    const head = 'REPORT z.\nTYPES: BEGIN OF ty, bukrs TYPE bukrs, matnr TYPE matnr, dmbtr TYPE dmbtr, END OF ty.\nDATA: gt TYPE TABLE OF ty, gs TYPE ty.\nSTART-OF-SELECTION.\n';
    const forms = `FORM s.\n${sort}\nENDFORM.\nFORM l.\n${loop}\nENDFORM.`;
    expect(kinds(`${head}${sort}\n${loop}`)).toContain('group-in-pieces');
    expect(kinds(`${head}  PERFORM s.\n  PERFORM l.\n${forms}`)).toContain('group-in-pieces');
    expect(kinds(`${head}${loop}\n${sort}`)).not.toContain('group-in-pieces');
    expect(kinds(`${head}  PERFORM l.\n  PERFORM s.\n${forms}`)).not.toContain('group-in-pieces');
  });

  test('an input file is read before it is deleted', () => {
    const read = '  READ DATASET gv_file INTO gv_line.';
    const del = '  DELETE DATASET gv_file.';
    const p = (...lines: string[]) => kinds(`REPORT z.\nDATA: gv_file TYPE string, gv_line TYPE string, gs TYPE zopen.\nSTART-OF-SELECTION.\n${lines.join('\n')}\n  INSERT zopen FROM gs.`);
    expect(p(read, del)).toContain('input-deleted-first');
    expect(p(del, read)).not.toContain('input-deleted-first');
  });

  test('TEST_RUN is an option for a test like P_TEST', () => {
    const p = (name: string) => kinds(`REPORT z.\nDATA gs TYPE zrun.\nPARAMETERS ${name} AS CHECKBOX.\nSTART-OF-SELECTION.\n  UPDATE zopen SET status = 'D' WHERE status = 'N'.\n  IF ${name} IS INITIAL.\n    INSERT zrun FROM gs.\n    COMMIT WORK.\n  ENDIF.`);
    expect(p('p_test')).toContain('test-run-leaves-traces');
    expect(p('test_run')).toEqual(p('p_test'));
  });

  test('a search for one entry is not a look whether the list is empty', () => {
    const detail = (look: string) => talkingPoints(`REPORT z.\nDATA: gt_ret TYPE TABLE OF bapiret2, gs_ret TYPE bapiret2, gt_err TYPE TABLE OF bapiret2.\nSTART-OF-SELECTION.\n  CALL FUNCTION 'BAPI_GOODSMVT_CREATE' TABLES return = gt_ret.\n  LOOP AT gt_ret INTO gs_ret WHERE type = 'E'.\n    APPEND gs_ret TO gt_err.\n  ENDLOOP.\n  ${look}\n    CALL FUNCTION 'BAPI_TRANSACTION_COMMIT'.\n  ENDIF.`, { engineVersion: V }).find((p) => p.kind === 'problems-never-shown')?.detail;
    expect(detail('IF gt_err IS INITIAL.')).toContain('whether the list is empty');
    expect(detail("READ TABLE gt_err WITH KEY id = 'M7' TRANSPORTING NO FIELDS.\n  IF sy-subrc <> 0.")).toContain('whether a certain entry is in the list');
  });
});

test('a period in a comment does not end a SELECT', () => {
  expect(looksLikeAbap('SELECT matnr " the key. see note\n  werks\n  FROM marc\n  INTO TABLE lt.')).toBe(true);
  expect(looksLikeAbap('SELECT your preferred delivery slot. We send it from Mannheim.')).toBe(false);
});

test('an ATC file with a comment or CDATA section that never ends is refused', () => {
  const file = (open: string) => `<checkstyle version="8"><file name="ZFOO"><error line="3" severity="error" message="a"/>${open}<error line="9" severity="error" message="b"/></file></checkstyle>`;
  expect(parseAtcXmlText(file('<!-- note -->')).findings).toHaveLength(2);
  for (const open of ['<!-- note ', '<![CDATA[ note ']) expect(() => parseAtcXmlText(file(open)), open).toThrow(/never closed/);
});

test('a finding without a line says so in the architecture decision record', () => {
  const record = generateArchitectureDecisionRecord({ id: 'p', worklist: [{ id: 'w', title: 'No place', level: 'partial', severity: 'High', recommendation: 'Check.' }] } as unknown as Project);
  expect(record).toMatch(/\*\*No place\*\*.*no line recorded, so not recorded whether a run reaches it/);
});

test('an empty list of findings is not "code no run reaches"', () => {
  expect(reachedCell([], V)).toBe(REACH_NOT_RECORDED);
});

test('a count below zero never becomes a record', async () => {
  const file = new File(['PROGRAM,CALLS,LAST_USED\nZFOO,-3 (J. Smith),2026-01-15\n'], 'usage.csv', { type: 'text/csv' });
  const r = await parseUsage(file, { today: '2026-09-11' });
  expect(r.records.map((x) => [x.objectName, x.callCount])).toEqual([['ZFOO', null]]);
  expect(JSON.stringify(r)).not.toContain('Smith');
});

test('the glossary import writes a term as text, whatever characters it has', () => {
  test.setTimeout(120_000);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'glossary-'));
  try {
    fs.mkdirSync(path.join(dir, 'lib/business-language'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'terms.jsonl'), JSON.stringify({ term: 'zz${1+1}`term|x', plural: 'zz${2+2}s', area: 'cross', kind: 'object', synonyms: ['zz${3+3}'], german: ['Zzwort'], sources: [] }));
    const root = path.join(__dirname, '..');
    execFileSync(process.execPath, [require.resolve('tsx/cli'), '--tsconfig', path.join(root, 'tsconfig.json'), path.join(root, 'scripts/glossary/import-terms.ts'), 'terms.jsonl'], { cwd: dir });
    const text = (file: string) => {
      const source = fs.readFileSync(path.join(dir, 'lib/business-language', file), 'utf8');
      return new Function(`return ${source.slice(source.indexOf('= `') + 2).trim().replace(/;$/, '')}`)() as string;
    };
    const row = text('glossary-public.data.ts').trim().split('|');
    expect(row).toHaveLength(4);
    expect(row[0]).toBe('zz${1+1} term x');
    expect(row[1]).toBe('zz${2+2}s');
    expect(text('glossary-names.data.ts')).toContain('zz${3+3}');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/** A route with its server modules replaced by doubles: the real handler, no Firebase and no mail. */
type Handler = (request: Request) => Promise<Response>;
function routeWith(rel: string, doubles: Record<string, object>): Handler {
  const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
  const real = loader._load;
  loader._load = (request, ...rest) => {
    const name = Object.keys(doubles).find((d) => request === `@/lib/${d}` || request.replace(/\\/g, '/').replace(/\.ts$/, '').endsWith(`/lib/${d}`));
    const loaded = real(request, ...rest);
    return name ? { ...(loaded as object), ...doubles[name] } : loaded;
  };
  const file = path.join(__dirname, '..', rel);
  delete require.cache[require.resolve(file)];
  try {
    return (require(file) as { POST: Handler }).POST;
  } finally {
    loader._load = real;
    delete require.cache[require.resolve(file)];
  }
}

test('the bounded routes refuse an oversized body before anything is sent, and take a valid one', async () => {
  for (const rel of ['app/api/send-approval-email/route.ts', 'app/api/send-tenant-approval-email/route.ts', 'app/api/send-tenant-revoke-email/route.ts', 'app/api/v1/purchase-orders/mass-create/route.ts']) {
    const POST = routeWith(rel, {
      'firebase-admin': { verifyRequestAuth: async () => ({ uid: 'admin' }), verifyAdminRequest: async () => ({ uid: 'admin' }), assertAdminStepUp: async () => undefined },
      'rate-limit': { assertRateLimit: async () => undefined },
    });
    for (const r of oversizedRequests('http://localhost/x', SMALL_REQUEST_BODY_LIMITS.maxBytes)) {
      expect((await POST(r.request())).status, `${rel}: ${r.kind}`).toBe(413);
      expect(r.pulled(), `${rel}: ${r.kind}`).toBeLessThanOrEqual(r.maxPulls);
    }
  }
  const POST = routeWith('app/api/v1/purchase-orders/mass-create/route.ts', { 'firebase-admin': { verifyRequestAuth: async () => ({ uid: 'u' }) } });
  const answer = await POST(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify({ requisitionIds: ['1'] }) }));
  expect((await answer.json()).results).toHaveLength(1);
});

test('an unsubscribe leaves a profile alone whose address changed since the query', async () => {
  const updated: string[] = [];
  const profile = (id: string, email: string, exists = true) => ({ exists, ref: { id }, get: (f: string) => (f === 'email' ? email : undefined) });
  const db = {
    collection: (name: string) => (name === 'users'
      ? { where: () => ({ get: async () => ({ empty: false, docs: [profile('same', 'a@example.com'), profile('moved', 'a@example.com'), profile('gone', 'a@example.com')] }) }) }
      : { doc: (id: string) => ({ id }) }),
    runTransaction: async (run: (tx: object) => Promise<void>) => run({
      // What the transaction reads is newer than the query.
      getAll: async () => [profile('same', 'a@example.com'), profile('moved', 'b@example.com'), profile('gone', 'a@example.com', false)],
      set: () => undefined, delete: () => undefined, update: (ref: { id: string }) => { updated.push(ref.id); },
    }),
  };
  const POST = routeWith('app/api/unsubscribe/route.ts', {
    'firebase-admin': { getAdminDb: async () => ({ db, FieldValue: { serverTimestamp: () => 'now' } }) },
    'unsubscribe-token': { verifyUnsubscribeToken: () => 'a@example.com' },
    'proof-log-erasure': { suppressionKeyOf: () => 'key' },
  });
  const request = Object.assign(new Request('http://localhost/api/unsubscribe', { method: 'POST', body: JSON.stringify({ t: 'x' }) }), { nextUrl: new URL('http://localhost/api/unsubscribe') });
  expect((await POST(request)).status).toBe(200);
  expect(updated).toEqual(['same']);
});

test('a collected term cannot end or run inside the generated glossary file', () => {
  const rows = ['a`b|${1 + 1}|c\\d', 'plain|$5'];
  expect(new Function(`return \`${templateText(rows)}\`;`)()).toBe(rows.join('\n'));
});
