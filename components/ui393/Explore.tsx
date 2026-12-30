'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { WithLines } from './LineChip';
import type { Lines } from './Parts';
import { TextButton } from './Button';

/** One thing of a list a reader picks from: a rule, a routine. `aria-current` marks the chosen one (ink). */
export function PickList<T extends string>({ label, value, items, onPick, first = 6 }: { label: string; value: T | null; items: ReadonlyArray<{ value: T; title: string; note?: React.ReactNode }>; onPick: (value: T) => void; first?: number }) {
  const [all, setAll] = useState(false);
  const at = items.findIndex((i) => i.value === value);
  const shown = all || items.length <= first + 1 || at >= first ? items : items.slice(0, first);
  return (
    <div>
      <span className="u3-lab">{label}</span>
      <ul className="u3-explorelist" aria-label={label}>
        {shown.map((i) => (
          <li key={i.value}>
            <button type="button" aria-current={i.value === value ? 'true' : undefined} onClick={() => onPick(i.value)}>
              <span>{i.title}</span>
              {i.note ? <small>{i.note}</small> : null}
            </button>
          </li>
        ))}
      </ul>
      {shown.length < items.length ? <TextButton onClick={() => setAll(true)}>{`Show all ${items.length}`}</TextButton> : null}
    </div>
  );
}

export interface RecordItem {
  key: string;
  icon: React.ReactNode;
  title: string;
  text?: string;
  /** The technical name, shown when `names` is on. */
  name?: string | null;
  lines?: Lines;
  /** Lights the row's steps on the map; absent, the row is not a button. */
  onLight?: () => void;
  lit?: boolean;
}

/** Records the program touches, two columns with a tile each; `quiet` is the dashed card of what is only looked up. */
export function Records({ title, items, names, quiet = false, none, first = 10 }: { title: string; items: readonly RecordItem[]; names: boolean; quiet?: boolean; none: string; first?: number }) {
  const [all, setAll] = useState(false);
  const shown = all || items.length <= first + 2 ? items : items.slice(0, first);
  return (
    <div className="u3-card u3-records" data-pad="" data-tone={quiet ? 'quiet' : undefined}>
      <h3>{title}</h3>
      {items.length ? (
        <ul>
          {shown.map((r) => (
            <li key={r.key} data-fact-row={r.key} data-lit={r.lit ? '' : undefined}>
              {quiet ? null : <span className="u3-tile">{r.icon}</span>}
              <span>
                {r.onLight ? (
                  <button type="button" aria-pressed={r.lit ?? false} onClick={r.onLight} title={`${r.title}: show on the map`}>
                    {r.title}
                  </button>
                ) : (
                  <b className="u3-b">{r.title}</b>
                )}{' '}
                {r.text || r.lines ? (
                  <small>
                    <WithLines text={r.text ?? ''} lines={r.lines} />
                  </small>
                ) : null}
                {names && r.name ? <code>{r.name}</code> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="u3-sub">{none}</p>
      )}
      {shown.length < items.length ? <TextButton onClick={() => setAll(true)}>{`Show all ${items.length}`}</TextButton> : null}
    </div>
  );
}

/** Statements in one column inside a fold: a heading, one sentence, its lines. Long lists open in steps. `onLight` makes the heading a button that shows the statement on the map. */
export function Statements({ items, first = 12 }: { items: ReadonlyArray<{ key: string; title?: string; text: string; lines?: Lines; group?: string; lit?: boolean; onLight?: () => void; [data: `data-${string}`]: string | undefined }>; first?: number }) {
  const [shown, setShown] = useState(first);
  return (
    <>
      <ul className="u3-statements">
        {items.slice(0, shown).map((s, i) => {
          const heading = s.group && s.group !== items[i - 1]?.group ? s.group : null;
          const data = Object.fromEntries(Object.entries(s).filter(([k]) => k.startsWith('data-')));
          return (
            <React.Fragment key={s.key}>
              {heading ? <li data-heading="">{heading}</li> : null}
              <li {...data}>
                {s.title && s.onLight ? (
                  <button type="button" aria-pressed={s.lit ?? false} onClick={s.onLight} title={`${s.title}: show on the map`} className="u3-link">
                    {s.title}
                  </button>
                ) : s.title ? (
                  <b className="u3-b">{s.title}</b>
                ) : null}
                <span>
                  <WithLines text={s.text} lines={s.lines} />
                </span>
              </li>
            </React.Fragment>
          );
        })}
      </ul>
      {shown < items.length ? <TextButton onClick={() => setShown(shown + 60)}>{`Show ${Math.min(60, items.length - shown)} more of ${items.length}`}</TextButton> : null}
    </>
  );
}

export interface ScorePoint {
  key: string;
  title: string;
  text?: string;
  lines?: Lines;
  points: number;
}

/** The score as one bar: what the program keeps, and what each open point costs. Ticking a point moves it across. */
export function ScoreMoves({ score, base = score, points, verdictOf, of = 100, children }: { score: number; /** What is left when every point is taken off; below `score` where a floor holds it up. */ base?: number; points: readonly ScorePoint[]; verdictOf: (score: number, ticked: number) => { title: string; text: string }; of?: number; children?: React.ReactNode }) {
  const [on, setOn] = useState<readonly string[]>([]);
  const now = Math.min(of, Math.max(score, base + points.filter((p) => on.includes(p.key)).reduce((n, p) => n + p.points, 0)));
  const verdict = verdictOf(now, on.length);
  return (
    <div className="u3-score" data-u3-score={now}>
      <div className="u3-sbar" role="img" aria-label={`${now} of ${of} points`}>
        <span data-keep="" style={{ flexGrow: Math.max(now, 4) }}>
          {now}
        </span>
        {points
          .filter((p) => !on.includes(p.key) && p.points > 0)
          .map((p) => (
            <span key={p.key} style={{ flexGrow: p.points }}>
              {/* Drawn whole or not at all: a part too narrow for its figure leaves it to the list below. */}
              {p.points >= 3 ? <span>{`−${p.points}`}</span> : null}
            </span>
          ))}
      </div>
      <div className="u3-card u3-fix">
        <div>
          <ul>
            {points.map((p) => (
              <li key={p.key} data-u3-score-point={p.key}>
                <label>
                  <input type="checkbox" checked={on.includes(p.key)} onChange={(e) => setOn(e.target.checked ? [...on, p.key] : on.filter((k) => k !== p.key))} />
                  <b>{p.title}</b>
                  <output>+{p.points}</output>
                </label>
                {p.text || p.lines ? (
                  <small>
                    <WithLines text={p.text ?? ''} lines={p.lines} />
                  </small>
                ) : null}
              </li>
            ))}
          </ul>
          {children}
        </div>
        <div className="u3-scorebox" aria-live="polite" data-analyze-it-scorebox="">
          <strong>
            {now} <small>of {of}</small>
          </strong>
          <b>{verdict.title}</b>
          <p>{verdict.text}</p>
        </div>
      </div>
    </div>
  );
}

export interface Routine {
  key: string;
  title: string;
  /** The routine's name in the code; null for the start of the program. */
  name: string | null;
  from: number;
  to: number;
}
export interface CodeNote {
  key: string;
  line: number;
  title: string;
  text: string;
  /** What takes its place. */
  next?: string;
  pill: React.ReactNode;
  /** Red dot in the routine list. */
  heavy: boolean;
}

const KEYWORDS =
  /\b(FORM|ENDFORM|IF|ELSEIF|ELSE|ENDIF|SELECT|SINGLE|FROM|INTO|WHERE|AND|OR|NOT|CALL|FUNCTION|TRANSACTION|METHOD|ENDMETHOD|EXPORTING|IMPORTING|TABLES|EXCEPTIONS|PERFORM|USING|CHANGING|DATA|TYPE|UPDATE|MODIFY|DELETE|INSERT|SET|COMMIT|WORK|LOOP|AT|ENDLOOP|READ|TABLE|CASE|WHEN|ENDCASE|WRITE|MESSAGE|REPORT|PARAMETERS|CHECK|EXIT|RETURN|APPEND|TO|CLEAR|MOVE|DO|ENDDO|WHILE|ENDWHILE|TRY|CATCH|ENDTRY)\b/g;

/** One line of ABAP with quiet colours: comments, texts in quotes, keywords. Never changes the text. */
function Abap({ text }: { text: string }) {
  if (/^\*/.test(text)) return <s>{text}</s>;
  return (
    <>
      {text.split(/('[^']*')/).map((part, i) => {
        if (i % 2) return <q key={i}>{part}</q>;
        const cut = part.indexOf('"');
        const code = cut < 0 ? part : part.slice(0, cut);
        return (
          <React.Fragment key={i}>
            {code.split(KEYWORDS).map((t, j) => (j % 2 ? <em key={j}>{t}</em> : t))}
            {cut < 0 ? null : <s>{part.slice(cut)}</s>}
          </React.Fragment>
        );
      })}
    </>
  );
}

const PAGE = 400;

/**
 * The program, one routine at a time: routines, their code, and what was found in the lines shown. It opens at the top
 * of the program with no line chosen; only `start`, a line somebody asked for, opens another routine at that line.
 */
export function CodeExplorer({ source, routines, notes, start }: { source: string; routines: readonly Routine[]; notes: readonly CodeNote[]; start?: number | null }) {
  const lines = useMemo(() => source.split(/\r\n|\r|\n/), [source]);
  const own = useMemo(() => {
    const out = new Map<string, CodeNote[]>();
    for (const r of routines) out.set(r.key, []);
    for (const n of notes) {
      const r = routines.find((x) => n.line >= x.from && n.line <= x.to);
      if (r) out.get(r.key)!.push(n);
    }
    return out;
  }, [routines, notes]);
  const keyAt = (line: number | null | undefined) => (line ? routines.find((r) => line >= r.from && line <= r.to)?.key : undefined) ?? routines[0]?.key;
  const [at, setAt] = useState<string | undefined>(() => keyAt(start));
  const [line, setLine] = useState<number | null>(start ?? null);
  const [page, setPage] = useState(PAGE);
  const srcRef = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLUListElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const startSeen = useRef(start);
  useEffect(() => {
    if (start && start !== startSeen.current) {
      startSeen.current = start;
      setAt(routines.find((r) => start >= r.from && start <= r.to)?.key);
      setLine(start);
    }
  }, [start, routines]);
  // A line somebody asked for may stand in a routine far down the list: the list shows it.
  useEffect(() => {
    const list = listRef.current;
    const here = start && list ? list.querySelector<HTMLElement>(`[aria-current='true']`) : null;
    if (list && here) list.scrollTop = Math.max(0, here.offsetTop - list.clientHeight / 3);
  }, [start]);
  useEffect(() => {
    const box = srcRef.current;
    const row = line && box ? box.querySelector<HTMLElement>(`[data-n="${line}"]`) : null;
    if (box) box.scrollTop = row ? Math.max(0, row.offsetTop - box.clientHeight / 3) : 0;
    const note = line ? noteRef.current?.querySelector<HTMLElement>(`[data-line="${line}"]`) : null;
    if (note && noteRef.current?.parentElement) noteRef.current.parentElement.scrollTop = Math.max(0, note.offsetTop - 60);
  }, [line, at]);
  const routine = routines.find((r) => r.key === at) ?? routines[0];
  if (!routine) return null;
  const here = own.get(routine.key) ?? [];
  const marked = new Set(here.map((n) => n.line));
  const longest = Math.max(1, ...routines.map((r) => r.to - r.from));
  const from = line && line > routine.from + page ? Math.max(routine.from, line - 40) : routine.from;
  const shown = lines.slice(from - 1, Math.min(routine.to, from - 1 + page));
  return (
    <div className="u3-card u3-code" data-u3-code={routine.key} data-short={lines.length <= 24 ? '' : undefined}>
      <ul className="u3-rt" ref={listRef} aria-label="Routines">
        {routines.map((r) => {
          const f = own.get(r.key) ?? [];
          return (
            <li key={r.key}>
              <button
                type="button"
                aria-current={r.key === routine.key ? 'true' : undefined}
                onClick={() => {
                  setAt(r.key);
                  setPage(PAGE);
                  setLine(null);
                }}
              >
                <span>{r.title}</span>
                {f.length ? (
                  <span data-heavy={f.some((n) => n.heavy) ? '' : undefined} aria-label={`${f.length} findings${f.some((n) => n.heavy) ? ', one critical or high' : ''}`}>
                    {f.length}
                  </span>
                ) : null}
                <i aria-hidden={true} style={{ width: `${Math.max(3, (100 * (r.to - r.from)) / longest)}%` }} />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="u3-src" data-cc-code-surface="" ref={srcRef} tabIndex={0} role="region" aria-label={`Source of ${routine.title}`}>
        {shown.map((t, i) => {
          const n = from + i;
          const row = (
            <>
              <u>{n}</u>
              <span>
                <Abap text={t} />
              </span>
            </>
          );
          return marked.has(n) ? (
            <button key={n} type="button" data-n={n} data-hit="" aria-current={n === line ? 'true' : undefined} aria-label={`Line ${n}, ${here.find((x) => x.line === n)?.title}`} onClick={() => setLine(n)}>
              {row}
            </button>
          ) : (
            <div key={n} data-n={n} aria-current={n === line ? 'true' : undefined}>
              {row}
            </div>
          );
        })}
        {from - 1 + page < routine.to ? <TextButton onClick={() => setPage(page + PAGE)}>{`Show more of ${routine.to - routine.from + 1} lines`}</TextButton> : null}
      </div>
      <div className="u3-notes">
        <p>{routine.name ? `Routine ${routine.name}, lines ${routine.from}–${routine.to}` : `Lines ${routine.from}–${routine.to}`}</p>
        {here.length ? (
          <ul ref={noteRef}>
            {here.map((n) => (
              <li key={n.key} data-line={n.line} aria-current={n.line === line ? 'true' : undefined}>
                <button type="button" onClick={() => setLine(n.line)}>
                  <span>
                    {n.pill} <small>L{n.line}</small>
                  </span>
                  <b className="u3-b">{n.title}</b>
                  <small>{n.text}</small>
                  {n.next ? <small data-next="">{n.next}</small> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>Nothing was found in this routine.</p>
        )}
      </div>
    </div>
  );
}

/** The frame of the process map: its title and note, with the map and its own tool bar inside. */
export function MapCard({ title, note, children, ...data }: { title: string; note: string; children: React.ReactNode } & { [data: `data-${string}`]: string | undefined }) {
  return (
    <div {...data} className="u3-card u3-map">
      <h2 className="u3-h2">{title}</h2>
      {children}
      <p>{note}</p>
    </div>
  );
}
