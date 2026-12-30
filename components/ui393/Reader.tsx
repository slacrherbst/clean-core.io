'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Card, type Lines } from './Parts';
import { WithLines } from './LineChip';
import { jumpTo } from './Button';

const FIND = 'u3-find';
const NOW = 'u3-find-now';
const pinned = () => 56 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cc-stage-pin')) || 52);

interface HighlightSet {
  set: (name: string, value: unknown) => void;
  delete: (name: string) => void;
}
/** The browser's own text highlights: the found words are marked without touching the document's nodes. */
function highlights(): { registry: HighlightSet; make: (ranges: Range[]) => unknown } | null {
  const registry = (CSS as unknown as { highlights?: HighlightSet }).highlights;
  const Make = (window as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
  return registry && Make ? { registry, make: (ranges) => new Make(...ranges) } : null;
}

function find(root: HTMLElement, words: string): Range[] {
  const needle = words.toLowerCase();
  const out: Range[] = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode;
    if (node.parentElement?.closest('svg, script, style, [data-find-off]')) continue;
    const text = (node.nodeValue ?? '').toLowerCase();
    for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + needle.length)) {
      const range = document.createRange();
      range.setStart(node, i);
      range.setEnd(node, i + needle.length);
      out.push(range);
    }
  }
  return out;
}

/**
 * A document to read in place: its contents beside it, a search over all of it (Enter goes to the next place, folded
 * parts open), and a switch for the technical names (`SapName`). `chapters` are the ids of the `Chapter`s, in order.
 */
export function Reader({ title, chapters, names, placeholder, children, ...data }: { title: string; chapters: ReadonlyArray<{ id: string; title: string }>; names?: string; placeholder?: string; children: React.ReactNode; [data: `data-${string}`]: string | undefined | React.ReactNode }) {
  const [at, setAt] = useState(chapters[0]?.id ?? '');
  const [shown, setShown] = useState(false);
  const [words, setWords] = useState('');
  const [hit, setHit] = useState<{ count: number; now: number } | null>(null);
  const ranges = useRef<Range[]>([]);
  const body = useRef<HTMLDivElement>(null);
  const key = chapters.map((c) => c.id).join('|');

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const line = pinned() + 40;
      const ids = key.split('|');
      const passed = ids.filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= line);
      setAt(passed[passed.length - 1] ?? ids[0]);
    };
    const ask = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    ask();
    document.addEventListener('scroll', ask, { capture: true, passive: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener('scroll', ask, { capture: true });
    };
  }, [key]);

  const show = (now: number) => {
    const all = ranges.current;
    const range = all[now];
    const h = highlights();
    if (h) {
      h.registry.set(FIND, h.make(all.filter((_, i) => i !== now)));
      h.registry.set(NOW, h.make(range ? [range] : []));
    }
    if (!range) return;
    for (let el = range.startContainer.parentElement; el && el !== body.current; el = el.parentElement) if (el instanceof HTMLDetailsElement) el.open = true;
    const box = range.getBoundingClientRect();
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollBy({ top: box.top - Math.round(window.innerHeight * 0.4), behavior: still ? 'auto' : 'smooth' });
  };
  const clear = () => {
    ranges.current = [];
    const h = highlights();
    h?.registry.delete(FIND);
    h?.registry.delete(NOW);
  };
  useEffect(() => clear, []);
  const search = (text: string) => {
    setWords(text);
    const t = text.trim();
    if (t.length < 2 || !body.current) {
      clear();
      setHit(null);
      return;
    }
    ranges.current = find(body.current, t);
    setHit({ count: ranges.current.length, now: 0 });
    const h = highlights();
    h?.registry.set(FIND, h.make(ranges.current));
    h?.registry.delete(NOW);
  };
  const next = () => {
    if (!hit || hit.count === 0) return;
    show(hit.now % hit.count);
    setHit({ ...hit, now: (hit.now % hit.count) + 1 });
  };

  const attrs = Object.fromEntries(Object.entries(data).filter(([k]) => k.startsWith('data-'))) as Record<string, string>;
  return (
    <div {...attrs} className="u3-doc" data-names={shown ? '' : undefined}>
      <div className="u3-card u3-toc cc-no-print">
        <h3>Contents</h3>
        <nav aria-label={title}>
          {chapters.map((c, i) => (
            <a
              key={c.id}
              href={`#${c.id}`}
              aria-current={c.id === at ? 'true' : undefined}
              onClick={(e) => {
                e.preventDefault();
                jumpTo(c.id);
              }}
            >
              <i>{i + 1}</i>
              {c.title}
            </a>
          ))}
        </nav>
      </div>
      <Card>
        <form
          role="search"
          className="u3-docbar"
          onSubmit={(e) => {
            e.preventDefault();
            next();
          }}
        >
          <label>
            Find
            <input type="search" value={words} placeholder={placeholder} onChange={(e) => search(e.target.value)} data-doc-find="" />
          </label>
          <output aria-live="polite">{hit === null ? '' : hit.count === 0 ? 'Nothing found' : hit.now === 0 ? `${hit.count} ${hit.count === 1 ? 'place' : 'places'}, press Enter` : `${hit.now} of ${hit.count}`}</output>
          {names ? (
            <label>
              <input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} data-doc-names="" />
              {names}
            </label>
          ) : null}
        </form>
        <div ref={body} data-doc-body="">
          {children}
        </div>
      </Card>
    </div>
  );
}

export function Chapter({ id, n, title, text, children, ...data }: { id: string; n: number; title: string; text?: React.ReactNode; children?: React.ReactNode; [data: `data-${string}`]: string | undefined | React.ReactNode }) {
  const attrs = Object.fromEntries(Object.entries(data).filter(([k]) => k.startsWith('data-'))) as Record<string, string>;
  return (
    <section {...attrs} id={id} className="u3-ch">
      <h2>
        <i>{n}</i> {title}
      </h2>
      {text ? <p>{text}</p> : null}
      {children}
    </section>
  );
}

export function KeyValues({ rows }: { rows: ReadonlyArray<{ term: string; text: string; lines?: Lines }> }) {
  return (
    <dl className="u3-kv">
      {rows.map((r) => (
        <div key={r.term}>
          <dt>{r.term}</dt>
          <dd>
            <WithLines text={r.text} lines={r.lines} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A picture of the document with its caption. */
export function Figure({ caption, children }: { caption: React.ReactNode; children: React.ReactNode }) {
  return (
    <figure className="u3-figure">
      {children}
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

/** Numbered steps, one line each, that open in place. `open` and `onOpen` let a picture open one. */
export function StepFolds({ steps, open, onOpen }: { steps: ReadonlyArray<{ n: number; id: string; title: string; mark?: React.ReactNode; note: string; rows: ReadonlyArray<{ term: string; text: React.ReactNode }>; data?: { [data: `data-${string}`]: string } }>; open: number | null; onOpen: (n: number | null) => void }) {
  return (
    <div className="u3-stepfolds">
      {steps.map((s) => (
        <details
          key={s.id}
          id={s.id}
          {...s.data}
          open={open === s.n}
          onToggle={(e) => {
            const is = e.currentTarget.open;
            if (is && open !== s.n) onOpen(s.n);
            else if (!is && open === s.n) onOpen(null);
          }}
        >
          <summary>
            <i>{s.n}</i>
            <b>
              {s.title} {s.mark}
            </b>
            <small>{s.note}</small>
            <ChevronRight size={20} aria-hidden={true} />
          </summary>
          <dl>
            {s.rows.map((r) => (
              <div key={r.term}>
                <dt>{r.term}</dt>
                <dd>{r.text}</dd>
              </div>
            ))}
          </dl>
        </details>
      ))}
    </div>
  );
}

/** Rows in columns inside a document, in groups that fold; the first is open, others where `open` says so. One group without a title is a plain table. */
export function FoldingTable({ label, columns, widths, groups }: { label: string; columns: readonly string[]; widths: readonly number[]; groups: ReadonlyArray<{ key: string; title: string; note?: string; open?: boolean; rows: ReadonlyArray<{ key: string; cells: readonly React.ReactNode[] }> }> }) {
  const style = { '--u3-cols': widths.map((w) => `minmax(0, ${w}fr)`).join(' ') } as React.CSSProperties;
  const rows = (list: (typeof groups)[number]['rows']) =>
    list.map((r) => (
      <div role="row" key={r.key} className="u3-grow">
        {r.cells.map((c, i) => (
          <div role="cell" key={i}>
            {c}
          </div>
        ))}
      </div>
    ));
  const shown = groups.filter((g) => g.rows.length > 0);
  return (
    <div role="table" aria-label={label} className="u3-groups" style={style}>
      <div role="row" className="u3-grow" data-head="">
        {columns.map((c) => (
          <div role="columnheader" key={c}>
            {c}
          </div>
        ))}
      </div>
      {shown.map((g, i) =>
        g.title ? (
          <details key={g.key} data-group={g.key} open={i === 0 || g.open ? true : undefined}>
            <summary>
              <b>{g.title}</b>
              <span>{g.note}</span>
              <em>{g.rows.length}</em>
              <ChevronRight size={18} aria-hidden={true} />
            </summary>
            {rows(g.rows)}
          </details>
        ) : (
          <div key={g.key} role="rowgroup">
            {rows(g.rows)}
          </div>
        ),
      )}
    </div>
  );
}

/** A technical name under a plain one; shown when the reader asks for the names. */
export const SapName = ({ children }: { children: React.ReactNode }) => <span className="u3-sapname">{children}</span>;

/** The folds of an appendix, each in a frame of its own. */
export const Appendix = ({ children }: { children: React.ReactNode }) => <div className="u3-apx">{children}</div>;
