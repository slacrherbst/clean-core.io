'use client';

import { useState } from 'react';
import { Hint, SavedNote, Strip, Switch, SwitchRows, WordLink, type SwitchRow } from '@/components/ui393';
import CcDateText from '@/components/cc/DateText';
import { getAuth } from '@/lib/firebase';
import type { CommunityMailConsent } from '@/lib/community-mail';

/**
 * The consent to community mail — surveys and community updates.
 *
 * Owner decision of 30.09.2026: such mail goes only
 * to an account that switched it on here. Off by default, and nothing at
 * sign-up sets it.
 *
 * A switch, not a checkbox: it is saved the moment it is flipped
 * (`POST /api/community-mail`), which is the switch contract of DESIGN.md §2.7.
 * The server writes `users/{uid}.communityMail` — the field is not one a
 * browser may write (`firestore.rules`, `userClientUpdateKeys()`). The profile
 * listener on /settings then carries the stored state back in through
 * `consent`; until it does, the answer of the POST is shown.
 *
 * `more`: the other small switches of the section, in the same card.
 */
export default function CommunityMailCard({ consent, more = [] }: { consent?: CommunityMailConsent | null; more?: readonly SwitchRow[] }) {
  const stored = consent?.optIn === true;
  // The POST's answer, with the stored value it was given against.
  const [answered, setAnswered] = useState<{ value: boolean; against: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  // The POST's answer until the profile listener has moved at all; from then
  // on the stored value decides, whoever changed it (an unsubscribe link
  // opened in another tab withdraws the consent too).
  const on = answered !== null && answered.against === stored ? answered.value : stored;

  const toggle = async () => {
    const next = !on;
    setError('');
    setSaved(false);
    setSaving(true);
    try {
      const user = getAuth().currentUser;
      if (!user) throw new Error('Sign in again to change this setting.');
      const idToken = await user.getIdToken();
      const res = await fetch('/api/community-mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ optIn: next }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body.optIn !== next) throw new Error(body.error || 'The setting could not be saved.');
      setAnswered({ value: next, against: stored });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const since = on ? consent?.consentedAt : consent?.withdrawnAt;

  return (
    <>
      {error ? (
        <Strip tone="error" title="The setting was not saved." announce>
          {error}
        </Strip>
      ) : null}
      <SwitchRows
        data-community-mail-card=""
        rows={[
          {
            key: 'community-mail',
            title: 'Send me surveys and community updates',
            data: { 'data-community-mail-on': on ? 'true' : 'false' },
            text: (
              <>
                Surveys about what to build next and the occasional community update. We send them only if you switch
                this on, and you can switch it off here or with the unsubscribe link in any of those mails. Mails about
                your own account — confirmations, invitations you send, security notices — are not affected. Details in
                the <WordLink href="/datenschutz">privacy policy</WordLink>.
              </>
            ),
            note: (
              <>
                <Hint>
                  {since ? (
                    <>
                      {on ? 'Switched on' : 'Switched off'} <CcDateText value={since} format="text" />
                    </>
                  ) : (
                    'Off unless you switch it on.'
                  )}
                </Hint>
                <SavedNote saving={saving} saved={saved} on={on} />
              </>
            ),
            control: <Switch label="Send me surveys and community updates" checked={on} onChange={() => void toggle()} disabled={saving} />,
          },
          ...more,
        ]}
      />
    </>
  );
}
