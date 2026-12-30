import React from 'react';
import { ArrowRight } from 'lucide-react';
import { WithLines } from './LineChip';
import { Actions } from './Button';
import type { LineRange } from './lines';

export type Lines = LineRange | readonly LineRange[] | null;
type Data = { [data: `data-${string}`]: string | undefined };

/** The white card. `pad` gives it the standard inner space; `quiet` is the dashed one for what is not there. */
export function Card({ children, pad = false, tone, id, label, ...data }: { children: React.ReactNode; pad?: boolean; tone?: 'quiet' | 'info'; id?: string; label?: string } & Data) {
  return (
    <div {...data} id={id} role={label ? 'group' : undefined} aria-label={label} data-pad={pad ? '' : undefined} data-tone={tone} className="u3-card">
      {children}
    </div>
  );
}

/** A section of the page: heading, one sentence, content. `side` stands at the right end of the heading row. */
export function Section({ id, title, sub, side, children, ...data }: { id?: string; title: React.ReactNode; sub?: React.ReactNode; side?: React.ReactNode; children?: React.ReactNode } & Data) {
  return (
    <section {...data} id={id} className="u3-section">
      <div className="u3-head">
        <div className="min-w-0">
          <h2 className="u3-h2">{title}</h2>
          {sub ? <p className="u3-sub">{sub}</p> : null}
        </div>
        {side}
      </div>
      {children ? <div className="u3-section-body">{children}</div> : null}
    </section>
  );
}

export interface Fact {
  icon: React.ReactNode;
  title: string;
  text?: string;
  lines?: Lines;
  /** Names the fact in the document (`data-facet`), where a page has a fixed set of them. */
  facet?: string;
  data?: Record<`data-${string}`, string>;
}

/**
 * The first card of every page: what the page answers, one or two sentences, the main action, and three to four facts.
 * It carries the page's `h1`. `linked` draws the facts as a chain (people who follow one another).
 */
export function Opening({
  eyebrow,
  title,
  lead,
  actions,
  factsTitle,
  facts,
  factsNote,
  linked = false,
  ...data
}: { eyebrow?: React.ReactNode; title: React.ReactNode; lead?: React.ReactNode; actions?: React.ReactNode; factsTitle: string; facts: readonly Fact[]; /** One quiet sentence under the facts. */ factsNote?: React.ReactNode; linked?: boolean } & Data) {
  return (
    <div {...data} data-u3-opening="" className="u3-card u3-open">
      <div className="u3-say">
        {eyebrow ? <div className="u3-eyebrow">{eyebrow}</div> : null}
        <h1 data-stage-title="" className="u3-h1">
          {title}
        </h1>
        {lead ? (
          <p data-stage-lead="" className="u3-lead">
            {lead}
          </p>
        ) : null}
        {actions ? <Actions>{actions}</Actions> : null}
      </div>
      <div className="u3-facts" data-linked={linked ? '' : undefined}>
        <h2>{factsTitle}</h2>
        <ul>
          {facts.map((f) => (
            <li key={f.title} data-facet={f.facet}>
              <span className="u3-round">{f.icon}</span>
              <span>
                <b {...f.data}>{f.text || !f.lines ? f.title : <WithLines text={f.title} lines={f.lines} />}</b>
                {f.text ? (
                  <small>
                    <WithLines text={f.text} lines={f.lines} />
                  </small>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
        {factsNote ? <p className="u3-factsnote">{factsNote}</p> : null}
      </div>
    </div>
  );
}

export interface PictureNode {
  icon: React.ReactElement<{ x?: number; y?: number; width?: number; height?: number }>;
  label: string;
  /** `strong` filled accent, `muted` grey ring, `warn` amber (a signal). */
  tone?: 'plain' | 'strong' | 'muted' | 'warn';
}

/** Two or three circles in a row with a word under each. `links[i]` joins node i with the next one. */
export function StepPicture({ nodes, links = [] }: { nodes: readonly PictureNode[]; links?: ReadonlyArray<'solid' | 'dashed' | 'none'> }) {
  const at = nodes.length === 2 ? [80, 260] : nodes.length === 1 ? [170] : [52, 170, 288];
  return (
    <svg viewBox="0 0 340 92" className="u3-pic" aria-hidden={true}>
      {nodes.slice(1).map((_, i) =>
        (links[i] ?? 'solid') === 'none' ? null : (
          <line key={i} x1={at[i] + 28} y1={40} x2={at[i + 1] - 28} y2={40} stroke="var(--cc-accent-line)" strokeWidth={3} strokeDasharray={links[i] === 'dashed' ? '6 6' : undefined} />
        ),
      )}
      {nodes.map((n, i) => {
        const tone = n.tone ?? 'plain';
        const ring = { plain: 'var(--cc-accent)', strong: 'var(--cc-accent)', muted: 'var(--cc-ink-muted)', warn: 'var(--cc-warning-line)' }[tone];
        const fill = { plain: 'var(--cc-surface)', strong: 'var(--cc-accent)', muted: 'var(--cc-surface)', warn: 'var(--cc-warning-bg)' }[tone];
        return (
          <g key={i}>
            <circle cx={at[i]} cy={40} r={25} fill={fill} stroke={ring} strokeWidth={2} />
            <g color={tone === 'strong' ? 'var(--cc-on-dark)' : ring}>{React.cloneElement(n.icon, { x: at[i] - 11, y: 29, width: 22, height: 22 })}</g>
            <text x={at[i]} y={86}>
              {n.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Small bars against a dashed limit; `over` marks the one above it. */
export function LimitPicture({ bars }: { bars: ReadonlyArray<{ height: number; label: string; over?: boolean }> }) {
  return (
    <svg viewBox="0 0 340 92" className="u3-pic" aria-hidden={true}>
      <line x1={60} y1={28} x2={280} y2={28} stroke="var(--cc-ink-muted)" strokeWidth={2} strokeDasharray="6 6" />
      {bars.map((b, i) => {
        const x = 170 + (i - (bars.length - 1) / 2) * 68;
        return (
          <g key={i}>
            <rect x={x - 17} y={66 - b.height} width={34} height={b.height} rx={3} fill={b.over ? 'var(--cc-accent)' : 'var(--cc-accent-line)'} />
            <text x={x} y={86}>
              {b.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export interface TalkItem {
  picture: React.ReactNode;
  title: string;
  text: string;
  lines?: Lines;
  /** The last line of the card: "Ask: …", "The price: …". */
  ask: string;
  askLabel?: string;
}

/** Cards worth talking about, two or three in a row, every role on one line across neighbours. */
export function TalkCards({ items }: { items: readonly TalkItem[] }) {
  // Rows of three; one or two left over stand wide at the start (5 = 2 + 3, 4 = 2 + 2).
  const wide = items.length % 3 === 0 ? 0 : items.length % 3 === 2 ? 2 : items.length === 1 ? 1 : 4;
  return (
    <div className="u3-talk">
      {items.map(({ picture, ...t }, i) => (
        <article key={t.title} data-wide={i < wide ? '' : undefined} className="u3-card u3-t">
          {picture}
          <h3>{t.title}</h3>
          <p>
            <WithLines text={t.text} lines={t.lines} />
          </p>
          <p className="u3-q">
            <span>{t.askLabel ?? 'Ask'}:</span> {t.ask}
          </p>
        </article>
      ))}
    </div>
  );
}

/** Two to four big figures in one card; `children` are folded details under them. */
export function Figures({ items, children }: { items: ReadonlyArray<{ value: string; title: string; text: string; lines?: Lines }>; children?: React.ReactNode }) {
  return (
    <div className="u3-card u3-figs" style={{ '--u3-n': items.length } as React.CSSProperties}>
      {items.map((f) => (
        <div key={f.title} className="u3-f">
          <strong data-long={f.value.length > 9 ? '' : undefined}>{f.value}</strong>
          <h3>{f.title}</h3>
          <p>
            <WithLines text={f.text} lines={f.lines} />
          </p>
        </div>
      ))}
      {children}
    </div>
  );
}

/** Several `Fold`s in one card. */
export function FoldList({ children }: { children: React.ReactNode }) {
  return <div className="u3-card u3-foldlist">{children}</div>;
}

export type PillTone = 'neutral' | 'error' | 'warning' | 'info' | 'proven' | 'draft';

/** A state in one word. Colour only as a signal: red and amber for severity, green for proven, dashed for a draft. */
export function Pill({ tone = 'neutral', icon, children, title }: { tone?: PillTone; icon?: React.ReactNode; children: React.ReactNode; title?: string }) {
  return (
    <span className="u3-pill" data-tone={tone} title={title}>
      {icon}
      {children}
    </span>
  );
}

/** The square mark before a row: an icon, a number, a letter. */
export function Tile({ children, size, tone }: { children: React.ReactNode; size?: 'l' | 'xl'; tone?: 'strong' | 'none' }) {
  return (
    <span className="u3-tile" data-size={size} data-tone={tone}>
      {children}
    </span>
  );
}

export interface TableGroup {
  key: string;
  mark?: React.ReactNode;
  markTone?: 'error' | 'warning' | 'neutral' | 'info' | 'accent';
  title: string;
  note?: string;
  count?: React.ReactNode;
  rows: ReadonlyArray<{ key: string; cells: readonly React.ReactNode[] }>;
}

const cols = (widths: readonly number[]) => widths.map((w) => `minmax(0, ${w}fr)`).join(' ');

/**
 * Rows in columns, with or without group rows. First column bold; a technical name goes in `<code>`.
 * `more` stands under the last row (a "show all" button of a long list).
 */
export function GroupedTable({ label, columns, widths, groups, more }: { label: string; columns: readonly string[]; widths?: readonly number[]; groups: readonly TableGroup[]; more?: React.ReactNode }) {
  const grouped = groups.some((g) => g.title);
  const style = { '--u3-cols': cols(widths ?? columns.map(() => 1)) } as React.CSSProperties;
  return (
    <div role="table" aria-label={label} className="u3-card u3-table" data-grouped={grouped ? '' : undefined} style={style}>
      <div role="rowgroup">
        <div role="row" className="u3-row" data-head="">
          {columns.map((c) => (
            <span key={c} role="columnheader">
              {c}
            </span>
          ))}
        </div>
      </div>
      {groups.map((g) => (
        <div role="rowgroup" key={g.key} data-u3-group={g.key}>
          {g.title ? (
            <div role="row">
              <div role="cell" aria-colspan={columns.length} className="u3-group">
                <span className="u3-mark" data-tone={g.markTone} aria-hidden={true}>
                  {g.mark}
                </span>
                <h3>{g.title}</h3>
                <p>{g.note}</p>
                <span>{g.count ?? g.rows.length}</span>
              </div>
            </div>
          ) : null}
          {g.rows.map((r) => (
            <div role="row" className="u3-row" key={r.key}>
              {r.cells.map((c, i) => (
                <span key={i} role="cell">
                  {c}
                </span>
              ))}
            </div>
          ))}
        </div>
      ))}
      {more ? <div className="u3-more">{more}</div> : null}
    </div>
  );
}

/** Rows that start with an icon tile, under an optional big figure ("6 of 7 tasks …"). */
export function IconRows({
  label,
  head,
  columns,
  widths,
  rows,
  children,
}: {
  label: string;
  head?: { figure: string; of?: string; title: string; text?: string };
  columns: readonly string[];
  widths?: readonly number[];
  rows: ReadonlyArray<{ key: string; icon: React.ReactNode; cells: readonly React.ReactNode[]; none?: boolean }>;
  children?: React.ReactNode;
}) {
  const style = { '--u3-cols': cols(widths ?? columns.map(() => 1)) } as React.CSSProperties;
  return (
    <div className="u3-card u3-std" style={style}>
      {head ? (
        <div className="u3-stdhead">
          <strong>
            {head.figure} {head.of ? <small>{head.of}</small> : null}
          </strong>
          <div>
            <b>{head.title}</b>
            {head.text ? <p>{head.text}</p> : null}
          </div>
        </div>
      ) : null}
      <div role="table" aria-label={label}>
        <div role="row" className="u3-irow" data-head="">
          <span role="presentation" />
          {columns.map((c) => (
            <span key={c} role="columnheader">
              {c}
            </span>
          ))}
        </div>
        {rows.map((r) => (
          <div role="row" className="u3-irow" key={r.key} data-none={r.none ? '' : undefined}>
            <span role="presentation" className="u3-tile" data-tone={r.none ? 'none' : undefined}>
              {r.icon}
            </span>
            {r.cells.map((c, i) => (
              <span key={i} role="cell">
                {c}
              </span>
            ))}
          </div>
        ))}
      </div>
      {children}
    </div>
  );
}

/** What of several cases this program is: all are named, one is marked. */
export function PlayStrip({ label, items, active }: { label: string; items: ReadonlyArray<{ icon: React.ReactNode; title: string; text: string }>; active: number }) {
  return (
    <ol className="u3-play" aria-label={label}>
      {items.map((p, i) => (
        <li key={p.title} aria-current={i === active ? 'true' : undefined}>
          {p.icon}
          <span>
            <b>{p.title}</b>
            {i === active ? 'This program. ' : ''}
            {p.text}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Questions the code cannot answer: number or icon, question, and who can answer it (or a control in that place). */
export function AskList({
  items,
  children,
}: {
  items: ReadonlyArray<{ title: string; text: React.ReactNode; mark?: React.ReactNode; who?: { icon: React.ReactNode; title: string; text?: React.ReactNode }; side?: React.ReactNode }>;
  children?: React.ReactNode;
}) {
  return (
    <div className="u3-card">
      <ol className="u3-ask">
        {items.map((a, i) => (
          <li key={a.title}>
            <Tile size="l">{a.mark ?? i + 1}</Tile>
            <div>
              <h3>{a.title}</h3>
              <p>{a.text}</p>
            </div>
            {a.side ??
              (a.who ? (
                <div className="u3-who">
                  {a.who.icon}
                  <span>
                    <b className="u3-b">{a.who.title}</b>
                    {a.who.text}
                  </span>
                </div>
              ) : null)}
          </li>
        ))}
      </ol>
      {children}
    </div>
  );
}

/** Today's code beside what takes its place. */
export function BeforeAfter({ code, after }: { code: string; after: React.ReactNode }) {
  return (
    <div className="u3-ba">
      <div>{code}</div>
      <ArrowRight size={20} aria-label="becomes" />
      <div>
        <span>{typeof after === 'string' ? after.split(/(?<=_)/).map((part, i) => (i ? <React.Fragment key={i}><wbr />{part}</React.Fragment> : part)) : after}</span>
      </div>
    </div>
  );
}

/** Two or three cards side by side; one under the other on a narrow screen. */
export function Columns({ of, aligned, children }: { of: 2 | 3; /** Two cards of four parts each (pills, title, text, boxes): the parts of one row stand at one height. */ aligned?: boolean; children: React.ReactNode }) {
  return (
    <div className={of === 2 ? 'u3-two' : 'u3-three'} data-rows={aligned ? '4' : undefined}>
      {children}
    </div>
  );
}

/** What is missing, could not be read or does not exist yet: said in words, with what would change it. Never leave a block out silently. */
export function Honest({ icon, title, text, lines, next, actions }: { icon?: React.ReactNode; title: string; text: string; lines?: Lines; next?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="u3-card u3-honest" data-pad="" data-tone="quiet" data-u3-honest="">
      {icon}
      <h3>{title}</h3>
      <p>
        <WithLines text={text} lines={lines} />
      </p>
      {next ? <p>{next}</p> : null}
      {actions ? <Actions>{actions}</Actions> : null}
    </div>
  );
}

/** Why something cannot be shown, as reasons with their lines. */
export function Why({ icon, title, reasons }: { icon: React.ReactNode; title: string; reasons: ReadonlyArray<{ text: string; lines?: Lines }> }) {
  return (
    <div className="u3-card u3-why" data-tone="info">
      <span>{icon}</span>
      <div>
        <h3>{title}</h3>
        <ul>
          {reasons.map((r) => (
            <li key={r.text}>
              <WithLines text={r.text} lines={r.lines} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Stations on one line. `off` = not reached; `last` = reached, nothing after it. */
export function Walk({ items }: { items: ReadonlyArray<{ title: string; text?: string; place?: string; state?: 'on' | 'last' | 'off' }> }) {
  return (
    <ol className="u3-walk" style={{ '--u3-n': items.length } as React.CSSProperties}>
      {items.map((w) => (
        <li key={w.title} data-state={w.state ?? 'on'}>
          {w.place ? <em>{w.place}</em> : null}
          <b>{w.title}</b>
          {w.text}
        </li>
      ))}
    </ol>
  );
}

/** Cost of the ways as bars from 0 to the dearest one; the hatched part is the range. */
export function WayBars({
  rows,
}: {
  rows: ReadonlyArray<{ key: string; title: string; badge?: React.ReactNode; amount: string; low: number; high: number; text: string; strong?: boolean }>;
}) {
  const max = Math.max(1, ...rows.map((r) => r.high));
  return (
    <div className="u3-ways">
      {rows.map((r) => (
        <div key={r.key} className="u3-way" data-strong={r.strong ? '' : undefined}>
          <b>
            {r.title} {r.badge}
          </b>
          <strong>{r.amount}</strong>
          <span className="u3-bar" aria-hidden={true}>
            <i style={{ width: `${(100 * r.low) / max}%` }} />
            <u style={{ left: `${(100 * r.low) / max}%`, width: `${(100 * Math.max(0, r.high - r.low)) / max}%` }} />
          </span>
          <p>{r.text}</p>
        </div>
      ))}
    </div>
  );
}

/** The last card of every page: what was reached, and the way to the next tool. */
export function Closing({ title, text, note, actions, ...data }: { title: string; text: React.ReactNode; note?: React.ReactNode; actions: React.ReactNode } & Data) {
  return (
    <div {...data} data-u3-closing="" className="u3-card u3-fin">
      <div>
        <h2 className="u3-h2">{title}</h2>
        <p className="u3-sub">{text}</p>
        {note ? <p className="u3-hint">{note}</p> : null}
      </div>
      <Actions>{actions}</Actions>
    </div>
  );
}

/** Where the page's statements come from, in one quiet line under the closing card. */
export function FootNotes({ items }: { items: readonly React.ReactNode[] }) {
  return (
    <p className="u3-foot">
      {items.map((t, i) => (
        <span key={i}>{t}</span>
      ))}
    </p>
  );
}

/** A named successor in a table cell. */
export const To = ({ children }: { children: React.ReactNode }) => <span className="u3-to">{children}</span>;
/** "None known" in a table cell. */
export const None = ({ children }: { children: React.ReactNode }) => <span className="u3-no">{children}</span>;
/** Several pills in a row, above a card title. */
export const Pills = ({ children }: { children: React.ReactNode }) => <div className="u3-pills">{children}</div>;
