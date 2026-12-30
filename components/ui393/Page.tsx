'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { CircleAlert, CircleCheck, Info, ShieldCheck, TriangleAlert } from 'lucide-react';
import { Actions } from './Button';

type Data = { [data: `data-${string}`]: string | undefined };

/** The frame of a page that is no tool of a program: My workspace, Add a program, Profile settings. A tool uses `StageFrame`. */
export function Page({ children, ...data }: { children: React.ReactNode } & Data) {
  return (
    <div {...data} className="cc u3 u3-page">
      {children}
    </div>
  );
}

/** The heading row of a list page: the page's name, one line under it, its actions at the right. Carries the `h1`. */
export function PageTop({ title, sub, actions, ...data }: { title: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode } & Data) {
  return (
    <div {...data} className="u3-top">
      <div>
        <h1 data-stage-title="" className="u3-top-h1">
          {title}
        </h1>
        {sub ? <p>{sub}</p> : null}
      </div>
      {actions ? <Actions>{actions}</Actions> : null}
    </div>
  );
}

/**
 * The opening card with something else than a list of facts at the right: a map, a progress, what else waits.
 * `level={2}` where the page has its `h1` above (`PageTop`).
 */
export function OpeningWith({
  eyebrow,
  title,
  lead,
  actions,
  level = 1,
  children,
  ...data
}: { eyebrow?: React.ReactNode; title: React.ReactNode; lead?: React.ReactNode; actions?: React.ReactNode; level?: 1 | 2; children: React.ReactNode } & Data) {
  const Title = level === 1 ? 'h1' : 'h2';
  return (
    <div {...data} data-u3-opening="" className="u3-card u3-open">
      <div className="u3-say">
        {eyebrow ? <p className="u3-eyebrow">{eyebrow}</p> : null}
        <Title data-stage-title={level === 1 ? '' : undefined} className="u3-h1">
          {title}
        </Title>
        {lead ? <div className="u3-lead">{lead}</div> : null}
        {actions ? <Actions>{actions}</Actions> : null}
      </div>
      <div className="u3-facts u3-aside">{children}</div>
    </div>
  );
}

/** A heading with links and their reasons, in the right half of the opening card. */
export function Waiting({ title, items }: { title: string; items: ReadonlyArray<{ key: string; link: React.ReactNode; why: string }> }) {
  if (!items.length) return null;
  return (
    <div className="u3-waiting">
      <h2>{title}</h2>
      <ul>
        {items.map((i) => (
          <li key={i.key}>
            {i.link} {i.why}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The steps of something that runs: done is filled, the running one turns. */
export function Progress({ title, steps, note }: { title: string; steps: ReadonlyArray<{ key: string; icon: React.ReactNode; title: string; text?: string; state: 'done' | 'now' | 'todo' }>; note?: React.ReactNode }) {
  return (
    <>
      <h2>{title}</h2>
      <ul>
        {steps.map((s) => (
          <li key={s.key} aria-current={s.state === 'now' ? 'step' : undefined}>
            <span className="u3-round" data-state={s.state}>
              {s.icon}
            </span>
            <span>
              <b>{s.title}</b>
              {s.text ? <small>{s.text}</small> : null}
            </span>
          </li>
        ))}
      </ul>
      {note ? <p className="u3-mapcap">{note}</p> : null}
    </>
  );
}

export type StripTone = 'info' | 'warning' | 'error' | 'success';
const STRIP_ICON = { info: Info, warning: TriangleAlert, error: CircleAlert, success: CircleCheck } as const;
const STRIP_STATE = { info: 'information', warning: 'warning', error: 'error', success: 'success' } as const;

/**
 * A notice in its place: what happened in bold, what it means, what to do about it. `announce` only for a strip that
 * answers an action: it takes the focus once (DESIGN.md §2.6).
 */
export function Strip({
  tone = 'info',
  icon,
  title,
  children,
  actions,
  announce = false,
  ...data
}: { tone?: StripTone; icon?: React.ReactNode; title?: React.ReactNode; children?: React.ReactNode; actions?: React.ReactNode; announce?: boolean } & Data) {
  const ref = useRef<HTMLDivElement>(null);
  const Icon = STRIP_ICON[tone];
  useEffect(() => {
    if (announce) ref.current?.focus();
  }, [announce]);
  return (
    <div
      {...data}
      ref={ref}
      data-cc-message-strip={STRIP_STATE[tone]}
      role={tone === 'error' ? 'alert' : 'status'}
      tabIndex={announce ? -1 : undefined}
      data-tone={tone}
      className="u3-strip"
    >
      {icon ?? <Icon size={24} aria-hidden={true} />}
      <div>
        {title ? <b>{title}</b> : null}
        {children ? <div className="u3-strip-text">{children}</div> : null}
      </div>
      {actions ? <Actions>{actions}</Actions> : null}
    </div>
  );
}

/** The map of a program in the opening card, with what it shows under it. A link where it can be opened. */
export function MapFrame({ href, label, caption, children, ...data }: { href?: string; label?: string; caption: React.ReactNode; children: React.ReactNode } & Data) {
  return (
    <div>
      {href ? (
        <Link {...data} href={href} aria-label={label} className="u3-mapframe">
          {children}
        </Link>
      ) : (
        <div className="u3-mapframe">{children}</div>
      )}
      <p className="u3-mapcap">{caption}</p>
    </div>
  );
}

/** A link inside a sentence or a row. */
export function WordLink({ href, onClick, external = false, newTab = false, label, children, ...data }: { href: string; onClick?: () => void; external?: boolean; newTab?: boolean; label?: string; children: React.ReactNode } & Data) {
  if (external || /^(https?:|mailto:|#)/.test(href))
    return (
      <a {...data} href={href} onClick={onClick} aria-label={label} target={newTab || href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="u3-a">
        {children}
      </a>
    );
  return (
    <Link {...data} href={href} onClick={onClick} aria-label={label} className="u3-a">
      {children}
    </Link>
  );
}

/** Program lines named where the program text is not on the page: the same mark as a `LineChip`, without the click. */
export function LineMark({ children }: { children: string }) {
  return (
    <span className="u3-line" data-anchor={children}>
      {children}
    </span>
  );
}

/** One calm line about what happens with the code, under a control. */
export function SafeNote({ children, ...data }: { children: React.ReactNode } & Data) {
  return (
    <p {...data} className="u3-safe">
      <ShieldCheck size={18} aria-hidden={true} />
      <span>{children}</span>
    </p>
  );
}

/** Grey blocks where cards will stand, one row, each with the height of what replaces it. */
export function Placeholder({ heights }: { heights: readonly number[] }) {
  return (
    <div aria-hidden={true} className="u3-wait" style={{ '--u3-n': heights.length } as React.CSSProperties}>
      {heights.map((h, i) => (
        <span key={i} style={{ height: `${h}px` }} />
      ))}
    </div>
  );
}
