import React, { useId } from 'react';
import { Check, CircleHelp, Minus, Plus } from 'lucide-react';
import { WithLines } from './LineChip';
import { Walk, type Lines } from './Parts';

type Data = { [data: `data-${string}`]: string | undefined };

/*
 * Weighing several ways against each other (Decide, 3.9.3): the ways at the left, the reasons of the one looked at on
 * the right, one row to choose it, and the same questions put to every way. Looking and choosing are two things: a way
 * that is looked at is drawn in ink, a way that was chosen says so in words.
 */

export interface WeighWay<K extends string> {
  key: K;
  icon: React.ReactNode;
  title: string;
  /** The line under the name: what it costs. */
  sub: string;
  /** The last line: whether it is chosen, pointed at, or how many reasons it has. */
  note: string;
  noteIcon?: React.ReactNode;
}

export function WayPicker<K extends string>({ label, ways, value, onPick, children }: { label: string; ways: readonly WeighWay<K>[]; value: K; onPick: (way: K) => void; children: React.ReactNode }) {
  return (
    <div className="u3-card u3-weigh">
      <div role="group" aria-label={label} className="u3-waylist">
        {ways.map((w) => (
          <button key={w.key} type="button" aria-pressed={w.key === value} data-u3-way={w.key} onClick={() => onPick(w.key)}>
            <span className="u3-tile">{w.icon}</span>
            <b>{w.title}</b>
            <small>{w.sub}</small>
            <span className="u3-waymark">
              {w.noteIcon}
              {w.note}
            </span>
          </button>
        ))}
      </div>
      <div className="u3-waybody" data-u3-way-shown={value}>
        {children}
      </div>
    </div>
  );
}

export interface ReasonItem {
  title: string;
  text?: string;
  lines?: Lines;
}
export type ReasonKind = 'for' | 'against' | 'open';
const REASON_ICON: Readonly<Record<ReasonKind, React.ReactNode>> = {
  for: <Plus size={14} strokeWidth={2.6} aria-hidden={true} />,
  against: <Minus size={14} strokeWidth={2.6} aria-hidden={true} />,
  open: <CircleHelp size={14} strokeWidth={2.6} aria-hidden={true} />,
};

/** One way read in full: its name, one sentence, and its reasons in up to three groups. An empty group is left out. */
export function WayDetail({ title, badge, lead, groups, children }: { title: string; badge?: React.ReactNode; lead: React.ReactNode; groups: ReadonlyArray<{ kind: ReasonKind; title: string; items: readonly ReasonItem[] }>; children?: React.ReactNode }) {
  return (
    <>
      <div className="u3-waytop">
        <h3>{title}</h3>
        {badge}
      </div>
      <p className="u3-waylead">{lead}</p>
      <div>
        {groups
          .filter((g) => g.items.length > 0)
          .map((g) => (
            <div key={g.kind} className="u3-reasons" data-kind={g.kind}>
              <h4>{g.title}</h4>
              <ul>
                {g.items.map((r) => (
                  <li key={r.title}>
                    <span>{REASON_ICON[g.kind]}</span>
                    <div>
                      <b>{r.text || !r.lines ? r.title : <WithLines text={r.title} lines={r.lines} />}</b>
                      {r.text ? (
                        <small>
                          <WithLines text={r.text} lines={r.lines} />
                        </small>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
      </div>
      {children}
    </>
  );
}

/** The row that records a choice: the one green button and what it does. */
export function PickRow({ action, children, ...data }: { action: React.ReactNode; children?: React.ReactNode } & Data) {
  return (
    <div {...data} className="u3-choose">
      {action}
      {children ? <p>{children}</p> : null}
    </div>
  );
}

/** What was chosen, with the way back. Announced when it appears. */
export function PickedBox({ title, text, actions, ...data }: { title: string; text: React.ReactNode; actions?: React.ReactNode } & Data) {
  return (
    <div {...data} className="u3-choose" data-picked="" role="status">
      <p>
        <b>{title}</b>
        {text}
      </p>
      {actions}
    </div>
  );
}

/** The next stations after a choice: a filled dot is done here, a hollow one in the company. */
export function NextStations({ items, note }: { items: ReadonlyArray<{ title: string; text: string; /** The tool it happens in; without it the station is the company's own. */ here?: string }>; note?: React.ReactNode }) {
  return (
    <div className="u3-card u3-next">
      <Walk items={items.map((i) => ({ title: i.title, text: i.text, place: i.here ? `Here, in ${i.here}` : 'In your company', state: i.here ? 'on' : 'off' }))} />
      {note ? <p className="u3-fine">{note}</p> : null}
    </div>
  );
}

/** The same questions put to every way. The column looked at is tinted; its head picks the way. */
export function CompareWays<K extends string>({
  label,
  ways,
  value,
  onPick,
  rows,
}: {
  label: string;
  ways: ReadonlyArray<{ key: K; title: string; short?: string }>;
  value: K;
  onPick: (way: K) => void;
  rows: ReadonlyArray<{ title: string; cells: Readonly<Record<K, string>>; strong?: boolean }>;
}) {
  return (
    <div role="table" aria-label={label} className="u3-card u3-waytable">
      <div role="row" data-head="">
        <span role="columnheader" aria-label="Question" />
        {ways.map((w) => (
          <span key={w.key} role="columnheader" data-at={w.key === value ? '' : undefined}>
            <button type="button" aria-pressed={w.key === value} onClick={() => onPick(w.key)}>
              {w.title}
            </button>
          </span>
        ))}
      </div>
      {rows.map((r) => (
        <div role="row" key={r.title} data-strong={r.strong ? '' : undefined}>
          <span role="rowheader">{r.title}</span>
          {ways.map((w) => (
            <span role="cell" key={w.key} data-n={w.short ?? w.title} data-at={w.key === value ? '' : undefined}>
              {r.cells[w.key]}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Terms and what they mean here, one under the other: the inside of a folded line. */
export function DefList({ items, note }: { items: ReadonlyArray<{ term: string; text: React.ReactNode; lines?: Lines } & Data>; note?: React.ReactNode }) {
  return (
    <>
      <dl className="u3-dl">
        {items.map(({ term, text, lines, ...data }, i) => (
          <div key={`${i} ${term}`} {...data}>
            <dt>{term}</dt>
            <dd>{typeof text === 'string' ? <WithLines text={text} lines={lines} /> : text}</dd>
          </div>
        ))}
      </dl>
      {note ? <p className="u3-fine">{note}</p> : null}
    </>
  );
}

/** What a card comes to, in one bold line across its foot. `live` announces it when it changes. */
export function ResultStrip({ children, live = false, ...data }: { children: React.ReactNode; live?: boolean } & Data) {
  return (
    <p {...data} className="u3-strip" aria-live={live ? 'polite' : undefined}>
      {children}
    </p>
  );
}

/** A question asked once, answered in a few words: a text the person may have to give with a choice. */
export function TextArea({ label, help, value, onChange, maxLength, rows = 2, required = false, disabled, ...data }: { label: string; help?: React.ReactNode; value: string; onChange: (value: string) => void; maxLength?: number; rows?: number; required?: boolean; disabled?: boolean } & Data) {
  const id = useId();
  return (
    <div className="u3-field">
      <label htmlFor={id}>{label}</label>
      <textarea {...data} id={id} rows={rows} value={value} maxLength={maxLength} aria-required={required || undefined} aria-describedby={help ? `${id}-help` : undefined} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      {help ? <small id={`${id}-help`}>{help}</small> : null}
    </div>
  );
}

/** The check before a line that is done. */
export const DoneMark = () => <Check size={14} aria-hidden={true} />;
