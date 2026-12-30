'use client';

import React, { useRef } from 'react';
import { useRouter } from 'next/navigation';
import type { UserProfile } from '@/hooks/useUserProfile';
import { OWN_KEY_ACTION, OWN_KEY_HREF, quotaExhausted, quotaSpentSentence, COMMUNITY_QUOTA_FALLBACK } from '@/lib/run-quota-rule';
import { leaveHomeStart, type HomeStartTarget } from '@/lib/home-start-handoff';
import { homeDropText, wt } from '@/lib/workspace-messages';
import { ANALYSED_SOURCE_MAX_BYTES } from '@/lib/source-limit';
import { Card, CardTitle, DropField, Hint, SafeNote, UiButton, WordLink } from '@/components/ui393';

/** Where the own-code start lives; the file goes there, preset (H-O11). */
export const OWN_CODE_START_ROUTE = '/admin/new-project/upload';

/** Where "What happens to your code?" leads: the landing's section on evidence and your code (one section since 23.11.2026). */
export const CODE_SAFETY_HREF = '/#evidence';

/**
 * "Your own program" on the first view: a drop field, "Choose a file" and "Paste the code". Nothing is read here. The
 * file goes on to "Add a program" (`lib/home-start-handoff.ts`), which checks and counts it and says what the start
 * uses before anything runs. The SAP system chosen on this view goes with it.
 */
export function OwnCodeWay({ profile, target }: { profile: UserProfile | null; target?: HomeStartTarget }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const limit = typeof profile?.transformationsLimit === 'number' ? profile.transformationsLimit : COMMUNITY_QUOTA_FALLBACK;

  const go = (files: File[]) => {
    if (files.length === 0) return;
    leaveHomeStart({ kind: 'files', files, target });
    router.push(OWN_CODE_START_ROUTE);
  };
  const paste = () => {
    leaveHomeStart({ kind: 'paste', target });
    router.push(OWN_CODE_START_ROUTE);
  };

  return (
    <Card pad data-home-way="own">
      <CardTitle>{wt('home.ownCard')}</CardTitle>
      {quotaExhausted(profile) ? (
        <Hint>
          <span data-home-own-line="">
            {quotaSpentSentence(limit)}{' '}
            <WordLink href={OWN_KEY_HREF} data-own-key-link="">
              {OWN_KEY_ACTION}
            </WordLink>
          </span>
        </Hint>
      ) : null}
      <DropField
        data-home-drop=""
        title={wt('home.dropWide')}
        text={homeDropText(ANALYSED_SOURCE_MAX_BYTES)}
        onFiles={go}
        actions={
          <>
            <UiButton variant="primary" onClick={() => inputRef.current?.click()} data-home-choose-file="">
              {wt('home.chooseFile')}
            </UiButton>
            <UiButton onClick={paste} data-home-paste="">
              {wt('home.paste')}
            </UiButton>
          </>
        }
      />
      <input
        ref={inputRef}
        type="file"
        accept=".abap,.txt,.zip"
        className="hidden"
        aria-label={wt('home.chooseFile')}
        data-home-file-input=""
        onChange={(e) => {
          go(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
      <SafeNote data-home-safe="">
        {wt('home.safe')} <WordLink href={CODE_SAFETY_HREF}>{wt('home.safeLink')}</WordLink>
      </SafeNote>
    </Card>
  );
}
