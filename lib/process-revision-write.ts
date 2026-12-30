import type { DocumentReference, Transaction } from 'firebase-admin/firestore';
import { PROCESS_REVISION_COLLECTION, type RevisionAccount } from '@/lib/process-revisions';

/**
 * Writing one revision of a process, and what a reader is told about its author.
 */

/**
 * Revisions one project keeps. A modelling session saves a few dozen drawings, so
 * this is far above any project seen; at the largest drawing it bounds a project's
 * history to a few hundred megabytes instead of leaving it open.
 */
export const REVISIONS_PER_PROJECT = 500;

/** `written`, `exists` when the number is taken, `gone` when the project is no longer there or no longer this account's. */
export type RevisionWrite = 'written' | 'exists' | 'gone';

type Db = { collection(name: string): any; runTransaction<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> };

/**
 * Creates revision `revision` in one transaction with the project it belongs to:
 * a project deleted in the meantime gets no document beneath it, and a revision
 * that exists is never written again.
 */
export async function createRevision(
  db: Db,
  owner: { projectId: string; uid: string },
  revision: number,
  data: Record<string, unknown>,
): Promise<RevisionWrite> {
  const projectRef: DocumentReference = db.collection('projects').doc(owner.projectId);
  const ref = projectRef.collection(PROCESS_REVISION_COLLECTION).doc(String(revision));
  return db.runTransaction(async (tx) => {
    const project = await tx.get(projectRef);
    if (!project.exists || (project.data() as { userId?: unknown } | undefined)?.userId !== owner.uid) return 'gone';
    if ((await tx.get(ref)).exists) return 'exists';
    tx.create(ref, data);
    return 'written';
  });
}

/** What an invited reader sees of the account that saved a revision: the name, never the address. */
export function accountForReader(account: RevisionAccount): RevisionAccount {
  const named = account.name !== '' && account.name !== account.email && !account.name.includes('@');
  return { uid: account.uid, name: named ? account.name : 'the project owner', email: '' };
}
