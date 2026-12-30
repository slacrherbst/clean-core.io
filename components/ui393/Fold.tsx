'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useRevealOnHash } from '@/hooks/useRevealOnHash';

/**
 * One folded line that opens in place. `note` stands at the right end (a count). Several in one card: `FoldList`.
 * `open` opens it, also later; it never closes what the reader has opened. Its content is always in the page, so a link to a place inside it opens it (`useRevealOnHash`).
 */
export default function Fold({ title, note, open, id, onToggle, children, ...data }: { title: React.ReactNode; note?: React.ReactNode; open?: boolean; id?: string; onToggle?: (open: boolean) => void; children: React.ReactNode } & { [data: `data-${string}`]: string | undefined }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [atFirst] = useState(open);
  useEffect(() => {
    if (open && ref.current) ref.current.open = true;
  }, [open]);
  useRevealOnHash(
    (place) => {
      const at = document.getElementById(place);
      return at !== null && ref.current !== null && ref.current.contains(at);
    },
    () => {
      if (ref.current) ref.current.open = true;
    },
  );
  return (
    <details {...data} ref={ref} id={id} open={atFirst} onToggle={onToggle ? (e) => onToggle(e.currentTarget.open) : undefined} className="u3-fold">
      <summary>
        <ChevronRight size={16} aria-hidden={true} />
        <span>{title}</span>
        {note ? <span>{note}</span> : null}
      </summary>
      <div>{children}</div>
    </details>
  );
}
