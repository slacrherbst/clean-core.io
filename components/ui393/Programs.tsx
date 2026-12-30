import React from 'react';
import { CircleCheck, CircleDot, CircleMinus, LoaderCircle, TriangleAlert } from 'lucide-react';

type Data = { [data: `data-${string}`]: string | undefined };

export type StandTone = 'ok' | 'next' | 'warn' | 'off' | 'busy';
const STAND_ICON = { ok: CircleCheck, next: CircleDot, warn: TriangleAlert, off: CircleMinus, busy: LoaderCircle } as const;

/** Where something stands, in one line: green is earned (signed), indigo is next, amber needs a look, grey waits. */
export function Stand({ tone, children }: { tone: StandTone; children: React.ReactNode }) {
  const Icon = STAND_ICON[tone];
  return (
    <span className="u3-stand" data-tone={tone}>
      <Icon size={16} aria-hidden={true} />
      <span>{children}</span>
    </span>
  );
}

export interface ProgramCard {
  id: string;
  /** The map's thumbnail or the sentence that stands in its place. */
  picture: React.ReactNode;
  title: React.ReactNode;
  /** The project's name under a business name. */
  under?: string | null;
  code?: string | null;
  meta: React.ReactNode;
  menu?: React.ReactNode;
  facts: ReadonlyArray<{ key: string; label: string; value: React.ReactNode }>;
  stands: ReadonlyArray<{ key: string; label: string; stand: React.ReactNode }>;
  action?: React.ReactNode;
  /** Said at the foot instead of nothing: a run that failed, a run on its way. */
  note?: React.ReactNode;
}

/** The programs side by side; every line of a card stands level with the same line of its neighbours. */
export function ProgramCards({ children, ...data }: { children: React.ReactNode } & Data) {
  return (
    <div {...data} className="u3-programs">
      {children}
    </div>
  );
}

export function ProgramCardView({ card: { picture, ...card } }: { card: ProgramCard }) {
  const titleId = `program-${card.id}`;
  return (
    <article aria-labelledby={titleId} data-program-tile={card.id} className="u3-card u3-program">
      <div className="u3-program-map">{picture}</div>
      <div className="u3-program-head">
        <div className="min-w-0">
          <h3 id={titleId}>{card.title}</h3>
          {card.under ? (
            <span className="u3-under" data-tile-project-name="">
              {card.under}
            </span>
          ) : null}
          {card.code ? <code>{card.code}</code> : null}
        </div>
        {card.menu}
      </div>
      <p className="u3-program-meta">{card.meta}</p>
      <dl>
        {card.facts.map((f) => (
          <div key={f.key} data-tile-fact={f.key}>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>
      <ul>
        {card.stands.map((s) => (
          <li key={s.key} data-tile-product={s.key}>
            <b>{s.label}</b>
            {s.stand}
          </li>
        ))}
      </ul>
      <div className="u3-program-foot">
        {card.note}
        {card.action}
      </div>
    </article>
  );
}

/** The last place of the grid: the way to one more. */
export function AddCard({ icon, title, text, action, ...data }: { icon: React.ReactNode; title: string; text: React.ReactNode; action: React.ReactNode } & Data) {
  return (
    <article {...data} className="u3-card u3-program u3-program-add" data-tone="quiet">
      <span className="u3-tile">{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </article>
  );
}

export interface ProgramRow {
  id: string;
  name: React.ReactNode;
  code?: string | null;
  tags?: React.ReactNode;
  score: number | null;
  scoreText: string;
  decision: string;
  stands: React.ReactNode;
  action?: React.ReactNode;
  changed: React.ReactNode;
  menu?: React.ReactNode;
  /** Under the row, over its whole width: figures, a run on its way, a run that failed. */
  note?: React.ReactNode;
}

/** The same programs as rows. On a phone every row is a card and each cell says its column. */
export function ProgramTable({ label, columns, rows, more }: { label: string; columns: { program: string; score: string; decision: string; stands: string; changed: string; actions: string }; rows: readonly ProgramRow[]; more?: React.ReactNode }) {
  return (
    <div className="u3-card u3-programlist" data-ws-list="">
      <div role="table" aria-label={label}>
        <div role="rowgroup">
          <div role="row" className="u3-prow" data-head="">
            <span role="columnheader">{columns.program}</span>
            <span role="columnheader">{columns.score}</span>
            <span role="columnheader">{columns.decision}</span>
            <span role="columnheader">{columns.stands}</span>
            <span role="columnheader">{columns.changed}</span>
            <span role="columnheader">
              <span className="sr-only">{columns.actions}</span>
            </span>
          </div>
        </div>
        <div role="rowgroup">
          {rows.map((r) => (
            <div key={r.id} role="row" className="u3-prow" data-workspace-card={r.id}>
              <div role="cell">
                {r.name}
                {r.code ? <code>{r.code}</code> : null}
                {r.tags}
              </div>
              <div role="cell" data-h={columns.score}>
                {r.scoreText}
                {r.score === null ? null : (
                  <span aria-hidden={true} className="u3-meter">
                    <i style={{ width: `${Math.max(0, Math.min(100, r.score))}%` }} />
                  </span>
                )}
              </div>
              <div role="cell" data-h={columns.decision}>
                {r.decision}
              </div>
              <div role="cell">
                {r.stands}
                {r.action}
              </div>
              <div role="cell" data-h={columns.changed}>
                {r.changed}
              </div>
              <div role="cell">{r.menu}</div>
              {r.note ? (
                <div role="cell" data-note="">
                  {r.note}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
      {more ? <div className="u3-prow-more">{more}</div> : null}
    </div>
  );
}

/** Rows of a folded card: a name and what goes with it, a date, an action. */
export function PlainRows({ items, label }: { label?: string; items: ReadonlyArray<{ key: string; name: React.ReactNode; text?: React.ReactNode; side?: React.ReactNode; action?: React.ReactNode; data?: Record<`data-${string}`, string> }> }) {
  return (
    <ul className="u3-plainrows" aria-label={label}>
      {items.map((i) => (
        <li key={i.key} {...i.data}>
          <div>
            <b>{i.name}</b>
            {i.text ? <p>{i.text}</p> : null}
          </div>
          <span>{i.side}</span>
          {i.action ?? <span />}
        </li>
      ))}
    </ul>
  );
}
