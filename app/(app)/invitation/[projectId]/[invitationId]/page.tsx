'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { getAuth } from '@/lib/firebase';
import { useAuthWanted } from '@/hooks/useAuthWanted';
import { ArrowRight } from 'lucide-react';
import { signInLinkFor, signUpLinkFor } from '@/lib/return-path';
import { Actions, Card, Hint, KeyValues, Page, PageTop, PlainText, Strip, TextButton, UiButton } from '@/components/ui393';
import { formatTextDate } from '@/lib/format';
import {
  INVITATION_LIMITS_SENTENCE_RECIPIENT,
  INVITATION_SCOPE_SENTENCE_RECIPIENT,
  invitationLinkPath,
} from '@/lib/invitations';

/**
 * The page an invitation link opens — roadmap 5.1 and 5.3.
 *
 * It shows nothing about the project until the server has accepted the
 * invitation, because until then nothing about the reader has been checked. A
 * page that greeted a visitor with "You have been invited to *Migration
 * Contoso GmbH*" before knowing who they are would hand out the customer's name
 * to whoever the link was forwarded to, which is most of what the invitation is
 * supposed to protect.
 *
 * Signed out, it does one thing: send the reader to the ordinary sign-in with
 * `?next=` pointing back here. Registration and sign-in themselves are
 * untouched — the modal simply returns here instead of the dashboard, and the
 * target is validated by `safeReturnPath` on the way in and on the way out.
 */
export default function InvitationPage() {
  const params = useParams<{ projectId: string; invitationId: string }>();
  const projectId = String(params?.projectId ?? '');
  const invitationId = String(params?.invitationId ?? '');
  const here = invitationLinkPath(projectId, invitationId);
  const router = useRouter();

  // Privacy policy section 7: without the signed-in hint the page shows its
  // signed-out state without starting Auth (hooks/useAuthWanted.ts); the sign-in
  // and sign-up links lead on from there. Network capture 09.11.2026.
  const authWanted = useAuthWanted();
  const [authUser, setUser] = useState<User | null>(null);
  const [authChecking, setCheckingAuth] = useState(true);
  const user = authWanted === false ? null : authUser;
  const checkingAuth = authWanted === false ? false : authChecking;
  const [busy, setBusy] = useState(false);
  // Set once the server has accepted: the page is on its way to the project.
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  // The preview remembers whom it was read for: it is shown only to that
  // account, for that invitation. It used to stay on screen after a sign-out
  // or a switch to another account.
  const [preview, setPreview] = useState<{ readFor: string; invitedBy: string; expiresAt: string } | null>(null);
  const previewKey = user ? `${user.uid}|${projectId}|${invitationId}` : null;
  const shownPreview = preview && preview.readFor === previewKey ? preview : null;

  // Signed in: ask who sent it and until when. Any refusal simply leaves the
  // page as it was — the accept button gives the reason when it is pressed.
  useEffect(() => {
    if (!user || !projectId || !invitationId) return;
    let live = true;
    (async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch(`/api/projects/${projectId}/invitations/${invitationId}/accept`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const body = await res.json().catch(() => null);
        if (live && body && typeof body.expiresAt === 'string') {
          setPreview({ readFor: `${user.uid}|${projectId}|${invitationId}`, invitedBy: String(body.invitedBy ?? ''), expiresAt: body.expiresAt });
        }
      } catch {
        /* the preview is a courtesy; its absence is the old page */
      }
    })();
    return () => {
      live = false;
    };
  }, [user, projectId, invitationId]);

  useEffect(() => {
    if (!authWanted) return;
    const auth = getAuth();
    const stop = onAuthStateChanged(auth, (current) => {
      setUser(current);
      setCheckingAuth(false);
    });
    return () => stop();
  }, [authWanted]);

  const accept = useCallback(async () => {
    if (!user) return;
    setBusy(true);
    setError('');
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/projects/${projectId}/invitations/${invitationId}/accept`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(body?.error || 'This invitation could not be opened.'));
        return;
      }
      // Accepting opens the project directly (roadmap 3.0.21 (4)) — no "You now
      // have read access" page and a second click. What the access does not give
      // is said there, by the reader strip on the workspace and every tool. A
      // shared project opens where its owner reads it: in the workspace (3.0.1).
      setOpening(true);
      router.replace(`/project/${projectId}`);
    } catch {
      setError('The invitation could not be opened just now. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }, [user, projectId, invitationId, router]);

  // "Use another account": sign out here, and sign in again with the address
  // the invitation went to — straight back to this page.
  const switchAccount = useCallback(async () => {
    await signOut(getAuth()).catch(() => undefined);
    router.push(signInLinkFor(here));
  }, [router, here]);

  // One card in the look of the signed-in pages (DESIGN.md §2.13): what the link is, whose it is, until when, and the
  // one action.
  return (
    <div className="mx-auto w-full max-w-3xl">
      <Page data-invitation-page="">
        <PageTop title={<span data-invitation-title="">An invitation to read a project</span>} sub="Read access by invitation" />
        <Card pad>
          {opening ? (
            <PlainText role="status">
              <span data-invitation-opening="">Opening the project…</span>
            </PlainText>
          ) : (
            <>
              <PlainText>
                {INVITATION_SCOPE_SENTENCE_RECIPIENT} {INVITATION_LIMITS_SENTENCE_RECIPIENT}
              </PlainText>

              {/* UX-148: whose invitation, and until when — the two facts the mail already gave this address. Only the
                  invited, confirmed account receives them; the project name stays behind acceptance. */}
              {shownPreview ? (
                <div data-invitation-preview className="mt-4">
                  <KeyValues
                    items={[
                      { label: 'Invited by', value: <span data-invitation-inviter>{shownPreview.invitedBy || 'not recorded'}</span> },
                      { label: 'Link expires on', value: <span data-invitation-expires>{formatTextDate(shownPreview.expiresAt) ?? shownPreview.expiresAt}</span> },
                    ]}
                  />
                </div>
              ) : null}

              <Strip title="Bound to one address.">
                This link opens for one account only: the one signed in with the address the invitation was sent to,
                and that address has to be confirmed. Forwarding the link gives nobody anything. There are no public
                links.
              </Strip>

              {checkingAuth ? (
                <PlainText role="status">Checking your session…</PlainText>
              ) : user ? (
                <>
                  <Actions>
                    <UiButton data-invitation-accept="" variant="primary" onClick={accept} busy={busy} disabled={busy}>
                      {busy ? 'Opening…' : 'Open the invitation'}
                    </UiButton>
                  </Actions>
                  {/* Which account is about to open it — the one thing a reader with two addresses needs before a
                      "this invitation is for another address" refusal (roadmap 3.0.21 (4)). */}
                  <Hint>
                    <span data-invitation-account="">
                      Signed in as <b>{user.email ?? 'this account'}</b>
                      {' · '}
                      <TextButton data-invitation-switch="" onClick={() => void switchAccount()}>
                        Use another account
                      </TextButton>
                    </span>
                  </Hint>
                </>
              ) : (
                <>
                  <Actions>
                    <UiButton data-invitation-signin="" href={signInLinkFor(here)} variant="primary" iconEnd={<ArrowRight size={18} aria-hidden={true} />}>
                      Sign in to open it
                    </UiButton>
                    <UiButton data-invitation-signup="" href={signUpLinkFor(here)}>
                      Create an account
                    </UiButton>
                  </Actions>
                  <Hint>
                    No account yet? Create one with the address the invitation was sent to — you come back here
                    afterwards.
                  </Hint>
                </>
              )}

              {error ? (
                <Strip tone="error" announce data-invitation-error="">
                  {error}
                </Strip>
              ) : null}
            </>
          )}
        </Card>
      </Page>
    </div>
  );
}
