import { readFileSync } from 'fs';
import { expect, test } from '@playwright/test';
import { accountForReader, createRevision, REVISIONS_PER_PROJECT } from '../lib/process-revision-write';
import { revisionOutcomeSentence, SAVE_REVISION_REFUSALS } from '../lib/process-revisions-client';

/** A revision is written together with its project, up to a bound, and a reader sees the name of its author. */
function fakeDb(docs: Record<string, Record<string, unknown>>) {
  const at = (path: string) => ({
    path,
    collection: (name: string) => ({ doc: (id: string) => at(`${path}/${name}/${id}`) }),
  });
  return {
    docs,
    collection: (name: string) => ({ doc: (id: string) => at(`${name}/${id}`) }),
    runTransaction: async (fn: (tx: any) => Promise<any>) =>
      fn({
        get: async (ref: { path: string }) => ({ exists: ref.path in docs, data: () => docs[ref.path] }),
        create: (ref: { path: string }, data: Record<string, unknown>) => { docs[ref.path] = data; },
      }),
  };
}
const OWNER = { projectId: 'p1', uid: 'u1' };

test('a revision is created once, and only under a project that is still there', async () => {
  const db = fakeDb({ 'projects/p1': { userId: 'u1' } });
  expect(await createRevision(db, OWNER, 2, { a: 1 })).toBe('written');
  expect(await createRevision(db, OWNER, 2, { a: 2 })).toBe('exists');
  expect(db.docs['projects/p1/process_revisions/2']).toEqual({ a: 1 });

  const gone = fakeDb({});
  expect(await createRevision(gone, OWNER, 2, { a: 1 })).toBe('gone');
  expect(Object.keys(gone.docs)).toEqual([]);
  expect(await createRevision(fakeDb({ 'projects/p1': { userId: 'u2' } }), OWNER, 2, {})).toBe('gone');
});

test('a reader sees a name and no address', () => {
  expect(accountForReader({ uid: 'u', name: 'Ada Lovelace', email: 'ada@example.org' })).toEqual({ uid: 'u', name: 'Ada Lovelace', email: '' });
  expect(accountForReader({ uid: 'u', name: 'ada@example.org', email: 'ada@example.org' })).toEqual({ uid: 'u', name: 'the project owner', email: '' });
});

test('the route writes through the transaction, holds the bound and answers a reader through the view', () => {
  const route = readFileSync('app/api/projects/[projectId]/process-revisions/route.ts', 'utf8');
  expect(route.match(/createRevision\(db, gate/g)).toHaveLength(2);
  expect(route).not.toContain('.create({');
  expect(route).toContain('latest.revision >= REVISIONS_PER_PROJECT');
  expect(route.match(/forCaller\(gate, /g)).toHaveLength(2);
  expect(REVISIONS_PER_PROJECT).toBe(500);
});

test('the bound has a sentence of its own', () => {
  expect(SAVE_REVISION_REFUSALS).toContain('revision-limit');
  expect(revisionOutcomeSentence({ ok: false, code: 'revision-limit', error: '', status: 409 })).toContain('nothing was saved');
});
