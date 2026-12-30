import { INVITATION_COLLECTION } from '@/lib/invitations';
import { openInvitationsOf, type OpenInvitation } from '@/lib/open-invitations';

/**
 * Every open invitation on the projects one account owns, read for `GET /api/invitations`.
 *
 * Projects are read a page at a time, in document order, up to a number no account comes near. An account beyond it is
 * told so (`complete: false`), never answered with a list that looks whole; each project's own list
 * (`GET /api/projects/{projectId}/invitations`) is not affected.
 */
export const PROJECTS_PER_PAGE = 100;
export const PROJECT_PAGES_PER_REQUEST = 20;

export interface AccountOpenInvitation extends OpenInvitation {
  projectId: string;
  projectName: string;
}

interface DocLike {
  id: string;
  data: () => Record<string, unknown>;
}

interface QueryLike {
  limit(n: number): QueryLike;
  startAfter(doc: DocLike): QueryLike;
  get(): Promise<{ docs: DocLike[] }>;
}

export interface AccountInvitationStore {
  collection(name: string): {
    where(field: string, op: '==', value: string): QueryLike;
    doc(id: string): { collection(name: string): { get(): Promise<{ docs: DocLike[] }> } };
  };
}

export async function readAccountInvitations(
  db: AccountInvitationStore,
  uid: string,
  bounds: { perPage?: number; pages?: number } = {},
): Promise<{ open: AccountOpenInvitation[]; complete: boolean }> {
  const perPage = bounds.perPage ?? PROJECTS_PER_PAGE;
  const pages = bounds.pages ?? PROJECT_PAGES_PER_REQUEST;
  const owned = db.collection('projects').where('userId', '==', uid);
  const open: AccountOpenInvitation[] = [];
  let last: DocLike | null = null;
  let complete = false;
  for (let n = 0; n < pages && !complete; n += 1) {
    const page = await (last ? owned.startAfter(last) : owned).limit(perPage).get();
    await Promise.all(
      page.docs.map(async (project) => {
        const snap = await db.collection('projects').doc(project.id).collection(INVITATION_COLLECTION).get();
        const projectName = String((project.data() || {}).name ?? '');
        for (const invitation of openInvitationsOf(snap.docs, project.id)) open.push({ ...invitation, projectId: project.id, projectName });
      }),
    );
    complete = page.docs.length < perPage;
    last = page.docs[page.docs.length - 1] ?? last;
  }
  // The last page was full: whether a further project exists decides if the list is whole.
  if (!complete && last) complete = (await owned.startAfter(last).limit(1).get()).docs.length === 0;
  open.sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  return { open, complete };
}
