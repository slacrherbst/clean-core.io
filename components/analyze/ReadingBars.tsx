import React from 'react';
import { cn } from '@/lib/utils';
import { CATEGORICAL_CHART_COLORS, NOT_DETERMINED_CHART } from '@/lib/chart-colors';
import { RISK_CLASSES, type CoverageReading, type RiskReading } from '@/lib/run-readings';

/**
 * The slim bars of the *Risk* and *Coverage* facets (3.9.1), on the IT view and in the demo alike.
 *
 * One bar, at most three segments, and every segment's word and figure under it, so nothing is told by colour alone.
 * The classes take the categorical palette: a class is no severity, and none of them is green or red (DESIGN.md §1.8).
 * Spans throughout — the bar stands inside a facet that is a link.
 */
function Bar({ label, children }: { label: string; children?: React.ReactNode }) {
  return (
    <span role="img" aria-label={label} className="flex h-2 w-full gap-0.5 overflow-hidden rounded-cc-row bg-cc-surface-muted">
      {children}
    </span>
  );
}

const WORDS = 'mt-1 flex flex-wrap gap-x-3 cc-text-meta text-cc-ink';

/** The word and figure of a segment, with its colour. Hidden from a screen reader: the bar's name says the same. */
function Word({ mark, style, children }: { mark: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-start gap-1">
      <span className={cn('mt-1 h-2 w-2 shrink-0 rounded-[2px]', mark)} style={style} />
      {children}
    </span>
  );
}

const colorOf = (key: string) => CATEGORICAL_CHART_COLORS[RISK_CLASSES.findIndex((c) => c.key === key)].bg;

/** Critical and High findings by class. Nothing is drawn for a zero: the line under the figure says what it means. */
export function RiskBar({ risk }: { risk: RiskReading }) {
  if (risk.serious === 0) return null;
  return (
    <span className="mt-2 block" data-risk-bar={risk.serious}>
      <Bar label={`Critical and High findings by class: ${risk.classes.map((c) => `${c.count} ${c.label}`).join(', ')}.`}>
        {risk.classes.map((c) => (
          <span key={c.key} data-chart-segment="" data-risk-class={c.key} className={cn('h-full', colorOf(c.key))} style={{ flex: `${c.count} 0 0` }} />
        ))}
      </Bar>
      <span aria-hidden={true} className={WORDS}>
        {risk.classes.map((c) => (
          <Word key={c.key} mark={colorOf(c.key)}>
            {c.count} {c.label}
          </Word>
        ))}
      </span>
    </span>
  );
}

/**
 * Statements read, and how many of them no check could judge. Without a source there is no whole to draw, so the
 * figure stands alone. A missing part has no size anyone knows: it is named in the line below, never drawn.
 */
export function CoverageBar({ coverage }: { coverage: CoverageReading }) {
  if (coverage.statements === null) return null;
  const open = Math.min(coverage.places, coverage.statements);
  const assessed = coverage.statements - open;
  const n = (x: number) => x.toLocaleString('en');
  return (
    <span className="mt-2 block" data-coverage-bar={coverage.statements}>
      <Bar label={`Of ${n(coverage.statements)} statements read, ${n(assessed)} assessed and ${n(open)} not assessed.`}>
        {assessed > 0 ? <span data-chart-segment="" className="h-full min-w-0 bg-cc-chart-1" style={{ flex: `${assessed} 1 0` }} /> : null}
        {open > 0 ? (
          <span
            data-chart-segment=""
            data-not-determined=""
            className={cn('h-full shrink-0', NOT_DETERMINED_CHART.bg)}
            // Drawn to scale, never thinner than can be seen.
            style={{ width: `${Math.max(4, (open / coverage.statements) * 100)}%`, ...NOT_DETERMINED_CHART.hatch }}
          />
        ) : null}
      </Bar>
      <span aria-hidden={true} className={WORDS}>
        <Word mark="bg-cc-chart-1">
          {n(assessed)} {assessed === 1 ? 'statement' : 'statements'} assessed
        </Word>
        {open > 0 ? (
          <Word mark={NOT_DETERMINED_CHART.bg} style={NOT_DETERMINED_CHART.hatch}>
            {n(open)} not assessed
          </Word>
        ) : null}
      </span>
    </span>
  );
}
