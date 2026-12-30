'use client';

import React, { useState } from 'react';
import { TextButton } from './Button';
import LineChip from './LineChip';
import type { LineRange } from './lines';

export interface LanePart {
  id: string;
  icon: React.ReactNode;
  /** A technical name is written in the code face. */
  name: string;
  code?: boolean;
  sub: string;
  /** The panel beside the picture. */
  detail: {
    text: string;
    artefact: string;
    lines: readonly LineRange[];
    /** Further lines than the ones shown. */
    moreLines?: number;
    objects: readonly string[];
    level: string;
    open: string;
    openNow?: boolean;
  };
  /** Ids of the parts this one calls. */
  uses: readonly string[];
}

/**
 * The parts of a solution in lanes, top to bottom. A part picked (ink) marks the ones it is connected with (accent) and
 * says at the right what it is, which old lines it takes over and what is open.
 */
export function LaneDiagram({ label, lanes, start }: { label: string; lanes: ReadonlyArray<{ title: string; parts: readonly LanePart[]; ground?: boolean }>; start: string }) {
  const all = lanes.flatMap((l) => l.parts);
  const [at, setAt] = useState(start);
  const part = all.find((p) => p.id === at) ?? all[0];
  if (!part) return null;
  const usedBy = all.filter((p) => p.uses.includes(part.id));
  const uses = all.filter((p) => part.uses.includes(p.id));
  const near = new Set([...usedBy, ...uses].map((p) => p.id));
  const go = (list: readonly LanePart[]) =>
    list.length === 0 ? (
      'Nothing in this picture'
    ) : (
      <span className="u3-lane-go">
        {list.map((p) => (
          <TextButton key={p.id} onClick={() => setAt(p.id)}>
            {p.name}
          </TextButton>
        ))}
      </span>
    );
  const d = part.detail;
  return (
    <div className="u3-card u3-lanes" data-lanes="">
      <div role="group" aria-label={label}>
        {lanes.map((l) => (
          <div key={l.title} className="u3-lane" data-ground={l.ground ? '' : undefined}>
            <span>{l.title}</span>
            <div>
              {l.parts.map((p) => (
                <button key={p.id} type="button" data-lane-part={p.id} data-near={near.has(p.id) ? '' : undefined} aria-pressed={p.id === part.id} onClick={() => setAt(p.id)}>
                  {p.icon}
                  <span>
                    <b data-code={p.code ? '' : undefined}>{p.name}</b>
                    <small>{p.sub}</small>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="u3-lane-info" aria-live="polite" data-lane-detail={part.id}>
        <p className="u3-eyebrow">{part.sub}</p>
        <h3 data-code={part.code ? '' : undefined}>{part.name}</h3>
        <p>{d.text}</p>
        <dl>
          <div>
            <dt>Artefact</dt>
            <dd>{d.artefact}</dd>
          </div>
          <div>
            <dt>Old lines</dt>
            <dd>
              {d.lines.length === 0
                ? 'None. It is new.'
                : d.lines.map((l, i) => (
                    <React.Fragment key={i}>
                      <LineChip lines={l} />{' '}
                    </React.Fragment>
                  ))}
              {d.moreLines ? `and ${d.moreLines} more` : null}
            </dd>
          </div>
          {d.objects.length > 0 ? (
            <div>
              <dt>Objects</dt>
              <dd>
                {d.objects.map((o) => (
                  <code key={o}>{o}</code>
                ))}
              </dd>
            </div>
          ) : null}
          <div>
            <dt>Level</dt>
            <dd>{d.level}</dd>
          </div>
          <div data-open={d.openNow ? '' : undefined}>
            <dt>Open</dt>
            <dd>{d.open}</dd>
          </div>
          <div>
            <dt>Used by</dt>
            <dd>{go(usedBy)}</dd>
          </div>
          <div>
            <dt>Uses</dt>
            <dd>{go(uses)}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
