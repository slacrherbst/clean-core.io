'use client';

import React, { useEffect, useState } from 'react';
import CcDialog from '@/components/cc/Dialog';
import UiButton from './Button';
import { signInLinkFor, signUpLinkFor } from '@/lib/return-path';
import { SIGN_IN_EVENT } from './lines';

/**
 * "Sign in to do this": the one answer to every action that needs an account on a page without one (the demo).
 * Mounted by `StageFrame`; a button asks for it with `account`.
 */
export default function SignInToDo() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(SIGN_IN_EVENT, show);
    return () => window.removeEventListener(SIGN_IN_EVENT, show);
  }, []);
  return (
    <CcDialog
      open={open}
      onClose={() => setOpen(false)}
      title="Sign in to do this"
      data-u3-sign-in=""
      actions={
        <>
          <UiButton variant="secondary" href={signUpLinkFor('/dashboard?from=demo')}>
            Create a free account
          </UiButton>
          <UiButton variant="primary" href={signInLinkFor('/dashboard?from=demo')}>
            Sign in
          </UiButton>
        </>
      }
    >
      <p className="m-0">This is the example, and it is the same for everybody, so nothing can be changed or saved here. With an account you do this with your own program.</p>
    </CcDialog>
  );
}
