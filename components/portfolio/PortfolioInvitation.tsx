'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ArrowRight } from 'lucide-react';
import { getAuth } from '@/lib/firebase';
import { useAuthWanted } from '@/hooks/useAuthWanted';
import { Actions, Card, Page, PageTop, PlainText, Strip, UiButton } from '@/components/ui393';
import { portfolioApi } from '@/lib/portfolio/client';
import { portfolioInvitationLinkPath, PORTFOLIO_LIMITS_SENTENCE_RECIPIENT, PORTFOLIO_SCOPE_SENTENCE_RECIPIENT } from '@/lib/portfolio/invitation-email';
import { signInLinkFor } from '@/lib/return-path';
import { formatTextDate } from '@/lib/format';
import { wt } from '@/lib/workspace-messages';

/**
 * The page a portfolio invitation link opens — roadmap 3.0.21 (4), the shape
 * of the project invitation page: nothing about the portfolio until the server
 * accepted the invitation for this signed-in, confirmed address; signed out it
 * sends the reader to sign-in and back here.
 */
export default function PortfolioInvitation({ selectionId, invitationId }: { selectionId: string; invitationId: string }) {
  // Privacy policy section 7: without the signed-in hint the page shows its
  // signed-out state without starting Auth (hooks/useAuthWanted.ts). Network capture 09.11.2026.
  const authWanted = useAuthWanted();
  const [authUser, setUser] = useState<User | null>(null);
  const [authChecked, setChecked] = useState(false);
  const user = authWanted === false ? null : authUser;
  const checked = authWanted === false ? true : authChecked;
  const [preview, setPreview] = useState<{ for: string; invitedBy: string; expiresAt: string } | null>(null);
  const [accepted, setAccepted] = useState<{ for: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = user ? `${user.uid}|${selectionId}|${invitationId}` : null;

  useEffect(() => {
    if (!authWanted) return;
    return onAuthStateChanged(getAuth(), (u) => {
      setUser(u);
      setChecked(true);
    });
  }, [authWanted]);

  useEffect(() => {
    if (!user) return;
    let live = true;
    portfolioApi
      .previewInvitation(selectionId, invitationId)
      .then((p) => live && setPreview({ for: `${user.uid}|${selectionId}|${invitationId}`, ...p }))
      .catch(() => {
        /* a courtesy; the button gives the reason */
      });
    return () => {
      live = false;
    };
  }, [user, selectionId, invitationId]);

  const accept = useCallback(async () => {
    if (!user) return;
    setBusy(true);
    setError('');
    try {
      await portfolioApi.acceptInvitation(selectionId, invitationId);
      setAccepted({ for: `${user.uid}|${selectionId}|${invitationId}` });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [user, selectionId, invitationId]);

  const shownPreview = preview && preview.for === key ? preview : null;
  const isAccepted = accepted && accepted.for === key;

  const arrow = <ArrowRight size={18} aria-hidden={true} />;
  return (
    <div className="mx-auto w-full max-w-3xl">
      <Page data-portfolio-invitation="">
        <PageTop title={wt('portfolio.invitationTitle')} />
        <Card pad>
          <PlainText>
            {PORTFOLIO_SCOPE_SENTENCE_RECIPIENT} {PORTFOLIO_LIMITS_SENTENCE_RECIPIENT}
          </PlainText>
          {shownPreview ? (
            <PlainText>
              <b data-portfolio-invitation-preview="">
                {shownPreview.invitedBy} · {formatTextDate(shownPreview.expiresAt) ?? shownPreview.expiresAt}
              </b>
            </PlainText>
          ) : null}
          {!isAccepted && !checked ? (
            <PlainText role="status">{wt('portfolio.invitationOpening')}</PlainText>
          ) : (
            <Actions>
              {isAccepted ? (
                <UiButton href={`/portfolio/shared/${selectionId}`} variant="primary" iconEnd={arrow}>
                  {wt('portfolio.invitationAccept')}
                </UiButton>
              ) : user ? (
                <UiButton variant="primary" busy={busy} disabled={busy} onClick={() => void accept()} data-portfolio-invitation-accept="">
                  {wt('portfolio.invitationAccept')}
                </UiButton>
              ) : (
                <UiButton href={signInLinkFor(portfolioInvitationLinkPath(selectionId, invitationId))} variant="primary" iconEnd={arrow}>
                  {wt('portfolio.invitationAccept')}
                </UiButton>
              )}
            </Actions>
          )}
          {error ? <Strip tone="error" announce>{error}</Strip> : null}
        </Card>
      </Page>
    </div>
  );
}
