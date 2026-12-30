'use client';

import React from 'react';
import { WithLines } from './LineChip';
import type { Lines } from './Parts';

/** The ways of the program as four cards, one selected (ink). */
export function WayPicker<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: ReadonlyArray<{ value: T; title: string; text: string }>; onPick: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="u3-wpick">
      {options.map((o) => (
        <button key={o.value} type="button" data-way={o.value} aria-pressed={o.value === value} onClick={() => onPick(o.value)}>
          <b>{o.title}</b>
          <small>{o.text}</small>
        </button>
      ))}
    </div>
  );
}

export interface CompareRow {
  key: string;
  icon: React.ReactNode;
  title: string;
  before: string;
  lines?: Lines;
  after: string;
  /** What the last column comes to in a word: "Stays", "Changes"; `open` draws it as a signal. */
  mark?: React.ReactNode;
  open?: boolean;
}

/** Step by step: today, and what takes its place in the washed last column. */
export function CompareTable({ label, heads, rows, more, ...data }: { label: string; heads: readonly [string, string, string]; rows: readonly CompareRow[]; more?: React.ReactNode; [data: `data-${string}`]: string | undefined | React.ReactNode }) {
  const attrs = Object.fromEntries(Object.entries(data).filter(([k]) => k.startsWith('data-'))) as Record<string, string>;
  return (
    <div {...attrs} className="u3-card u3-cmp">
      <div role="table" aria-label={label}>
        <div role="row" className="u3-cmp-row" data-head="">
          <span role="presentation" />
          {heads.map((h) => (
            <span key={h} role="columnheader">
              {h}
            </span>
          ))}
        </div>
        {rows.map((r) => (
          <div role="row" key={r.key} data-compare={r.key} className="u3-cmp-row">
            <span role="presentation" className="u3-tile">
              {r.icon}
            </span>
            <b role="cell">{r.title}</b>
            <p role="cell">
              <em>{heads[1]}</em>
              <WithLines text={r.before} lines={r.lines} />
            </p>
            <div role="cell">
              <em>{heads[2]}</em>
              {r.after}
              {r.mark ? (
                <span className="u3-cmp-mark" data-open={r.open ? '' : undefined}>
                  {r.mark}
                </span>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      {more}
    </div>
  );
}
