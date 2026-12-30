'use client';

import React from 'react';
import { Search } from 'lucide-react';

type Data = { [data: `data-${string}`]: string | undefined };

/** Counts in one card that are the filter as well; the chosen one is ink. */
export function CountFilter<T extends string>({ label, value, options, onChange, dataName }: { label: string; value: T; options: ReadonlyArray<{ value: T; count: number; label: string }>; onChange: (value: T) => void; dataName: string }) {
  return (
    <div role="group" aria-label={label} className="u3-card u3-counts">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} {...{ [`data-${dataName}`]: o.value }}>
          <strong>{o.count}</strong>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The controls above a list, on one row. */
export function FilterRow({ children, ...data }: { children: React.ReactNode } & Data) {
  return (
    <div {...data} className="u3-filters">
      {children}
    </div>
  );
}

/**
 * One of two or three ways to see or to do the same thing. A radio group as WAI-ARIA describes it: one tab stop, the
 * arrow keys choose the next, Home and End the first and the last.
 */
export function Segmented<T extends string>({ label, value, options, onChange, dataName, disabled }: { label: string; value: T; options: ReadonlyArray<{ value: T; label: React.ReactNode }>; onChange: (value: T) => void; dataName: string; disabled?: boolean }) {
  const chosen = Math.max(0, options.findIndex((o) => o.value === value));
  const onKey = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    const n = options.length;
    const to =
      e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % n
      : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + n) % n
      : e.key === 'Home' ? 0
      : e.key === 'End' ? n - 1
      : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange(options[to].value);
    (e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[to])?.focus();
  };
  return (
    <span role="radiogroup" aria-label={label} aria-disabled={disabled || undefined} className="u3-seg">
      {options.map((o, i) => (
        <button key={o.value} type="button" role="radio" disabled={disabled} aria-checked={o.value === value} tabIndex={i === chosen ? 0 : -1} onClick={() => onChange(o.value)} onKeyDown={(e) => onKey(e, i)} {...{ [`data-${dataName}`]: o.value }}>
          {o.label}
        </button>
      ))}
    </span>
  );
}

export function SearchField({ label, value, onChange, ...data }: { label: string; value: string; onChange: (value: string) => void } & Data) {
  return (
    <label className="u3-search">
      <Search size={18} aria-hidden={true} />
      <input {...data} type="search" className="u3-input" placeholder={label} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** A native select. Without `showLabel` its options say what it is for ("Any clean core score"). */
export function SelectField<T extends string>({ label, showLabel = false, value, options, onChange, disabled, name, ...data }: { label: string; showLabel?: boolean; value: T; options: ReadonlyArray<{ value: T; label: string }>; onChange: (value: T) => void; disabled?: boolean; name?: string } & Data) {
  const select = (
    <select {...data} name={name} className="u3-select" aria-label={showLabel ? undefined : label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
  if (!showLabel) return select;
  return (
    <label className="u3-selectlab">
      <span className="u3-field-label">{label}</span>
      {select}
    </label>
  );
}

/** Nothing fits the filter: said, with the way back to everything. */
export function NoneFits({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="u3-card u3-nonefits">
      <b>{title}</b>
      {action}
    </div>
  );
}
