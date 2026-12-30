'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { openAround } from '@/hooks/useFollowHash';
import { useRevealOnHash } from '@/hooks/useRevealOnHash';

/** What a fold says when it must not be overlooked: a card with an icon, a line below its title and a button. */
export interface FoldCall {
  icon: React.ReactNode;
  text: string;
  show: string;
  hide: string;
}

/**
 * One folded line that opens in place. `note` stands at the right end (a count). Several in one card: `FoldList`.
 * With `call` it is a card of its own with a visible button, for a list a reader must not miss.
 * `open` opens it, also later; it never closes what the reader has opened. Its content is always in the page, so a link to a place inside it opens it (`useRevealOnHash`).
 */
export default function Fold({ title, note, call, open, id, onToggle, children, ...data }: { title: React.ReactNode; note?: React.ReactNode; call?: FoldCall; open?: boolean; id?: string; onToggle?: (open: boolean) => void; children: React.ReactNode } & { [data: `data-${string}`]: string | undefined }) {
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
      if (ref.current) openAround(ref.current);
    },
  );
  return (
    <details {...data} ref={ref} id={id} open={atFirst} onToggle={onToggle ? (e) => onToggle(e.currentTarget.open) : undefined} className={call ? 'u3-callfold' : 'u3-fold'}>
      {call ? (
        <summary>
          <span className="u3-tile" data-size="l" aria-hidden={true}>
            {call.icon}
          </span>
          <span>
            <b>{title}</b>
            <small>{call.text}</small>
          </span>
          <span className="u3-btn" data-variant="secondary">
            <span data-when="closed">{call.show}</span>
            <span data-when="open">{call.hide}</span>
            <ChevronDown size={18} aria-hidden={true} />
          </span>
        </summary>
      ) : (
        <summary>
          <ChevronRight size={16} aria-hidden={true} />
          <span>{title}</span>
          {note ? <span>{note}</span> : null}
        </summary>
      )}
      <div>{children}</div>
    </details>
  );
}
