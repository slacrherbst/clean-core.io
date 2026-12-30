import React from 'react';

/** Lines of the program that need a look, each with its number, its text and why it is named. */
export function NamedLines({
  items,
  ...data
}: {
  items: ReadonlyArray<{ key: string; line: number; excerpt: string; why: string; data?: Record<`data-${string}`, string> }>;
} & { [data: `data-${string}`]: string | undefined }) {
  return (
    <ul {...data} className="u3-namedlines">
      {items.map((i) => (
        <li key={i.key} {...i.data}>
          <p>
            <span>Line {i.line}</span>
            <code data-personal-data-excerpt="">{i.excerpt}</code>
          </p>
          <p>{i.why}</p>
        </li>
      ))}
    </ul>
  );
}

/** One tick for one deliberate act. */
export function Tick({ label, checked, onChange, disabled, required, ...data }: { label: React.ReactNode; checked: boolean; onChange: (next: boolean) => void; disabled?: boolean; required?: boolean } & { [data: `data-${string}`]: string | undefined }) {
  return (
    <label {...data} className="u3-tick">
      <input type="checkbox" checked={checked} disabled={disabled} required={required} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}
