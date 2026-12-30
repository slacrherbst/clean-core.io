'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Actions, Card, CardTitle, FieldGap, Hint, PlainRows, Strip, TextField, UiButton } from '@/components/ui393';
import { portfolioApi } from '@/lib/portfolio/client';
import { wt, portfolioReaderSees, portfolioWaitingSince } from '@/lib/workspace-messages';
import { formatTextDate } from '@/lib/format';

/**
 * Sharing a named selection — roadmap 3.0.21 (4): the e-mail-bound read
 * invitation, as for a project. The dialog says what is handed over and what
 * is not (the overview, not the source code) before anything is sent.
 *
 * Sharing never extends silently (owner decision 23.10.2026): each reader and
 * each waiting invitation is listed with how many of the selection's projects
 * it sees, the projects added later are named, and only the owner's explicit
 * "share the added projects" releases them.
 */
export default function SharePanel({ selectionId, names }: { selectionId: string; names: Record<string, string> }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [released, setReleased] = useState(false);
  const [list, setList] = useState<Awaited<ReturnType<typeof portfolioApi.sharing>> | null>(null);

  const reload = useCallback(async () => {
    try {
      setList(await portfolioApi.sharing(selectionId));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [selectionId]);

  // The parent keys this panel by the selection, so a new selection starts
  // from a fresh state; this only loads the list.
  useEffect(() => {
    let live = true;
    portfolioApi
      .sharing(selectionId)
      .then((l) => live && setList(l))
      .catch((err) => live && setError(err instanceof Error ? err.message : String(err)));
    return () => {
      live = false;
    };
  }, [selectionId]);

  const invite = async () => {
    if (!email.trim()) return;
    setBusy(true);
    setError('');
    setSent(false);
    try {
      await portfolioApi.invite(selectionId, email.trim());
      setEmail('');
      setSent(true);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const release = async () => {
    setBusy(true);
    setError('');
    setReleased(false);
    try {
      await portfolioApi.releaseSelection(selectionId);
      setReleased(true);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const total = list?.projectIds.length ?? 0;

  const withdraw = async (invitationId: string) => {
    setError('');
    try {
      await portfolioApi.withdraw(selectionId, invitationId);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const access = (rows: ReadonlyArray<{ id: string; email: string; projectIds: string[]; expiresAt?: string }>) => (
    <PlainRows
      items={rows.map((r) => ({
        key: r.id,
        name: r.email,
        text: (
          <>
            <span data-portfolio-share-sees={r.projectIds.length}>{portfolioReaderSees(r.projectIds.length, total)}</span>
            {r.expiresAt ? ` · ${portfolioWaitingSince(formatTextDate(r.expiresAt) ?? r.expiresAt)}` : null}
          </>
        ),
        action: <UiButton onClick={() => void withdraw(r.id)}>{wt('portfolio.shareWithdraw')}</UiButton>,
      }))}
    />
  );

  return (
    <Card pad data-portfolio-share={selectionId}>
      <CardTitle>{wt('portfolio.shareTitle')}</CardTitle>
      <Hint>
        <b data-portfolio-share-scope="">{wt('portfolio.shareScope')}</b>
      </Hint>
      <Hint>{wt('portfolio.shareLimits')}</Hint>
      <Hint>
        <span data-portfolio-share-snapshot="">{wt('portfolio.shareSnapshot')}</span>
      </Hint>
      <FieldGap>
        <TextField label={wt('portfolio.shareEmail')} type="email" value={email} autoComplete="off" data-portfolio-share-email="" onChange={setEmail} />
      </FieldGap>
      <Actions>
        <UiButton variant="primary" busy={busy} disabled={busy || !email.trim()} onClick={() => void invite()} data-portfolio-share-send="">
          {wt('portfolio.shareSend')}
        </UiButton>
      </Actions>
      {sent ? <Strip tone="success" announce>{wt('portfolio.shareSent')}</Strip> : null}
      {released ? <Strip tone="success" announce>{wt('portfolio.shareReleased')}</Strip> : null}
      {error ? <Strip tone="error" announce>{error}</Strip> : null}
      {list && list.unreleased.length > 0 ? (
        <FieldGap data-portfolio-share-unreleased="">
          <CardTitle>{wt('portfolio.shareUnreleasedTitle')}</CardTitle>
          <PlainRows items={list.unreleased.map((id) => ({ key: id, name: names[id] ?? id }))} />
          {/* Legal texts Fassung 1.1 (privacy policy section 8): releasing is
              sharing, so the reader's view is said here too, object names included. */}
          <Hint>
            <span data-portfolio-share-release-scope="">{wt('portfolio.shareScope')}</span>
          </Hint>
          <Actions>
            <UiButton busy={busy} disabled={busy} onClick={() => void release()} data-portfolio-share-release="">
              {wt('portfolio.shareRelease')}
            </UiButton>
          </Actions>
        </FieldGap>
      ) : null}
      {list && list.waiting.length > 0 ? (
        <FieldGap>
          <CardTitle>{wt('portfolio.shareWaiting')}</CardTitle>
          {access(list.waiting)}
        </FieldGap>
      ) : null}
      {list && list.readers.length > 0 ? (
        <FieldGap>
          <CardTitle>{wt('portfolio.shareReaders')}</CardTitle>
          {access(list.readers)}
        </FieldGap>
      ) : null}
    </Card>
  );
}
