'use client';

import React, { useEffect, useMemo, useState } from 'react';
import CcDialog from '@/components/cc/Dialog';
import CcCodeSurface from '@/components/cc/CodeSurface';
import { codeCardLines } from '@/lib/process-map';
import { SHOW_LINES_EVENT } from './lines';

/** Mount once per page, with the program's source: every `LineChip` of the page opens it. */
export default function SourceDialog({ source, fileName }: { source: string | null | undefined; fileName?: string | null }) {
  const [at, setAt] = useState<{ from: number; to: number } | null>(null);
  useEffect(() => {
    const show = (event: Event) => setAt((event as CustomEvent<{ from: number; to: number }>).detail);
    window.addEventListener(SHOW_LINES_EVENT, show);
    return () => window.removeEventListener(SHOW_LINES_EVENT, show);
  }, []);
  const lines = useMemo(() => (at && source ? codeCardLines(source, { lineStart: at.from, lineEnd: at.to }, 8) : []), [at, source]);
  if (!at) return null;
  const title = at.to > at.from ? `Program lines ${at.from} to ${at.to}` : `Program line ${at.from}`;
  return (
    <CcDialog open onClose={() => setAt(null)} title={title} lead={fileName ?? undefined} placement="side" size="wide" data-u3-source={`${at.from}-${at.to}`}>
      {lines.length ? (
        <CcCodeSurface lines={lines} label={title} />
      ) : (
        <p className="m-0">The program text is not available here, so these lines cannot be shown.</p>
      )}
    </CcDialog>
  );
}
