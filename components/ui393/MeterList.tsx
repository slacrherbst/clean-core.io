import React from 'react';

/**
 * Counts against the whole, one under the other: name, number, a thin bar, and what stands behind it. `offPaper`
 * leaves a row out of a print (a long list prints its top rows only).
 */
export function MeterList({
  items,
  label,
  ...data
}: {
  label?: string;
  items: ReadonlyArray<{ key: string; lead?: React.ReactNode; label: React.ReactNode; count: number; of: number; more?: React.ReactNode; offPaper?: boolean; data?: Record<`data-${string}`, string> }>;
} & { [data: `data-${string}`]: string | undefined }) {
  return (
    <ul {...data} aria-label={label} className="u3-meterlist">
      {items.map((i) => (
        <li key={i.key} {...i.data} data-count={i.count} data-off-paper={i.offPaper ? '' : undefined}>
          <div>
            {i.lead}
            <b>{i.label}</b>
            <strong>{i.count.toLocaleString('en')}</strong>
          </div>
          <span aria-hidden={true} className="u3-meter">
            <i style={{ width: `${i.of > 0 ? Math.round((i.count / i.of) * 100) : 0}%` }} />
          </span>
          {i.more}
        </li>
      ))}
    </ul>
  );
}
