'use client';

import React from 'react';
import { arrowHead, edgeLabelAt, figureCaption, figurePage, figureParts, processFigureSvg, shapeGeometry, type ProcessFigure } from '@/lib/process-figure';

/**
 * Figure 1 on screen: the same drawing the files carry (`lib/process-figure.ts`), a step a button that opens its text.
 * On a phone the figure steps back for a line; the steps read as the list below it. The frame and the caption are the
 * kit's (`Figure`).
 */
export function DocFigure({ figure, open, onStep }: { figure: ProcessFigure; open: number | null; onStep: (position: number) => void }) {
  const { x, y, width, height } = figure.box;
  return (
    <div data-doc-figure="">
      {/* Print / PDF (owner 26.11.2026, "im Bildumbruch nicht lesbar"): the screen figure scrolls sideways and would be
          cut at the sheet's edge, so paper gets the parts the files carry — whole rows, a wide figure on landscape
          sheets (`figureParts`, `figurePage`). The markup is our own, from `processFigureSvg`; a text added there has to be escaped there. */}
      <div data-doc-figure-print={figurePage(figure).orientation} className="hidden print:block">
        {figureParts(figure).map((part) => (
          <div key={part.index} data-doc-figure-print-part={part.index} className="break-inside-avoid">
            <div className="[&>svg]:mx-auto [&>svg]:block [&>svg]:h-auto [&>svg]:max-w-full" dangerouslySetInnerHTML={{ __html: processFigureSvg(figure, part) }} />
            <p className="m-0 mt-1 text-center cc-text-cell italic">{figureCaption(figure, part)}</p>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto max-sm:hidden print:hidden">
        <svg
          role="group"
          aria-label={figureCaption(figure)}
          viewBox={`${x} ${y} ${width} ${height}`}
          className="block h-auto w-full"
          style={{ minWidth: Math.min(width, Math.max(720, width * 0.6)) }}
        >
          <g fill="none" stroke="var(--cc-ink-muted)" strokeWidth={1.5}>
            {figure.edges.map((e) => (
              <path key={e.id} d={`M${e.points.map((p) => `${p.x} ${p.y}`).join(' L')}`} />
            ))}
          </g>
          <g fill="var(--cc-ink-muted)">
            {figure.edges.map((e) => (
              <path key={e.id} d={arrowHead(e.points)} />
            ))}
            {figure.edges.filter((e) => e.label).map((e) => {
              const at = edgeLabelAt(e);
              return (
                <text key={e.id} x={at.x} y={at.y} fontSize={11}>
                  {e.label}
                </text>
              );
            })}
          </g>
          {figure.shapes.map((s) => {
            const g = shapeGeometry(s);
            const o = g.outline;
            const here = s.step !== null && s.step === open;
            const stroke = here ? 'var(--cc-accent)' : o.strong ? 'var(--cc-ink)' : 'var(--cc-ink-muted)';
            const strokeWidth = here || o.strong ? 3 : 1.5;
            const shape = o.kind === 'rect'
              ? <rect x={o.x} y={o.y} width={o.width} height={o.height} rx={10} fill={here ? 'var(--cc-accent-wash)' : 'var(--cc-surface)'} stroke={stroke} strokeWidth={strokeWidth} />
              : o.kind === 'diamond'
                ? <path d={`M${o.x + o.width / 2} ${o.y} L${o.x + o.width} ${o.y + o.height / 2} L${o.x + o.width / 2} ${o.y + o.height} L${o.x} ${o.y + o.height / 2} Z`} fill="var(--cc-surface)" stroke={stroke} strokeWidth={strokeWidth} />
                : <circle cx={o.x + o.width / 2} cy={o.y + o.height / 2} r={Math.min(o.width, o.height) / 2} fill="var(--cc-surface)" stroke={stroke} strokeWidth={strokeWidth} />;
            const body = (
              <>
                <title>{`${s.name}${s.anchor ? ` · ${s.anchor}` : ''}`}</title>
                {shape}
                {g.number ? (
                  <>
                    <circle cx={g.number.cx} cy={g.number.cy} r={9} fill="var(--cc-surface-muted)" />
                    <text x={g.number.cx} y={g.number.cy + 4} fontSize={11} fontWeight={700} textAnchor="middle" fill="var(--cc-ink)">
                      {g.number.text}
                    </text>
                  </>
                ) : null}
                {g.name.map((t, i) => (
                  <text key={i} x={t.x} y={t.y} fontSize={12} textAnchor="middle" fill="var(--cc-ink)">
                    {t.text}
                  </text>
                ))}
                {g.anchor ? (
                  <text x={g.anchor.x} y={g.anchor.y} fontSize={11} textAnchor="middle" fill="var(--cc-ink-muted)" fontFamily="var(--font-cc-mono, monospace)">
                    {g.anchor.text}
                  </text>
                ) : null}
              </>
            );
            if (s.step === null) return <g key={s.id} data-doc-figure-element={s.id}>{body}</g>;
            return (
              <g
                key={s.id}
                data-doc-figure-step={s.step}
                role="button"
                tabIndex={0}
                aria-label={`Step ${s.step}: ${s.name}${s.anchor ? `, ${s.anchor}` : ''}`}
                aria-pressed={here}
                className="cursor-pointer"
                onClick={() => onStep(s.step as number)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onStep(s.step as number);
                  }
                }}
              >
                {body}
              </g>
            );
          })}
        </svg>
      </div>
      <p data-doc-figure-phone="" className="m-0 hidden max-sm:block">
        The picture needs a wider screen. It is in Analyze and in the files you download, except the plain text. The list below has every step.
      </p>
    </div>
  );
}
