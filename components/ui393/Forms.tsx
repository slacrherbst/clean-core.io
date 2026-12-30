'use client';

import React, { useId, useRef, useState } from 'react';
import { CircleCheck, Eye, EyeOff, FileUp, TriangleAlert } from 'lucide-react';
import { Actions } from './Button';

type Data = { [data: `data-${string}`]: string | undefined };

const dataOf = (props: object): Record<string, string | undefined> =>
  Object.fromEntries(Object.entries(props).filter(([k]) => k.startsWith('data-')));

/** One card in two halves: what the reader does at the left, what comes of it at the right. */
export function SplitCard({ side, children, id, ...data }: { side: React.ReactNode; children: React.ReactNode; id?: string } & Data) {
  return (
    <div {...data} id={id} className="u3-card u3-split">
      <div>{children}</div>
      <div>{side}</div>
    </div>
  );
}

type FieldProps = { label: string; hint?: React.ReactNode; error?: React.ReactNode; required?: boolean; id?: string } & Data;

function Field({ id, label, hint, error, required, children }: { id: string; label: string; hint?: React.ReactNode; error?: React.ReactNode; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="u3-field">
      <label htmlFor={id} className="u3-field-label">
        {label}
        {required ? <span aria-hidden={true}> *</span> : null}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="u3-hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="u3-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const described = (id: string, hint: unknown, error: unknown) => [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined;

/** One line of input. `reveal` is the eye of a secret: its state and the button's name. */
export function TextField(props: FieldProps & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'className' | 'id'> & { onChange: (value: string) => void; mono?: boolean; reveal?: { shown: boolean; onToggle: () => void; label: string } }) {
  const { label, hint, error, required, id: given, onChange, mono, reveal, type, ...rest } = props;
  const auto = useId();
  const id = given ?? auto;
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required}>
      <span className="u3-control" data-reveal={reveal ? '' : undefined}>
        <input {...rest} type={reveal ? (reveal.shown ? 'text' : 'password') : type} id={id} required={required} aria-invalid={error ? true : undefined} aria-describedby={described(id, hint, error)} data-mono={mono ? '' : undefined} className="u3-input" onChange={(e) => onChange(e.target.value)} />
        {reveal ? (
          <button type="button" onClick={reveal.onToggle} aria-label={reveal.label} aria-pressed={reveal.shown}>
            {reveal.shown ? <EyeOff size={18} aria-hidden={true} /> : <Eye size={18} aria-hidden={true} />}
          </button>
        ) : null}
      </span>
    </Field>
  );
}

export function TextArea(props: FieldProps & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'className' | 'id'> & { onChange: (value: string) => void; mono?: boolean }) {
  const { label, hint, error, required, id: given, onChange, mono, ...rest } = props;
  const auto = useId();
  const id = given ?? auto;
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required}>
      <textarea {...rest} id={id} required={required} aria-invalid={error ? true : undefined} aria-describedby={described(id, hint, error)} data-mono={mono ? '' : undefined} className="u3-input" onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

/** A choice from a short fixed list. */
export function PlainSelect<T extends string>({ label, hint, value, options, onChange }: { label: string; hint?: React.ReactNode; value: T; options: ReadonlyArray<{ value: T; label: string }>; onChange: (value: T) => void }) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint}>
      <select id={id} value={value} aria-describedby={described(id, hint, null)} className="u3-input" onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** Two answers as cards with a sentence each; the chosen one is framed in the accent. A native radio group. */
export function PickCards<T extends string>({ legend, name, value, options, onChange, disabled, ...data }: { legend: React.ReactNode; name: string; value: T; options: ReadonlyArray<{ value: T; title: string; text?: React.ReactNode; disabled?: boolean; data?: Record<`data-${string}`, string> }>; onChange: (value: T) => void; disabled?: boolean } & Data) {
  return (
    <fieldset {...dataOf(data)} className="u3-pick" disabled={disabled}>
      <legend>{legend}</legend>
      <div>
        {options.map((o) => (
          <label key={o.value} data-chosen={o.value === value ? '' : undefined} data-disabled={o.disabled ? '' : undefined}>
            <input {...o.data} type="radio" name={name} value={o.value} checked={o.value === value} disabled={o.disabled} onChange={() => onChange(o.value)} />
            <span>
              <b>{o.title}</b>
              {o.text ? <span>{o.text}</span> : null}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** On or off, at once. `label` names it where no visible text does (`labelledBy`). */
export function Switch({ checked, onChange, label, labelledBy, describedBy, disabled, ...data }: { checked: boolean; onChange: (next: boolean) => void; label?: string; labelledBy?: string; describedBy?: string; disabled?: boolean } & Data) {
  return (
    <button
      {...data}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="u3-switch"
    />
  );
}

/** A switch with its words beside it. */
export function SwitchLine({ label, name, children, ...props }: { label: React.ReactNode; name?: string; children?: React.ReactNode; checked: boolean; onChange: (next: boolean) => void; disabled?: boolean } & Data) {
  const id = useId();
  return (
    <div className="u3-switchline">
      <Switch {...props} label={name} labelledBy={name ? undefined : id} />
      <span id={id}>{label}</span>
      {children}
    </div>
  );
}

export interface SwitchRow {
  key: string;
  title: React.ReactNode;
  text?: React.ReactNode;
  control: React.ReactNode;
  note?: React.ReactNode;
  data?: Record<`data-${string}`, string>;
}

/** Settings as rows: what it is, what it does, its switch. `title` names them all, `side` may carry the main switch. */
export function SwitchRows({ title, text, side, rows, ...data }: { title?: string; text?: React.ReactNode; side?: React.ReactNode; rows: readonly SwitchRow[] } & Data) {
  return (
    <div {...data} className="u3-card u3-switchrows">
      {title ? (
        <div data-head="">
          <div>
            <h3>{title}</h3>
            {text ? <div className="u3-body">{text}</div> : null}
          </div>
          {side}
        </div>
      ) : null}
      {rows.map((r) => (
        <div key={r.key} {...r.data} data-row="">
          <div>
            <b>{r.title}</b>
            {r.text ? <div className="u3-body">{r.text}</div> : null}
            {r.note}
          </div>
          {r.control}
        </div>
      ))}
    </div>
  );
}

/** What became of a switch that saves at once: said beside it, and read out. */
export const SavedNote = ({ saving, saved, on }: { saving: boolean; saved: boolean; on: boolean }) => (
  <span role="status" className="u3-hint">
    {saving ? 'Saving…' : saved ? `Saved: ${on ? 'on' : 'off'}` : ''}
  </span>
);

/** Where files are dropped or chosen. The buttons are the caller's; the whole field takes the drop. */
export function DropField({ title, text, actions, onFiles, disabled, ...data }: { title: string; text: React.ReactNode; actions: React.ReactNode; onFiles: (files: File[]) => void; disabled?: boolean } & Data) {
  const [over, setOver] = useState(false);
  const inside = useRef(0);
  return (
    <div
      {...data}
      data-dragging={over ? 'true' : 'false'}
      className="u3-drop"
      onDragEnter={(e) => {
        e.preventDefault();
        inside.current += 1;
        if (!disabled) setOver(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => {
        inside.current = Math.max(0, inside.current - 1);
        if (inside.current === 0) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        inside.current = 0;
        setOver(false);
        const files = Array.from(e.dataTransfer.files);
        if (!disabled && files.length) onFiles(files);
      }}
    >
      <FileUp size={28} aria-hidden={true} />
      <b>{title}</b>
      <div>{text}</div>
      <Actions>{actions}</Actions>
    </div>
  );
}

/** Names and figures under each other. */
export function Counts({ items, ...data }: { items: ReadonlyArray<{ label: string; value: React.ReactNode; data?: Record<`data-${string}`, string> }> } & Data) {
  return (
    <dl {...data} className="u3-countlist">
      {items.map((i) => (
        <div key={i.label} {...i.data}>
          <dt>{i.label}</dt>
          <dd>{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What was read, file by file: taken or left out, with the reason. */
export function SourceList({ items, label }: { label?: string; items: ReadonlyArray<{ key: string; ok: boolean; name: React.ReactNode; text?: React.ReactNode; side?: React.ReactNode; data?: Record<`data-${string}`, string> }> }) {
  return (
    <ul className="u3-sources" aria-label={label}>
      {items.map((i) => (
        <li key={i.key} {...i.data}>
          <span data-ok={i.ok ? 'yes' : 'no'}>{i.ok ? <CircleCheck size={20} aria-hidden={true} /> : <TriangleAlert size={20} aria-hidden={true} />}</span>
          <div>
            <b>{i.name}</b>
            {i.text ? <p>{i.text}</p> : null}
          </div>
          {i.side}
        </li>
      ))}
    </ul>
  );
}

/** Examples to start: name, sentence, program and size, the start at the right. */
export function StartRows({ items, label, ...data }: { label?: string; items: ReadonlyArray<{ key: string; title: React.ReactNode; tags?: React.ReactNode; text: React.ReactNode; code: React.ReactNode; actions: React.ReactNode; note?: React.ReactNode; data?: Record<`data-${string}`, string> }> } & Data) {
  return (
    <ul {...data} className="u3-startrows" aria-label={label}>
      {items.map((i) => (
        <li key={i.key} {...i.data}>
          <div>
            <b>
              {i.title} {i.tags}
            </b>
            <p>{i.text}</p>
            <code>{i.code}</code>
          </div>
          <Actions>{i.actions}</Actions>
          {i.note ? <div data-note="">{i.note}</div> : null}
        </li>
      ))}
    </ul>
  );
}

/** What is known about something, side by side. */
export function KeyValues({ items }: { items: ReadonlyArray<{ label: string; value: React.ReactNode }> }) {
  return (
    <dl className="u3-kv">
      {items.map((i) => (
        <div key={i.label}>
          <dt>{i.label}</dt>
          <dd>{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A card with a heading and its way to act at the foot, level with the card beside it. `danger` for what cannot be undone. */
export function FormCard({ title, pill, danger = false, foot, children, id, ...data }: { title: React.ReactNode; pill?: React.ReactNode; danger?: boolean; foot?: React.ReactNode; children?: React.ReactNode; id?: string } & Data) {
  return (
    <div {...data} id={id} data-danger={danger ? '' : undefined} className="u3-card u3-formcard">
      <h3>
        {title} {pill}
      </h3>
      <div className="u3-body">{children}</div>
      {foot ? <div className="u3-formfoot">{foot}</div> : null}
    </div>
  );
}

/** Points with an icon each, in a card. */
export function PointList({ items }: { items: ReadonlyArray<{ key: string; icon: React.ReactNode; text: React.ReactNode; side?: React.ReactNode }> }) {
  return (
    <ul className="u3-points">
      {items.map((i) => (
        <li key={i.key}>
          {i.icon}
          <div>{i.text}</div>
          {i.side}
        </li>
      ))}
    </ul>
  );
}

/** Steps in their order. */
export function Numbered({ items }: { items: readonly React.ReactNode[] }) {
  return (
    <ol className="u3-numbered">
      {items.map((t, i) => (
        <li key={i}>{t}</li>
      ))}
    </ol>
  );
}

/** A small line under a control. */
export const Hint = ({ children, id }: { children: React.ReactNode; id?: string }) => (
  <div id={id} className="u3-hint">
    {children}
  </div>
);
/** Running text in a card. */
export const Body = ({ children }: { children: React.ReactNode }) => <div className="u3-body">{children}</div>;
/** The usual distance between one field and the next where they are not siblings. */
export const FieldGap = ({ children, ...data }: { children: React.ReactNode } & Data) => (
  <div {...data} className="u3-field-gap">
    {children}
  </div>
);
/** What went wrong with the control above it. */
export const FieldError = ({ children, id }: { children: React.ReactNode; id?: string }) => (
  <p id={id} role="alert" className="u3-error">
    {children}
  </p>
);
/** The heading of a white card. */
export const CardTitle = ({ children, id }: { children: React.ReactNode; id?: string }) => <h3 id={id}>{children}</h3>;
/** A plain line of text where no card stands: loading, a state. */
export const PlainText = ({ children, role }: { children: React.ReactNode; role?: 'status' }) => (
  <p role={role} className="u3-body">
    {children}
  </p>
);
/** Fields side by side; one under the other on a phone. `wide` inside it takes the whole row. */
export const FieldGrid = ({ children }: { children: React.ReactNode }) => <div className="u3-fieldgrid">{children}</div>;
export const WideField = ({ children }: { children: React.ReactNode }) => <div data-wide="">{children}</div>;

/** How strong a new password is: the word says it, four bars repeat it. */
export function Strength({ label, score, word, tone }: { label: string; score: number; word: string; tone: 'error' | 'warning' | 'success' }) {
  return (
    <div className="u3-strength" data-tone={tone}>
      <span>{label}</span>
      <span aria-hidden={true}>
        {[1, 2, 3, 4].map((step) => (
          <i key={step} data-on={score >= step ? '' : undefined} />
        ))}
      </span>
      <b>{word}</b>
    </div>
  );
}

/** Technical names in a row. */
export function WordList({ items, ...data }: { items: ReadonlyArray<{ key: string; node: React.ReactNode }> } & Data) {
  return (
    <ul {...data} className="u3-wordlist">
      {items.map((i) => (
        <li key={i.key}>{i.node}</li>
      ))}
    </ul>
  );
}
/** A long list inside a card scrolls in its own box instead of pushing the page down. */
export const LongList = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="u3-longlist" tabIndex={0} role="group" aria-label={label}>
    {children}
  </div>
);
