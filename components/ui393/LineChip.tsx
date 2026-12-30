'use client';

import React from 'react';
import { lineLabel, lineRangeOf, SHOW_LINES_EVENT, type LineRange } from './lines';

/** The program lines a statement rests on. Opens the page's `SourceDialog`. Nothing when the lines are unknown. */
export default function LineChip({ lines }: { lines: LineRange | null | undefined }) {
  const r = lineRangeOf(lines);
  if (!r) return null;
  return (
    <button
      type="button"
      data-u3-line={`${r.from}-${r.to}`}
      className="u3-line"
      aria-label={r.to > r.from ? `Show source lines ${r.from} to ${r.to}` : `Show source line ${r.from}`}
      onClick={() => window.dispatchEvent(new CustomEvent(SHOW_LINES_EVENT, { detail: r }))}
    >
      {lineLabel(r)}
    </button>
  );
}

/** A text with its chips behind it; the first chip never stands alone on a line. */
export function WithLines({ text, lines }: { text: string; lines?: LineRange | readonly LineRange[] | null }) {
  const isPair = Array.isArray(lines) && lines.length === 2 && lines.every((l) => typeof l === 'number');
  const list = (Array.isArray(lines) && !isPair ? (lines as readonly LineRange[]) : [lines as LineRange | null | undefined]).filter((l) => lineRangeOf(l));
  if (!list.length) return <>{text}</>;
  const cut = text.trimEnd().lastIndexOf(' ') + 1;
  return (
    <>
      {text.slice(0, cut)}
      <span className="u3-nw">
        {text.slice(cut).trimEnd()}
        {'\u00a0'}
        <LineChip lines={list[0]} />
      </span>
      {list.slice(1).map((l, i) => (
        <React.Fragment key={i}>
          {' '}
          <LineChip lines={l} />
        </React.Fragment>
      ))}
    </>
  );
}
