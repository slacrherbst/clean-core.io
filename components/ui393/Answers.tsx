'use client';

import React, { useId, useState } from 'react';
import { WithLines } from './LineChip';
import type { Lines } from './Parts';

type Data = { [data: `data-${string}`]: string | undefined };

/** How many of all are answered, and how: a figure, a bar in the accent steps, a legend. Announced when it changes. */
export function AnsweredMeter({ done, of, label, parts, open }: { done: number; of: number; label: string; parts?: ReadonlyArray<{ key: 'keep' | 'change' | 'drop'; count: number; label: string }>; open?: { count: number; label: string } }) {
  const width = (n: number) => `${of ? (100 * n) / of : 0}%`;
  return (
    <div className="u3-answered" data-legend={parts ? '' : undefined}>
      <strong aria-live="polite">
        {done} <small>{label}</small>
      </strong>
      <span role="progressbar" aria-label={`${done} ${label}`} aria-valuemin={0} aria-valuemax={of} aria-valuenow={done}>
        {(parts ?? [{ key: 'change' as const, count: done }]).map((p) => (
          <i key={p.key} data-part={p.key} style={{ width: width(p.count) }} />
        ))}
      </span>
      {parts ? (
        <ul>
          {parts.map((p) => (
            <li key={p.key}>
              <i data-part={p.key} />
              {p.count} {p.label}
            </li>
          ))}
          {open ? (
            <li>
              <i data-part="open" />
              {open.count} {open.label}
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

/** The card questions stand in. `title` is the small heading over the first group. */
export function Questions({ meter, title, children, ...data }: { meter?: React.ReactNode; title?: React.ReactNode; children: React.ReactNode } & Data) {
  return (
    <div {...data} className="u3-card u3-qs">
      {meter}
      {title ? <h3 className="u3-qs-title">{title}</h3> : null}
      {children}
    </div>
  );
}

export interface OptionItem {
  key: string;
  /** The small word over the answer: Keep, Change, Drop; Released API, Wrapper. */
  label: string;
  text: string;
  onPick?: () => void;
  data?: Data;
}

/**
 * One question: number, statement with its lines, two or three answers side by side, what the answer does.
 * With `onPick` the answers are buttons and `picked` is the one taken (ink). Without it they are shown to read: nothing
 * looks as if it could be saved.
 */
export function Question({ n, id, title, text, lines, options, picked, effect, effectIcon, open, disabled, label, children, ...data }: { n: React.ReactNode; id?: string; title: React.ReactNode; text?: React.ReactNode; lines?: Lines; options: readonly OptionItem[]; picked?: string | null; effect?: React.ReactNode; effectIcon?: React.ReactNode; open?: boolean; disabled?: boolean; label: string; children?: React.ReactNode } & Data) {
  return (
    <article {...data} id={id} className="u3-qq">
      <span className="u3-qq-n" aria-hidden={true}>
        {n}
      </span>
      <div>
        <h3>{typeof title === 'string' ? <WithLines text={title} lines={text ? null : lines} /> : title}</h3>
        {text ? <p>{typeof text === 'string' ? <WithLines text={text} lines={lines} /> : text}</p> : null}
        <div role="group" aria-label={label} className="u3-opts" data-count={options.length}>
          {options.map((o) =>
            o.onPick ? (
              <button key={o.key} {...o.data} type="button" disabled={disabled} aria-pressed={picked === o.key} onClick={o.onPick}>
                <small>{o.label}</small>
                {o.text}
              </button>
            ) : (
              <div key={o.key} {...o.data} data-taken={picked === o.key ? '' : undefined}>
                <small>{o.label}</small>
                {o.text}
              </div>
            ),
          )}
        </div>
        {effect ? (
          <p className="u3-effect" data-open={open ? '' : undefined}>
            {effectIcon}
            <span>{effect}</span>
          </p>
        ) : null}
        {children}
      </div>
    </article>
  );
}

/** A short text an answer needs, with its button; the first field takes the focus because the reader just asked for it. */
export function AnswerField({ label, placeholder, save, onSave, onCancel, required = true, busy, maxLength, initial = '', ...data }: { label: string; placeholder?: string; save: string; onSave: (text: string) => void; onCancel: () => void; required?: boolean; busy?: boolean; maxLength?: number; initial?: string } & Data) {
  const id = useId();
  const [text, setText] = useState(initial);
  const missing = required && text.trim().length === 0;
  return (
    <form
      {...data}
      className="u3-answerfield"
      onSubmit={(e) => {
        e.preventDefault();
        if (!missing && !busy) onSave(text.trim());
      }}
    >
      <label htmlFor={id}>{label}</label>
      <input id={id} type="text" autoFocus value={text} maxLength={maxLength} placeholder={placeholder} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => (e.key === 'Escape' ? onCancel() : undefined)} />
      <button type="submit" disabled={missing || busy} className="u3-btn" data-variant="secondary">
        {save}
      </button>
      <button type="button" onClick={onCancel} className="u3-btn" data-variant="ghost">
        Cancel
      </button>
    </form>
  );
}

/** The head of the rows that need no single answer, with the one click for all of them. */
export function RestHead({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="u3-rest">
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
      {action}
    </div>
  );
}

/** One compact row: a statement, our suggestion, three answers in one control. `note` stands under it. */
export function AnswerRow({ title, text, lines, suggestion, options, picked, disabled, label, note, children, ...data }: { title: React.ReactNode; text?: string; lines?: Lines; suggestion?: React.ReactNode; options: readonly OptionItem[]; picked: string | null; disabled?: boolean; label: string; note?: React.ReactNode; children?: React.ReactNode } & Data) {
  return (
    <div {...data} className="u3-arow">
      <div>
        <b>{typeof title === 'string' && !text ? <WithLines text={title} lines={lines} /> : title}</b>
        {text ? (
          <span>
            <WithLines text={text} lines={lines} />
          </span>
        ) : null}
      </div>
      <p>{suggestion}</p>
      {options.length > 0 ? (
        <div role="group" aria-label={label} className="u3-answerseg">
          {options.map((o) => (
            <button key={o.key} {...o.data} type="button" disabled={disabled} aria-pressed={picked === o.key} aria-label={`${o.text}: ${label}`} onClick={o.onPick}>
              {o.label}
            </button>
          ))}
        </div>
      ) : (
        <span className="u3-arow-said">{note}</span>
      )}
      {options.length > 0 && note ? <p className="u3-arow-note">{note}</p> : null}
      {children}
    </div>
  );
}
