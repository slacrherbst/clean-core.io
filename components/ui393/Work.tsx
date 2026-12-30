'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, File as FileIcon } from 'lucide-react';
import CcCodeSurface, { type CcCodeLine } from '@/components/cc/CodeSurface';
import { WithLines } from './LineChip';
import type { Lines } from './Parts';

type Data = { [data: `data-${string}`]: string | undefined };

const cols = (widths: readonly number[]) => widths.map((w) => `minmax(0, ${w}fr)`).join(' ');

/** How far something is: every reached stage is marked, not only one (`PlayStrip` marks the one case that holds). */
export function StageStrip({ label, items, ...data }: { label: string; items: ReadonlyArray<{ icon: React.ReactNode; title: string; text: string; done: boolean }> } & Data) {
  return (
    <ol {...data} className="u3-play" aria-label={label}>
      {items.map((p) => (
        <li key={p.title} data-on={p.done ? '' : undefined}>
          {p.icon}
          <span>
            <b>{p.title}</b>
            {p.text}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** One answer of two to five, in one frame: a filter, a reader. The selected one is ink. */
export function Segments<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: ReadonlyArray<{ value: T; label: string }>; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="u3-segs">
      {options.map((o) => (
        <button key={o.value} type="button" data-segment={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export interface ChainPart {
  key: string;
  icon: React.ReactNode;
  title: string;
  sub: string;
  /** Named, but not part of what was made: dashed. */
  none?: boolean;
}

/**
 * Parts that work one after the other, joined by arrows; `beside` runs along all of them. A click selects a part, the
 * three cells under it say what it is.
 */
export function PartChain({ label, parts, beside, value, onPick, cells }: { label: string; parts: readonly ChainPart[]; beside?: ChainPart; value: string; onPick: (key: string) => void; cells: ReadonlyArray<{ title: string; body: React.ReactNode; strong?: boolean }> }) {
  const button = (p: ChainPart, strip: boolean) => (
    <button key={p.key} type="button" data-chain-part={p.key} data-none={p.none ? '' : undefined} data-strip={strip ? '' : undefined} aria-pressed={p.key === value} onClick={() => onPick(p.key)}>
      <span>{p.icon}</span>
      <b>{p.title}</b>
      <small>{p.sub}</small>
    </button>
  );
  return (
    <>
      <div role="group" aria-label={label} className="u3-chain" style={{ '--u3-n': parts.length } as React.CSSProperties}>
        {parts.map((p) => button(p, false))}
        {beside ? button(beside, true) : null}
      </div>
      <div className="u3-card u3-cells" aria-live="polite">
        {cells.map((c) => (
          <div key={c.title}>
            <h3>{c.title}</h3>
            <div data-strong={c.strong ? '' : undefined}>{c.body}</div>
          </div>
        ))}
      </div>
    </>
  );
}

export interface PickItem {
  key: string;
  title: string;
  /** A number in front of the title. */
  mark?: React.ReactNode;
  /** A short word or an icon at the end. */
  end?: React.ReactNode;
  endTone?: 'ok' | 'bad';
}

/** A list to pick one entry from, under small headings. */
export function GroupedPickList({ label, groups, value, onPick, empty }: { label: string; groups: ReadonlyArray<{ key: string; title?: string; items: readonly PickItem[] }>; value: string | null; onPick: (key: string) => void; empty?: string }) {
  if (!groups.some((g) => g.items.length)) return <p className="u3-plist-none">{empty ?? 'Nothing to show.'}</p>;
  return (
    <div role="group" aria-label={label} className="u3-plist">
      {groups.map((g) =>
        g.items.length ? (
          <div key={g.key}>
            {g.title ? <h3>{g.title}</h3> : null}
            <ul>
              {g.items.map((i) => (
                <li key={i.key}>
                  <button type="button" data-pick={i.key} aria-current={i.key === value ? 'true' : undefined} onClick={() => onPick(i.key)}>
                    {i.mark !== undefined ? <i>{i.mark}</i> : null}
                    <span>{i.title}</span>
                    {i.end ? <em data-tone={i.endTone}>{i.end}</em> : null}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
    </div>
  );
}

/**
 * One routine at a time: the list, what it does in words, the old lines and the new ones. On a phone the two codes
 * share one place behind a switch.
 */
export function CodeCompare({
  list,
  title,
  mark,
  words,
  before,
  after,
}: {
  list: React.ReactNode;
  title: string;
  mark?: React.ReactNode;
  words: ReadonlyArray<{ title: string; text: React.ReactNode }>;
  before: { tab: string; head: React.ReactNode; lines: readonly CcCodeLine[]; empty?: React.ReactNode };
  after: { tab: string; head: React.ReactNode; lines: readonly CcCodeLine[]; empty?: React.ReactNode };
}) {
  const [side, setSide] = useState<'before' | 'after'>(after.lines.length ? 'after' : 'before');
  const pane = (key: 'before' | 'after', p: typeof before) => (
    <div className="u3-pane" data-side={key} data-on={side === key ? '' : undefined}>
      <p>{p.head}</p>
      {p.lines.length ? <CcCodeSurface lines={p.lines} label={p.tab} /> : <div className="u3-pane-none">{p.empty}</div>}
    </div>
  );
  return (
    <div className="u3-card u3-compare">
      <div className="u3-compare-list" tabIndex={0} role="region" aria-label="Routines">
        {list}
      </div>
      <div className="u3-words" aria-live="polite">
        <h3>
          {title} {mark}
        </h3>
        {words.map((w) => (
          <p key={w.title}>
            <b>{w.title}</b>
            {w.text}
          </p>
        ))}
      </div>
      <div className="u3-tabs">
        <Segments
          label="Old or new code"
          value={side}
          options={[
            { value: 'before', label: before.tab },
            { value: 'after', label: after.tab },
          ]}
          onChange={setSide}
        />
      </div>
      {pane('before', before)}
      {pane('after', after)}
    </div>
  );
}

/** A list at the left, one entry of it at the right, a line above and one below. */
export function Workbench({ top, list, children, foot, listWidth, ...data }: { top: React.ReactNode; list: React.ReactNode; children: React.ReactNode; foot?: React.ReactNode; listWidth?: string } & Data) {
  return (
    <div {...data} className="u3-card u3-bench" style={listWidth ? ({ '--u3-list': listWidth } as React.CSSProperties) : undefined}>
      <div className="u3-bench-top">{top}</div>
      <div className="u3-bench-body">
        <div>{list}</div>
        <div data-bench-detail="">{children}</div>
      </div>
      {foot ? <div className="u3-bench-foot">{foot}</div> : null}
    </div>
  );
}

/** "3 of 16 tried" with one bar per entry; over sixty entries one bar for the share. */
export function Meter({ done, bad = 0, total, what }: { done: number; bad?: number; total: number; what: string }) {
  const label = `${done} of ${total} ${what}${bad ? `, ${bad} ended differently` : ''}`;
  return (
    <>
      <strong className="u3-count">
        {done}{' '}
        <small>
          of {total} {what}
        </small>
      </strong>
      <span className="u3-meter" role="img" aria-label={label}>
        {total <= 60 ? (
          Array.from({ length: total }, (_, i) => <i key={i} data-tone={i < done - bad ? 'ok' : i < done ? 'bad' : undefined} />)
        ) : (
          <i data-share="" style={{ '--u3-share': `${(100 * done) / Math.max(1, total)}%` } as React.CSSProperties} />
        )}
      </span>
    </>
  );
}

/** What to take, and what should happen: the two halves of a case, the second one marked. */
export function CaseCard({ eyebrow, title, steps, hint, children, note }: { eyebrow: string; title: string; steps: ReadonlyArray<{ icon: React.ReactNode; title: string; text: string; lines?: Lines; strong?: boolean }>; hint?: { title: string; text: string }; children?: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="u3-case">
      <div>
        <div aria-live="polite">
          <p className="u3-eyebrow">{eyebrow}</p>
          <h3>{title}</h3>
          <ul>
            {steps.map((s) => (
              <li key={s.title} data-strong={s.strong ? '' : undefined}>
                <span>{s.icon}</span>
                <div>
                  <b>{s.title}</b>
                  <p>
                    <WithLines text={s.text} lines={s.lines} />
                  </p>
                </div>
              </li>
            ))}
          </ul>
          {hint ? (
            <p className="u3-hint">
              <b>{hint.title}</b> {hint.text}
            </p>
          ) : null}
        </div>
        {children ? <div className="u3-case-end">{children}</div> : null}
      </div>
      {note}
    </div>
  );
}

/** Something to know before starting, in the information colour. */
export function InfoNote({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="u3-note">
      {icon}
      <p>
        <b>{title}</b> {children}
      </p>
    </div>
  );
}

export interface FolderItem {
  key: string;
  icon: React.ReactNode;
  title: string;
  sub: string;
  pill?: React.ReactNode;
  /** Not needed by the reader who was picked; it stays readable and can still be opened. */
  quiet?: boolean;
}

export function FolderList({ label, items, value, onPick }: { label: string; items: readonly FolderItem[]; value: string; onPick: (key: string) => void }) {
  return (
    <div role="group" aria-label={label} className="u3-folders">
      {items.map((f) => (
        <button key={f.key} type="button" data-folder={f.key} data-quiet={f.quiet ? '' : undefined} aria-current={f.key === value ? 'true' : undefined} onClick={() => onPick(f.key)}>
          <span>{f.icon}</span>
          <span>
            <b>{f.title}</b>
            <small>{f.quiet ? 'not needed here' : f.sub}</small>
          </span>
          {f.pill}
        </button>
      ))}
    </div>
  );
}

export interface FolderFile {
  key?: string;
  title: React.ReactNode;
  text: React.ReactNode;
  path?: string;
  /** What can be done with this one file: a download of its own, a link to where it is made. */
  action?: React.ReactNode;
  data?: Data;
}

/**
 * One folder opened: its files, who needs it, what to know, and what can be done with it. `hidden` keeps a folder on
 * the page without showing it, so a jump or a print still finds it.
 */
export function FolderDetail({ title, text, files, names, facts, hidden, id, empty, children, ...data }: { hidden?: boolean; id?: string; title: string; text: React.ReactNode; files: readonly FolderFile[]; names: boolean; facts: ReadonlyArray<{ title: string; text: React.ReactNode }>; empty?: React.ReactNode; children?: React.ReactNode } & Data) {
  return (
    <div {...data} id={id} hidden={hidden} className="u3-folder">
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
        {files.length ? (
          <ul>
            {files.map((f, i) => (
              <li key={f.key ?? i} {...f.data}>
                <FileIcon size={20} aria-hidden={true} />
                <div>
                  <b>{f.title}</b>
                  {f.text}
                  {names && f.path ? <code>{f.path}</code> : null}
                </div>
                {f.action ? <div>{f.action}</div> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p data-folder-empty="">{empty}</p>
        )}
        {children ? <div className="u3-folder-more">{children}</div> : null}
      </div>
      <Definitions items={facts} />
    </div>
  );
}

/** A small sentence under the buttons of a card: what the next step is, or what a click does. */
export function ActionNote({ children, ...data }: { children: React.ReactNode } & Data) {
  return (
    <p {...data} className="u3-actnote">
      {children}
    </p>
  );
}

/** A box to tick at the end of a workbench's foot. */
export function CheckBox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="u3-check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

/** A link inside a sentence, a table cell or a row of links. `onClick` runs beside it (opening the place it jumps to);
 *  an address outside the site opens in a tab of its own. */
export function InlineLink({ href, onClick, children, ...data }: { href: string; onClick?: () => void; children: React.ReactNode } & Data) {
  const out = href.startsWith('http');
  if (out || href.startsWith('#') || href.startsWith('mailto:'))
    return (
      <a {...data} href={href} onClick={onClick} className="u3-inlink" {...(out ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {children}
      </a>
    );
  return (
    <Link {...data} href={href} onClick={onClick} className="u3-inlink">
      {children}
    </Link>
  );
}

/** A command to copy, in the code font. */
export function Command({ children }: { children: string }) {
  return <pre className="u3-command">{children}</pre>;
}

/** A term and its explanation, row by row. `wide` gives the term more room, `lined` draws a line between the rows. */
export function Definitions({ items, wide = false, lined = false }: { items: ReadonlyArray<{ title: React.ReactNode; text: React.ReactNode }>; wide?: boolean; lined?: boolean }) {
  return (
    <dl className="u3-defs" data-wide={wide ? '' : undefined} data-lined={lined ? '' : undefined}>
      {items.map((d, i) => (
        <div key={i}>
          <dt>{d.title}</dt>
          <dd>{d.text}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Plain lines under one another, inside a fold. Data attributes go on the list. */
export function LineList({ items, ...data }: { items: ReadonlyArray<{ key: string; id?: string; text: React.ReactNode; data?: Data }> } & Data) {
  return (
    <ul {...data} className="u3-lines">
      {items.map((i) => (
        <li key={i.key} id={i.id} {...i.data}>
          {i.text}
        </li>
      ))}
    </ul>
  );
}

/** Steps in their order, inside a fold. */
export function StepList({ items }: { items: readonly React.ReactNode[] }) {
  return (
    <ol className="u3-steps">
      {items.map((s, i) => (
        <li key={i}>{s}</li>
      ))}
    </ol>
  );
}

export interface FoldGroup {
  key: string;
  title: string;
  note?: string;
  /** The dot before the title: filled = done, amber ring = open, accent ring = to decide. */
  dot?: 'done' | 'open' | 'ask';
  open?: boolean;
  rows: ReadonlyArray<{ key: string; cells: readonly React.ReactNode[] } & Data>;
}

/** Rows in groups that fold, with their count. `head` names the table when it stands for a page of its own. */
export function FoldTable({ label, head, columns, widths, groups }: { label: string; head?: { title: string; text: string }; columns: readonly string[]; widths: readonly number[]; groups: readonly FoldGroup[] }) {
  return (
    <div className="u3-card u3-foldtable" role="group" aria-label={label} style={{ '--u3-cols': cols(widths) } as React.CSSProperties}>
      {head ? (
        <div className="u3-foldtable-head">
          <b>{head.title}</b>
          <span>{head.text}</span>
        </div>
      ) : null}
      <div className="u3-row" data-head="" aria-hidden={true}>
        {columns.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      {groups.map((g) => (
        <details key={g.key} data-u3-group={g.key} open={g.open}>
          <summary>
            <h3>
              {g.dot ? <span className="u3-dot" data-tone={g.dot} /> : null}
              {g.title}
            </h3>
            <p>{g.note}</p>
            <span>{g.rows.length}</span>
            <ChevronRight size={18} aria-hidden={true} />
          </summary>
          <ul>
            {g.rows.map(({ key, cells, ...data }) => (
              <li key={key} {...data} className="u3-row">
                {cells.map((c, i) => (
                  <div key={i} data-h={columns[i]}>
                    {c}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

/** `IconRows` with group headings, and with the column names in the rows where the head has no room. */
export function SectionRows({ label, head, columns, widths, groups }: { label: string; head?: { figure: string; of?: string; title: string; text?: string }; columns: readonly string[]; widths: readonly number[]; groups: ReadonlyArray<{ key: string; title?: string; note?: string; rows: ReadonlyArray<{ key: string; icon: React.ReactNode; tone?: 'proven'; title: React.ReactNode; sub?: string; cells: readonly React.ReactNode[] } & Data> }> }) {
  return (
    <div className="u3-card u3-std u3-secrows" data-cols={columns.length} style={{ '--u3-cols': cols(widths) } as React.CSSProperties}>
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
        {groups.map((g) => (
          <React.Fragment key={g.key}>
            {g.title ? (
              <div role="row" className="u3-secrow">
                <div role="cell">
                  <h3>{g.title}</h3>
                  <p>{g.note}</p>
                </div>
              </div>
            ) : null}
            {g.rows.map(({ key, icon, tone, title, sub, cells, ...data }) => (
              <div key={key} {...data} role="row" className="u3-irow">
                <span role="presentation" className="u3-tile" data-tone={tone}>
                  {icon}
                </span>
                <div role="cell">
                  {title}
                  {sub ? <small>{sub}</small> : null}
                </div>
                {cells.map((c, i) => (
                  <div key={i} role="cell" data-h={columns[i + 1]}>
                    {c}
                  </div>
                ))}
              </div>
            ))}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

