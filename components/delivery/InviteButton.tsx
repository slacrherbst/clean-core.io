'use client';

import React, { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import InviteReaderDialog from '@/components/InviteReaderDialog';
import { UiButton } from '@/components/ui393';
import { getAuth } from '@/lib/firebase';

/** "Invite someone to read" in Delivery's closing card: the invitation dialog of the tool bar, for the owner only. */
export default function InviteButton({ projectId, project, primary = false }: { projectId: string; project: { userId?: string | null; name?: string }; primary?: boolean }) {
  const [uid, setUid] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      return getAuth().onAuthStateChanged((user) => setUid(user?.uid ?? null));
    } catch {
      return undefined;
    }
  }, []);
  // A reader cannot invite, and a button the server would refuse is not offered.
  if (!project.userId || uid !== project.userId) return null;
  return (
    <>
      <UiButton variant={primary ? 'primary' : 'secondary'} icon={<UserPlus size={20} aria-hidden={true} />} onClick={() => setOpen(true)} data-delivery-invite="">
        Invite someone to read
      </UiButton>
      {open ? <InviteReaderDialog projectId={projectId} projectName={project.name ?? projectId} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
