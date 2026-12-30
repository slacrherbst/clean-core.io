'use client';

import React, { useEffect, useId, useRef, useState } from 'react';

type Data = { [data: `data-${string}`]: string | undefined };

/*
 * What several ways cost over the years (Economics, 3.9.3): the chart, the same figures as cards for the year looked
 * at, the amounts taken apart, and the limit an assumption may reach. Every part takes figures and finished words; none
 * of them computes a price. A range is a band, never a point. Colour names a way: keep in ink, the others in indigo
 * steps, retire dashed grey.
 */

export type WayColour = 'keep' | 'rebuild' | 'standard' | 'retire' | 'extra';
export const WAY_COLOURS: Readonly<Record<WayColour, string>> = {
  keep: 'var(--cc-ink)',
  rebuild: 'var(--cc-accent)',
  standard: 'var(--cc-accent-line)',
  retire: 'var(--cc-ink-muted)',
  extra: 'var(--cc-accent-deep)',
};

export interface CostLine {
  key: string;
  title: string;
  short?: string;
  colour: WayColour;
  /** Cost today and at the last year, each as [low, high]; between them it grows evenly. */
  from: readonly [number, number];
  to: readonly [number, number];
}

const steps = (max: number) => {
  const base = 10 ** Math.floor(Math.log10(Math.max(1, max / 4)));
  return [1, 2, 2.5, 5, 10].map((m) => m * base).find((s) => max / s <= 5) ?? max / 4;
};

/**
 * Lines with bands from today to `span` years. Dragging in it moves the year; the slider beside it does the same for
 * the keyboard, so the picture itself is not a control. `mark` tints the years in which something changes over.
 */
export function CostChart({
  lines,
  span,
  year,
  onYear,
  mark,
  describe,
  number,
}: {
  lines: readonly CostLine[];
  span: number;
  year: number;
  onYear?: (year: number) => void;
  mark?: { from: number; to: number; label: string; short: string } | null;
  describe: string;
  number: (value: number) => string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(760);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setW(Math.max(280, Math.round(el.clientWidth)));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  const small = W < 500;
  const H = small ? 300 : 360;
  const [L, R, T, B] = [small ? 40 : 62, small ? 74 : 156, 26, 34];
  const at = (v: number, i: 0 | 1, l: CostLine) => l.from[i] + ((l.to[i] - l.from[i]) * v) / span;
  const X = (v: number) => L + (v / span) * (W - L - R);
  const max = Math.max(1, ...lines.map((l) => l.to[1]));
  const step = steps(max);
  const top = Math.ceil(max / step) * step;
  const Y = (v: number) => T + (1 - v / top) * (H - T - B);
  const grid = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const every = Math.max(small ? 2 : 1, Math.ceil(span / (small ? 5 : 15)));
  const years = Array.from({ length: Math.floor(span / every) + 1 }, (_, i) => i * every);

  // Names at the right end, pushed apart so none covers another.
  const names = lines.map((l) => ({ l, y: Y((l.to[0] + l.to[1]) / 2) + 4 })).sort((a, b) => a.y - b.y);
  let floor = H - B + 2;
  for (let i = names.length - 1; i >= 0; i--) {
    names[i].y = Math.min(names[i].y, floor);
    floor = names[i].y - 17;
  }

  const drag = useRef(false);
  const move = (e: React.PointerEvent) => {
    if (!onYear || !box.current) return;
    const px = e.clientX - box.current.getBoundingClientRect().left;
    const next = Math.max(1, Math.min(span, Math.round(((px - L) / (W - L - R)) * span)));
    if (next !== year) onYear(next);
  };
  const tagW = small ? 52 : 64;
  const tagX = Math.min(X(year) - tagW / 2, W - R - tagW / 2);
  return (
    <div
      ref={box}
      className="u3-chart"
      data-drag={onYear ? '' : undefined}
      onPointerDown={(e) => {
        drag.current = true;
        move(e);
      }}
      onPointerMove={(e) => {
        if (drag.current) move(e);
      }}
      onPointerUp={() => (drag.current = false)}
      onPointerCancel={() => (drag.current = false)}
      onPointerLeave={() => (drag.current = false)}
    >
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={describe}>
        {mark ? (
          <>
            <rect x={X(mark.from)} y={T} width={Math.max(0, X(Math.min(span, mark.to)) - X(mark.from))} height={H - T - B} fill="var(--cc-accent-wash)" />
            <text x={Math.min(X(mark.from) + (small ? 0 : 6), W - (small ? 150 : 190))} y={T - 10} data-accent="">
              {small ? mark.short : mark.label}
            </text>
          </>
        ) : null}
        {grid.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--cc-line)" />
            <text x={L - 8} y={Y(v) + 4} textAnchor="end">
              {small && v >= 1000 ? `${number(v / 1000)}k` : number(v)}
            </text>
          </g>
        ))}
        {years.map((v) => (
          <text key={v} x={X(v)} y={H - 10} textAnchor="middle">
            {v || 'today'}
          </text>
        ))}
        {[...lines].reverse().map((l) => {
          const c = WAY_COLOURS[l.colour];
          const flat = l.from[0] === l.from[1];
          return (
            <g key={l.key} data-u3-cost-line={l.key}>
              {flat ? null : (
                <polygon
                  points={`${X(0)},${Y(l.from[0])} ${X(span)},${Y(l.to[0])} ${X(span)},${Y(l.to[1])} ${X(0)},${Y(l.from[1])}`}
                  fill={c}
                  fillOpacity={l.colour === 'standard' ? 0.55 : 0.28}
                />
              )}
              {(flat ? ([0] as const) : ([0, 1] as const)).map((i) => (
                <line key={i} x1={X(0)} y1={Y(l.from[i])} x2={X(span)} y2={Y(l.to[i])} stroke={c} strokeWidth={l.colour === 'keep' ? 3 : 2} strokeDasharray={l.colour === 'retire' ? '5 4' : undefined} />
              ))}
            </g>
          );
        })}
        <line x1={X(year)} x2={X(year)} y1={T} y2={H - B} stroke="var(--cc-ink)" strokeWidth={1.5} />
        {lines.map((l) => (
          <circle key={l.key} cx={X(year)} cy={Y((at(year, 0, l) + at(year, 1, l)) / 2)} r={6} fill={WAY_COLOURS[l.colour]} stroke="var(--cc-surface)" strokeWidth={2} />
        ))}
        <rect x={tagX} y={H - B + 6} width={tagW} height={22} rx={6} fill="var(--cc-ink)" />
        <text x={tagX + tagW / 2} y={H - B + 21} textAnchor="middle" data-on-ink="">
          Year {number(year)}
        </text>
        {names.map(({ l, y }) => (
          <text key={l.key} x={W - R + 9} y={y} data-name="">
            {small ? (l.short ?? l.title) : l.title}
          </text>
        ))}
      </svg>
    </div>
  );
}

/** The figures of one year, a card per way under its colour. */
export function YearCards({ items }: { items: ReadonlyArray<{ key: string; title: string; amount: string; text: string; colour: WayColour } & Data> }) {
  return (
    <ol className="u3-years">
      {items.map(({ key, title, amount, text, colour, ...data }) => (
        <li key={key} {...data} style={{ '--u3-c': WAY_COLOURS[colour] } as React.CSSProperties}>
          <b>{title}</b>
          <strong>{amount}</strong>
          <span>{text}</span>
        </li>
      ))}
    </ol>
  );
}

export interface DriverPart {
  low: number;
  high: number;
  upgrades: number;
  care: number;
}
/** What an amount is made of: once, its range, at upgrades, every year. Bars share one scale. */
export function DriverBars({ rows, note }: { rows: ReadonlyArray<{ key: string; title: string; amount: string; text: string; part: DriverPart | null }>; note?: string }) {
  const max = Math.max(1, ...rows.map((r) => (r.part ? r.part.high + r.part.upgrades + r.part.care : 0)));
  const w = (v: number) => ({ width: `${(97 * v) / max}%` });
  return (
    <div className="u3-card u3-drivers">
      <ul className="u3-legend">
        <li data-k="once">Once, to get there</li>
        <li data-k="up">At SAP upgrades</li>
        <li data-k="care">Yearly care of the old program</li>
        <li data-k="range">Range</li>
      </ul>
      {rows.map((r) => (
        <div key={r.key} className="u3-driver" data-u3-driver={r.key}>
          <b>{r.title}</b>
          <span className="u3-dbar" aria-hidden={true}>
            {r.part && r.part.low > 0 ? <i data-k="once" style={w(r.part.low)} /> : null}
            {r.part && r.part.high > r.part.low ? <i data-k="range" style={w(r.part.high - r.part.low)} /> : null}
            {r.part && r.part.upgrades > 0 ? <i data-k="up" style={w(r.part.upgrades)} /> : null}
            {r.part && r.part.care > 0 ? <i data-k="care" style={w(r.part.care)} /> : null}
          </span>
          <strong>{r.amount}</strong>
          <p>{r.text}</p>
        </div>
      ))}
      {note ? <p className="u3-strip">{note}</p> : null}
    </div>
  );
}

/** Where a figure stands and where its limit is. Without a limit there is nothing to draw. */
export function LimitTrack({ value, limit }: { value: number; limit: number | null }) {
  if (limit === null || !(limit > 0)) return null;
  const max = Math.max(value, limit) * 1.12;
  return (
    <span className="u3-track" aria-hidden={true}>
      <i style={{ width: `${(100 * value) / max}%` }} />
      <u style={{ left: `${(100 * limit) / max}%` }} />
    </span>
  );
}

/** The quiet word under a control: whose figure it is. */
export function ControlNote({ own, children, ...data }: { own?: boolean; children: React.ReactNode } & Data) {
  return (
    <small {...data} className="u3-ctlnote" data-own={own ? '' : undefined}>
      {children}
    </small>
  );
}

export function SelectField({ label, value, options, onChange, disabled, ...data }: { label: string; value: string; options: ReadonlyArray<{ value: string; label: string }>; onChange: (value: string) => void; disabled?: boolean } & Data) {
  const id = useId();
  return (
    <div className="u3-field">
      <label htmlFor={id}>{label}</label>
      <select {...data} id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Rows of figures a person may change: a name, and groups of one or two fields under a small head. */
export function FigureRows({ rows }: { rows: ReadonlyArray<{ key: string; id?: string; title: string; note?: React.ReactNode; groups: ReadonlyArray<{ title: string; join?: string; fields: readonly React.ReactNode[] }> } & Data> }) {
  return (
    <div className="u3-figrows">
      {rows.map(({ key, id, title, note, groups, ...data }) => (
        <div key={key} {...data} id={id} className="u3-figrow">
          <h4>{title}</h4>
          {groups.map((g) => (
            <fieldset key={g.title}>
              <legend>{g.title}</legend>
              {g.fields.length === 0 ? (
                <span className="u3-nofig">none</span>
              ) : (
                <div data-two={g.fields.length > 1 ? '' : undefined}>
                  {g.fields.map((f, i) => (
                    <React.Fragment key={i}>
                      {i > 0 ? <span>{g.join ?? 'to'}</span> : null}
                      {f}
                    </React.Fragment>
                  ))}
                </div>
              )}
            </fieldset>
          ))}
          {note ? <div className="u3-fignote">{note}</div> : null}
        </div>
      ))}
    </div>
  );
}

/**
 * A figure typed exactly. What is typed stays on screen; a figure outside its bounds is not taken and says why. An
 * empty field goes back to the figure it had before (`onCommit(null)` lets the page decide which that is).
 */
export function FigureInput({ label, value, read, onCommit, own = false, disabled, placeholder, ...data }: { label: string; value: number | null; read: (raw: string, badInput: boolean) => { value: number | null; problem: string | null }; onCommit: (value: number | null) => void; own?: boolean; disabled?: boolean; placeholder?: string } & Data) {
  const id = useId();
  const [typed, setTyped] = useState<{ text: string; bad: boolean; at: number | null } | null>(null);
  const got = typed ? read(typed.text, typed.bad) : null;
  // A figure set from elsewhere (reset, another field) replaces what was typed.
  const mine = typed !== null && got !== null && (Object.is(got.value, value) || Object.is(typed.at, value));
  const problem = mine ? got.problem : null;
  return (
    <span className="u3-figbox">
      <input
        {...data}
        type="number"
        inputMode="decimal"
        min={0}
        step="any"
        className="u3-fig"
        aria-label={label}
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? `${id}-problem` : undefined}
        data-own={own ? '' : undefined}
        disabled={disabled}
        placeholder={placeholder}
        value={mine ? typed.text : value === null ? '' : String(value)}
        onChange={(e) => {
          const next = { text: e.target.value, bad: Boolean(e.target.validity?.badInput) };
          const r = read(next.text, next.bad);
          setTyped({ ...next, at: r.value ?? value });
          if (r.value !== null) onCommit(r.value);
        }}
        onBlur={() => {
          if (!typed || problem) return;
          if (typed.text.trim() === '' && !typed.bad) onCommit(null);
          setTyped(null);
        }}
      />
      {problem ? (
        <small id={`${id}-problem`} role="alert" className="u3-problem">
          {problem}
        </small>
      ) : null}
    </span>
  );
}
