'use client';

import React, { useCallback, useEffect, useId, useState } from 'react';
import CcMessageBox from '@/components/cc/MessageBox';
import { PlainRows, Strip, UiButton, WordLink } from '@/components/ui393';
import { formatTextDate } from '@/lib/format';
import {
  loadAccountOpenInvitations,
  loadOpenInvitations,
  withdrawInvitation,
  type OpenInvitationEntry,
} from '@/lib/project-readers-client';
import { wt, withdrawSentence } from '@/lib/workspace-messages';

/**
 * Invitations nobody has answered yet — owner decision 01.10.2026: while an
 * invitation is unanswered, the person who sent it sees the address, the date
 * it expires, and a way to withdraw it.
 *
 * Two places, one list. In the share dialog it is one project's
 * (`projectId`); in the sharing section of "My workspace" it is every project
 * this account owns, each entry naming its project. Both read from the owner-
 * only routes and render nothing for anyone else — a reader of a shared
 * project gets the routes' 404 and sees no list, so no third party's address
 * reaches them.
 *
 * The withdrawal is the server's (`DELETE …/invitations/{id}`): the link stops
 * working when it returns, and the entry leaves the list because the list is
 * read again, not because this component decided it was gone.
 */
export default function OpenInvitations({
  projectId,
  refreshKey = 0,
  emptyText,
  onCount,
}: {
  /** One project's invitations; omitted for every project this account owns. */
  projectId?: string;
  /** Changes whenever the caller knows the list changed — after a send, say. */
  refreshKey?: number;
  /** Shown when nothing is waiting. Omitted: the section renders nothing. */
  emptyText?: string;
  /** Told how many are waiting, once read. */
  onCount?: (n: number) => void;
}) {
  const [entries, setEntries] = useState<OpenInvitationEntry[] | null>(null);
  const [complete, setComplete] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A withdrawal is not undoable — the link is dead — so it is asked, in a
  // Message Box, like every destructive action (§1.5, §2.6).
  const [asking, setAsking] = useState<OpenInvitationEntry | null>(null);
  // Two of these can stand on one page (the Sharing section and the share
  // dialog); a literal id would label both with the first one's heading.
  const titleId = useId();

  const load = useCallback(
    async () => {
      if (!projectId) return loadAccountOpenInvitations();
      const open = await loadOpenInvitations(projectId);
      return open && { open, complete: true };
    },
    [projectId],
  );

  useEffect(() => {
    let alive = true;
    load()
      .then((list) => {
        if (!alive) return;
        setEntries(list && list.open);
        setComplete(!list || list.complete);
        if (list && onCount) onCount(list.open.length);
      })
      .catch(() => {
        // The token could not be refreshed: a failed read, like any other.
        if (alive) setEntries(null);
      });
    return () => {
      alive = false;
    };
  }, [load, refreshKey, onCount]);

  const withdraw = useCallback(
    async (entry: OpenInvitationEntry) => {
      const owner = projectId ?? entry.projectId;
      if (!owner) return;
      setBusy(entry.id);
      setError(null);
      try {
        await withdrawInvitation(owner, entry.id);
        const list = await load();
        setEntries(list && list.open);
        setComplete(!list || list.complete);
        if (list && onCount) onCount(list.open.length);
      } catch (err) {
        setError(err instanceof Error ? err.message : wt('invites.withdrawFailed'));
      } finally {
        setBusy(null);
      }
    },
    [projectId, load, onCount],
  );

  // Not the owner, or the read failed: no frame and no placeholder.
  if (entries === null) return null;
  if (entries.length === 0 && !emptyText && complete) return null;

  return (
    <section data-open-invitations={projectId ? 'project' : 'account'} aria-labelledby={titleId}>
      <h3 id={titleId} className={projectId ? 'm-0 text-[15px] font-bold text-cc-ink' : 'sr-only'}>
        {wt('invites.waitingTitle')}
      </h3>
      {entries.length === 0 ? (
        <p data-open-invitations-empty="">{emptyText}</p>
      ) : (
        <PlainRows
          items={entries.map((entry) => ({
            key: entry.id,
            data: { 'data-open-invitation': entry.id },
            name:
              entry.projectId && !projectId ? (
                <WordLink href={`/project/${encodeURIComponent(entry.projectId)}`}>{entry.projectName || entry.projectId}</WordLink>
              ) : (
                <span data-open-invitation-email="">{entry.email}</span>
              ),
            text: entry.projectId && !projectId ? <span data-open-invitation-email="">{entry.email}</span> : undefined,
            side: (
              <span data-open-invitation-expires="">
                {wt('invites.expiresOn')} {formatTextDate(entry.expiresAt) ?? entry.expiresAt}
              </span>
            ),
            action: (
              <UiButton
                variant="danger"
                busy={busy === entry.id}
                disabled={busy !== null}
                onClick={() => setAsking(entry)}
                data-open-invitation-withdraw={entry.id}
              >
                {wt('invites.withdraw')}
              </UiButton>
            ),
          }))}
        />
      )}
      {complete ? null : <p data-open-invitations-partial="">{wt('invites.partial')}</p>}
      <CcMessageBox
        open={asking !== null}
        title={wt('invites.withdrawTitle')}
        confirmLabel={wt('invites.withdraw')}
        onConfirm={() => {
          const entry = asking;
          setAsking(null);
          if (entry) void withdraw(entry);
        }}
        onCancel={() => setAsking(null)}
      >
        <p className="m-0">
          {asking ? withdrawSentence(asking.email) : null}
        </p>
      </CcMessageBox>
      {error ? (
        <Strip tone="error" announce>
          {error}
        </Strip>
      ) : null}
    </section>
  );
}
