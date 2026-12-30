'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LoaderCircle } from 'lucide-react';
import { SIGN_IN_EVENT } from './lines';

type Data = { [data: `data-${string}`]: string | undefined };

export interface UiButtonProps extends Data {
  /** `primary`: the one main action of a card. `secondary`: the way beside it. `ghost`: cancel and side actions.
   *  `danger`: it cannot be undone. */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: React.ReactNode;
  iconEnd?: React.ReactNode;
  /** With it the control is a link. */
  href?: string;
  /** Scrolls to the element with this id (moves the focus there). */
  jump?: string;
  onClick?: (event: React.MouseEvent<HTMLElement>) => void;
  /** The action writes, signs or calls a model: in the demo the click opens "Sign in to do this" instead. */
  account?: boolean;
  disabled?: boolean;
  busy?: boolean;
  type?: 'button' | 'submit';
  label?: string;
  /** The id of the form it submits, where the button stands outside it. */
  form?: string;
  /** The id of the text that explains the action. */
  describedBy?: string;
  children: React.ReactNode;
}

/** Pages under /demo have no account and no project behind them. */
export function useIsDemo(): boolean {
  return (usePathname() ?? '').startsWith('/demo');
}

export function jumpTo(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
}

export default function UiButton(props: UiButtonProps) {
  const { variant = 'ghost', icon, iconEnd, href, jump, onClick, account = false, disabled = false, busy = false, type = 'button', label, describedBy, form, children } = props;
  const data: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(props)) if (k.startsWith('data-')) data[k] = v as string | undefined;
  const held = useIsDemo() && account;
  const click = (event: React.MouseEvent<HTMLElement>) => {
    if (held) {
      event.preventDefault();
      window.dispatchEvent(new Event(SIGN_IN_EVENT));
      return;
    }
    if (busy) return event.preventDefault();
    if (jump) jumpTo(jump);
    onClick?.(event);
  };
  const inner = (
    <>
      {busy ? <LoaderCircle size={20} aria-hidden={true} className="animate-spin" /> : icon}
      {children}
      {iconEnd}
    </>
  );
  if (href && !held && !disabled) {
    return (
      <Link {...data} href={href} onClick={onClick} aria-label={label} data-variant={variant} className="u3-btn">
        {inner}
      </Link>
    );
  }
  return (
    <button {...data} type={type} form={form} onClick={click} disabled={disabled} aria-busy={busy || undefined} aria-label={label} aria-describedby={describedBy} data-variant={variant} className="u3-btn">
      {inner}
    </button>
  );
}

/** The buttons of a card on one row; on a phone the row wraps. */
export function Actions({ children }: { children: React.ReactNode }) {
  return <div className="u3-acts">{children}</div>;
}

/** A small control of a tool bar inside a card: zoom, filter, print. */
export function ChipButton({
  icon,
  pressed,
  onClick,
  href,
  label,
  children,
  ...data
}: { icon?: React.ReactNode; pressed?: boolean; onClick?: () => void; href?: string; label?: string; children: React.ReactNode } & Data) {
  if (href)
    return (
      <Link {...data} href={href} aria-label={label} className="u3-chipbtn">
        {icon}
        {children}
      </Link>
    );
  return (
    <button {...data} type="button" onClick={onClick} aria-pressed={pressed} aria-label={label} className="u3-chipbtn">
      {icon}
      {children}
    </button>
  );
}

/** An action written as an underlined word. */
export function TextButton({ onClick, label, disabled, children, ...data }: { onClick: () => void; label?: string; disabled?: boolean; children: React.ReactNode } & Data) {
  return (
    <button {...data} type="button" onClick={onClick} aria-label={label} disabled={disabled} className="u3-link">
      {children}
    </button>
  );
}
