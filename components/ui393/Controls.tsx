'use client';

import React, { useId } from 'react';

/** Controls at the left, what they change at the right. `side` is the width of the left column in px. */
export function Try({ controls, side, children }: { controls: React.ReactNode; side?: number; children: React.ReactNode }) {
  return (
    <div className="u3-card u3-try" style={side ? ({ '--u3-side': `${side}px` } as React.CSSProperties) : undefined}>
      <div className="u3-ctl">{controls}</div>
      <div className="u3-out">{children}</div>
    </div>
  );
}

export function Slider({ label, value, shown, min, max, step = 1, onChange }: { label: string; value: number; shown: string; min: number; max: number; step?: number; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="u3-lab">
        {label} <output htmlFor={id}>{shown}</output>
      </label>
      <input id={id} className="u3-range" type="range" min={min} max={max} step={step} value={value} aria-valuetext={shown} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

/** Two or three answers side by side, one selected (ink). */
export function Choice<T extends string>({ label, showLabel = true, value, options, onChange, disabled }: { label: string; showLabel?: boolean; value: T; options: ReadonlyArray<{ value: T; label: string }>; onChange: (value: T) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label={label}>
      {showLabel ? <span className="u3-lab">{label}</span> : null}
      <div className="u3-choice">
        {options.map((o) => (
          <button key={o.value} type="button" disabled={disabled} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The possible results as small cards; the reached one is marked, a click asks for the way there. */
export function Results<T extends string>({ label, value, options, onPick }: { label: string; value: T | null; options: ReadonlyArray<{ value: T; title: string; text: string }>; onPick: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="u3-ends">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onPick(o.value)}>
          <b>{o.title}</b>
          <span>{o.text}</span>
        </button>
      ))}
    </div>
  );
}

/** The result of what was set, in one line with an icon. Announced when it changes. */
export function Verdict({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="u3-verdict" aria-live="polite">
      <span className="u3-tile" data-size="xl" data-tone="strong">
        {icon}
      </span>
      <div>
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
    </div>
  );
}

/** What the controls above it amount to, in one sentence, inside the narrow column of `Try`. */
export function SideVerdict({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="u3-sidev" aria-live="polite">
      <b>{title}</b>
      <p>{children}</p>
    </div>
  );
}
