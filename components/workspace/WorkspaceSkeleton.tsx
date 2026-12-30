import React from 'react';
import { t } from '@/lib/cc-messages';
import { wt } from '@/lib/workspace-messages';
import { Page, PageTop, Placeholder } from '@/components/ui393';

/**
 * What "My workspace" shows while the profile and the programs load (ADR-123): the page heading at its final place, then
 * grey blocks with the final sizes of the opening card, the counts and three program cards. No shimmer (motion only
 * explains a change) and no old page swapped in, so nothing moves when the real content arrives.
 */
export default function WorkspaceSkeleton() {
  return (
    <Page data-workspace-waiting="" data-workspace-skeleton="">
      <p className="sr-only" role="status">
        {wt('ws.loading')}
      </p>
      <PageTop title={t('workspace.title')} />
      <Placeholder heights={[320]} />
      <Placeholder heights={[82]} />
      <Placeholder heights={[430, 430, 430]} />
    </Page>
  );
}
