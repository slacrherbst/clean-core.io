import React, { forwardRef } from 'react';
import Link from 'next/link';
import { Ellipsis } from 'lucide-react';

type Data = { [data: `data-${string}`]: string | undefined };

/** The three dots of a card or a row. `MenuPanel` stands beside it while it is open; the caller owns state and place. */
export const MenuButton = forwardRef<HTMLButtonElement, { label: string; open: boolean; controls: string; onClick: () => void } & Data>(function MenuButton({ label, open, controls, onClick, ...data }, ref) {
  return (
    <button {...data} ref={ref} type="button" aria-label={label} aria-expanded={open} aria-controls={open ? controls : undefined} onClick={onClick} className="u3-dots">
      <Ellipsis size={18} aria-hidden={true} />
    </button>
  );
});

export const MenuPanel = forwardRef<HTMLSpanElement, { id: string; at: { top: number; right: number } | null; children: React.ReactNode } & Data>(function MenuPanel({ id, at, children, ...data }, ref) {
  return (
    <span {...data} ref={ref} id={id} className="u3-menu" style={at ? { top: `${at.top}px`, right: `${at.right}px` } : undefined}>
      {children}
    </span>
  );
});

export function MenuItem({ icon, href, onClick, danger = false, children, ...data }: { icon: React.ReactNode; href?: string; onClick: () => void; danger?: boolean; children: React.ReactNode } & Data) {
  if (href)
    return (
      <Link {...data} href={href} onClick={onClick} className="u3-menuitem">
        {icon}
        {children}
      </Link>
    );
  return (
    <button {...data} type="button" onClick={onClick} data-danger={danger ? '' : undefined} className="u3-menuitem">
      {icon}
      {children}
    </button>
  );
}
