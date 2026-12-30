'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from 'firebase/auth';
import { subscribeToAuth } from '@/lib/auth-subscribe';
import CcButton from '@/components/cc/Button';
import { publicButton } from '@/components/landing/public-button';

const PAIR = 'flex items-center gap-2';
const ON_WIDE = 'max-[479px]:hidden';

/**
 * `signInHref`: where the signed-out button leads. `?auth=signin` on the landing
 * page, which mounts the sign-in dialog; `/?auth=signin` from every other public
 * page, which does not (block D, D.24 — `components/PublicHeader.tsx`).
 */
export default function HeaderAuthButton({ signInHref = '?auth=signin' }: { signInHref?: string } = {}) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isNavigating, setIsNavigating] = useState(false);

  // The Auth SDK arrives after hydration (lib/auth-subscribe.ts); until it
  // has answered, the placeholder below stands, as it always did.
  useEffect(
    () =>
      subscribeToAuth((currentUser) => {
        setUser(currentUser);
        setLoading(false);
      }),
    [],
  );

  const handleGoToWorkspace = () => {
    setIsNavigating(true);
    router.push('/dashboard');
  };

  if (loading) {
    // The signed-out pair, invisible, holds the place until auth has answered: the same width as what replaces it for
    // a signed-out reader, so nothing in the header moves (the landing measures layout shift, CLS 0). Invisible and
    // inert, so neither a click nor a screen reader meets it, and it stands still.
    return (
      <span aria-hidden={true} className={`invisible ${PAIR}`} inert>
        <span className={`${publicButton('ghost', 'sm')} ${ON_WIDE}`}>Sign in</span>
        <span className={publicButton('primary', 'sm')}>Start free</span>
      </span>
    );
  }

  if (user) {
    // Busy on the button that started it (§2.8): the label stays "Go to Workspace" and keeps its width; the indicator
    // follows after 400 ms and a second click is swallowed.
    return (
      <CcButton variant="primary" density="compact" busy={isNavigating} onClick={handleGoToWorkspace}>
        Go to Workspace
      </CcButton>
    );
  }

  // The header offers "Sign in" and "Start free" (owner decision O9, 13.11.2026), since 3.9.3 as the two buttons the
  // accepted mockup shows (ADR-153). Both open the same, unchanged dialog: sign-in and sign-up are one dialog. Below
  // 480 px "Sign in" stands in the menu beside them (`PublicHeader`), so the name of the product stays readable.
  return (
    <span className={PAIR}>
      <Link href={signInHref} data-header-sign-in="" className={`${publicButton('ghost', 'sm')} ${ON_WIDE}`}>
        Sign in
      </Link>
      <Link href={signInHref} data-header-start="" className={publicButton('primary', 'sm')}>
        Start free
      </Link>
    </span>
  );
}
