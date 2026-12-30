'use client';

import React, { useState } from 'react';
import { Card } from './Parts';

export interface FormatItem {
  key: string;
  icon: React.ReactNode;
  title: string;
  text: string;
  /** What the file is, in one or two sentences, beside the preview. */
  about: React.ReactNode;
  /** Lines of plain text for a format that is text; the preview draws a page otherwise. */
  sample?: string;
  action: React.ReactNode;
  note?: React.ReactNode;
}

/** The formats a document can be taken away in: pick one at the left, see and take it at the right. */
export function FormatPicker({ label, items, ...data }: { label: string; items: readonly FormatItem[]; [data: `data-${string}`]: string | undefined | React.ReactNode | readonly FormatItem[] }) {
  const [at, setAt] = useState(items[0]?.key ?? '');
  const item = items.find((i) => i.key === at) ?? items[0];
  if (!item) return null;
  const attrs = Object.fromEntries(Object.entries(data).filter(([k]) => k.startsWith('data-'))) as Record<string, string>;
  return (
    <div {...attrs} className="u3-card u3-formats">
      <div role="group" aria-label={label}>
        {items.map((i) => (
          <button key={i.key} type="button" data-format={i.key} aria-pressed={i.key === item.key} onClick={() => setAt(i.key)}>
            <span className="u3-tile">{i.icon}</span>
            <span>
              <b>{i.title}</b>
              <small>{i.text}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="u3-preview">
        <div className="u3-sheet" aria-hidden={true}>
          {item.sample ? (
            <code>{item.sample}</code>
          ) : (
            <>
              <i data-h="" style={{ width: '70%' }} />
              <i />
              <i />
              <i style={{ width: '80%' }} />
              <span>
                <u />
                <u />
                <u />
              </span>
              <i />
              <i style={{ width: '90%' }} />
              <i />
              <i data-h="" style={{ width: '55%' }} />
              <i />
              <i />
              <i style={{ width: '60%' }} />
            </>
          )}
        </div>
        <div aria-live="polite">
          <h3>{item.title}</h3>
          <p>{item.about}</p>
          <div className="u3-acts">{item.action}</div>
          {item.note ? <p>{item.note}</p> : null}
        </div>
      </div>
    </div>
  );
}

/** What is in it, beside what it leaves to the reader's own rules. */
export function ContainsFree({ contains, free }: { contains: { title: string; icon: React.ReactNode; items: readonly string[] }; free: { title: string; icon: React.ReactNode; items: readonly string[] } }) {
  const list = (s: typeof contains) => (
    <>
      <h3>{s.title}</h3>
      <ul>
        {s.items.map((i) => (
          <li key={i}>
            {s.icon}
            {i}
          </li>
        ))}
      </ul>
    </>
  );
  return (
    <div className="u3-pair">
      <Card>{list(contains)}</Card>
      <Card tone="quiet">{list(free)}</Card>
    </div>
  );
}
