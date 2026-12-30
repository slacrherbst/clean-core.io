import React from 'react';
import Link from 'next/link';
import { Briefcase, CodeXml, Landmark } from 'lucide-react';
import Fold from './Fold';
import { FoldList, Pill } from './Parts';

/**
 * Parts of the kit the public pages need beside the ones of the tools (3.9.3, ADR-155). The look is `public.css`; a
 * page never writes a `u3-*` class of its own.
 */

/** What Business, IT and Management each find in a section: one line each, never a gate. */
export function ForReaders({ business, it, management }: { business: React.ReactNode; it: React.ReactNode; management: React.ReactNode }) {
  const rows = [
    { who: 'Business', text: business, icon: <Briefcase size={18} aria-hidden={true} /> },
    { who: 'IT', text: it, icon: <CodeXml size={18} aria-hidden={true} /> },
    { who: 'Management', text: management, icon: <Landmark size={18} aria-hidden={true} /> },
  ];
  return (
    <ul className="u3-card u3-readers" aria-label="What each reader finds here">
      {rows.map((r) => (
        <li key={r.who}>
          <span>{r.icon}</span>
          <span>
            <b>{r.who}</b>
            {r.text}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The dense facts of a section, one click down, marked "For IT". */
export function ForItFold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <FoldList>
      <Fold
        title={
          <span className="u3-foldname">
            <Pill tone="info">For IT</Pill> {title}
          </span>
        }
      >
        <div className="u3-prose">{children}</div>
      </Fold>
    </FoldList>
  );
}

/** The ways on from a section, in one row under it. */
export function LinkRow({ children }: { children: React.ReactNode }) {
  return <p className="u3-linkrow">{children}</p>;
}

/** The program line of a statement where there is no source to open: the same chip as in the tools, not a button. */
export function LineMark({ line }: { line: number | string }) {
  return <span className="u3-line">L{line}</span>;
}

const LEVEL_TONE = { A: 'info', B: 'neutral', C: 'warning', D: 'error' } as const;

/** The mark of a clean core level before a row that names it: the letter in the colour it has everywhere (ADR-024). */
export function LevelMark({ value }: { value: 'A' | 'B' | 'C' | 'D' }) {
  return (
    <span className="u3-mark" data-size="l" data-tone={LEVEL_TONE[value]} data-cc-identifier="clean-core-level" data-cc-value={value} aria-hidden={true}>
      {value}
    </span>
  );
}

/** Cards that link to a section or a page, side by side in one frame. */
export function LinkStrip({ items }: { items: ReadonlyArray<{ href: string; icon: React.ReactNode; title: React.ReactNode; text: string; data?: Record<`data-${string}`, string> }> }) {
  return (
    <ul className="u3-play u3-linkstrip">
      {items.map((i) => (
        <li key={i.href}>
          <a href={i.href} {...i.data}>
            {i.icon}
            <span>
              <b>{i.title}</b>
              {i.text}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Rows of a card: a mark, a title, a text. `strong` marks the one that applies to the example. */
export function MarkRows({ rows, ordered = false }: { rows: ReadonlyArray<{ key: string; mark: React.ReactNode; title: React.ReactNode; children: React.ReactNode; strong?: boolean }>; ordered?: boolean }) {
  const List = ordered ? 'ol' : 'ul';
  return (
    <List className="u3-markrows">
      {rows.map((r) => (
        <li key={r.key} data-strong={r.strong ? '' : undefined}>
          {r.mark}
          <div>
            <div className="u3-marktitle">{r.title}</div>
            {r.children}
          </div>
        </li>
      ))}
    </List>
  );
}

/** The last card of a public page: a claim, what stands behind it, and the two ways on. */
export function PublicClosing({ title, points, label, actions }: { title: string; points: readonly string[]; label: string; actions: React.ReactNode }) {
  return (
    <div className="u3-card u3-fin u3-pubfin">
      <div>
        <h2 className="u3-h2">{title}</h2>
        <ul aria-label={label}>
          {points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
      <div className="u3-acts">{actions}</div>
    </div>
  );
}
