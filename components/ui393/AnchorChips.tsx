'use client';

import React, { useEffect, useRef, useState } from 'react';
import { currentAnchorKey, type AnchorRect } from '@/lib/page-anchors';
import { jumpTo } from './Button';

/**
 * The sections of a long page as chips that stay in view under the header (DESIGN.md §2.13). The one being read is
 * filled with ink. A click scrolls there and moves the focus with it. A page with one section shows no chips.
 */
export function AnchorChips({ label, name, items }: { label: string; name: string; items: ReadonlyArray<{ target: string; label: string }> }) {
  const [current, setCurrent] = useState(items[0]?.target ?? null);
  const chosen = useRef<{ target: string; until: number } | null>(null);
  const bar = useRef<HTMLElement>(null);
  const targets = items.map((i) => i.target).join(' ');

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (chosen.current && Date.now() < chosen.current.until) return;
      chosen.current = null;
      const rects: AnchorRect[] = [];
      for (const key of targets.split(' ')) {
        const r = document.getElementById(key)?.getBoundingClientRect();
        if (r) rects.push({ key, top: r.top, bottom: r.bottom, left: r.left });
      }
      const at = currentAnchorKey(rects, 200);
      if (at) setCurrent(at);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    window.addEventListener('scroll', schedule, { passive: true });
    schedule();
    return () => {
      window.removeEventListener('scroll', schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [targets]);

  // On a phone the row scrolls sideways: the chip of the section being read stays in it.
  useEffect(() => {
    const row = bar.current;
    const chip = row?.querySelector<HTMLElement>('[aria-current]');
    if (!row || !chip || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2;
  }, [current]);

  if (items.length < 2) return null;
  return (
    <nav ref={bar} aria-label={label} className="cc-no-print u3-anchors">
      {items.map((i) => (
        <a
          key={i.target}
          href={`#${i.target}`}
          {...{ [`data-${name}`]: i.target }}
          aria-current={i.target === current ? 'location' : undefined}
          onClick={(event) => {
            event.preventDefault();
            chosen.current = { target: i.target, until: Date.now() + 1000 };
            setCurrent(i.target);
            window.history.replaceState(window.history.state, '', `#${i.target}`);
            jumpTo(i.target);
          }}
        >
          {i.label}
        </a>
      ))}
    </nav>
  );
}
