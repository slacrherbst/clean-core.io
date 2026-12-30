'use client';

import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { getAuth } from '@/lib/firebase';
import { Card, Page, PageTop, PlainText, Strip, UiButton } from '@/components/ui393';
import PortfolioOverview from './PortfolioOverview';
import { portfolioApi, type OverviewState } from '@/lib/portfolio/client';
import { signInLinkFor } from '@/lib/return-path';
import { wt } from '@/lib/workspace-messages';

/**
 * A portfolio overview somebody shared with you — roadmap 3.0.21 (4). Read
 * only; computed on every visit from the projects the owner listed. A project
 * opens from here only if it was shared with you on its own.
 */
export default function PortfolioShared({ selectionId }: { selectionId: string }) {
  const [user, setUser] = useState<User | null>(null);
  const [checked, setChecked] = useState(false);
  const [answer, setAnswer] = useState<OverviewState | null>(null);
  const [error, setError] = useState('');

  useEffect(
    () =>
      onAuthStateChanged(getAuth(), (u) => {
        setUser(u);
        setChecked(true);
      }),
    [],
  );

  useEffect(() => {
    if (!user || !selectionId) return;
    let live = true;
    portfolioApi
      .overview(selectionId)
      .then((a) => live && setAnswer(a))
      .catch((err) => live && setError(err instanceof Error ? err.message : String(err)));
    return () => {
      live = false;
    };
  }, [user, selectionId]);

  return (
    <Page data-cc-portfolio-shared="">
      <div className="print:hidden">
        <PageTop title={`${wt('portfolio.sharedTitle')}${answer?.name ? ` · ${answer.name}` : ''}`} sub={wt('portfolio.sharedLead')} />
      </div>
      {checked && !user ? (
        <Card pad>
          <UiButton href={signInLinkFor(`/portfolio/shared/${selectionId}`)} variant="primary">
            {wt('portfolio.invitationAccept')}
          </UiButton>
        </Card>
      ) : null}
      {error ? <Strip tone="error" announce>{error}</Strip> : null}
      {user && !answer && !error ? <PlainText role="status">{wt('portfolio.viewLoading')}</PlainText> : null}
      {answer ? (
        <div className="mt-5">
          <PortfolioOverview view={answer.view} openable={answer.openable} truncated={answer.truncated} title={answer.name ?? ''} />
        </div>
      ) : null}
    </Page>
  );
}
