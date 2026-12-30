import React from 'react';
import { ArrowRight, Minus, Plus } from 'lucide-react';
import { WithLines } from './LineChip';
import type { Lines } from './Parts';

export interface CheckItem {
  key: string;
  icon: React.ReactNode;
  title: string;
  text: string;
  lines?: Lines;
  /** A `Pill`. */
  state: React.ReactNode;
  who: string;
  /** A link or a text button. */
  way?: React.ReactNode;
}

/** What has to be settled, in groups by when: state, who can settle it, and the way there. */
export function CheckList({ label, whoLabel, groups }: { label: string; whoLabel: string; groups: ReadonlyArray<{ title: string; items: readonly CheckItem[] }> }) {
  return (
    <div className="u3-card u3-checks" role="group" aria-label={label}>
      {groups.map((g) => (
        <section key={g.title}>
          <h3>{g.title}</h3>
          <ul>
            {g.items.map((c) => (
              <li key={c.key} data-check={c.key}>
                <span className="u3-tile">{c.icon}</span>
                <div>
                  <b>{c.title}</b>
                  <p>
                    <WithLines text={c.text} lines={c.lines} />
                  </p>
                </div>
                <span>{c.state}</span>
                <p className="u3-checks-who">
                  <small>{whoLabel}</small>
                  {c.who}
                </p>
                <span className="u3-checks-way">{c.way}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** What is won and what is given up, side by side, with one line under both. */
export function GainLoss({ gain, loss, note }: { gain: { title: string; items: ReadonlyArray<{ title: string; text: string }>; none: string }; loss: { title: string; items: ReadonlyArray<{ title: string; text: string }>; none: string }; note?: React.ReactNode }) {
  const side = (s: typeof gain, sign: React.ReactNode) => (
    <div>
      <h3>{s.title}</h3>
      {s.items.length === 0 ? <p>{s.none}</p> : null}
      <ul>
        {s.items.map((i) => (
          <li key={i.title}>
            {sign}
            <span>
              <b>{i.title}</b>
              {i.text}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <div className="u3-card u3-gain">
      {side(gain, <Plus size={18} aria-hidden={true} />)}
      {side(loss, <Minus size={18} aria-hidden={true} />)}
      {note ? <p>{note}</p> : null}
    </div>
  );
}

/** Two cards a row: a subject, today's statement beside its replacement, and what stays open. Roles on one line. */
export function SolutionCards({ items }: { items: ReadonlyArray<{ title: string; text: string; lines?: Lines; code: string; after: React.ReactNode; open: string }> }) {
  return (
    <div className="u3-sols">
      {items.map((s) => (
        <article key={s.title} className="u3-card">
          <h3>{s.title}</h3>
          <p>
            <WithLines text={s.text} lines={s.lines} />
          </p>
          <div className="u3-ba">
            <div>{s.code}</div>
            <ArrowRight size={20} aria-label="becomes" />
            <div>{s.after}</div>
          </div>
          <p className="u3-sols-open">
            <b>Open:</b> {s.open}
          </p>
        </article>
      ))}
    </div>
  );
}

/** Terms and what they say, one under the other. */
export function DefList({ rows }: { rows: ReadonlyArray<{ term: React.ReactNode; text: React.ReactNode }> }) {
  return (
    <dl className="u3-dl">
      {rows.map((r, i) => (
        <div key={i}>
          <dt>{r.term}</dt>
          <dd>{r.text}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Plain lines inside a fold: an icon, a sentence with its lines, who it belongs to at the right. */
export function NoteRows({ rows }: { rows: ReadonlyArray<{ icon: React.ReactNode; text: string; lines?: Lines; side?: string | null; open?: boolean }> }) {
  return (
    <ul className="u3-notes">
      {rows.map((r, i) => (
        <li key={i} data-open={r.open ? '' : undefined}>
          {r.icon}
          <span>
            <WithLines text={r.text} lines={r.lines} />
          </span>
          <small>{r.side}</small>
        </li>
      ))}
    </ul>
  );
}
