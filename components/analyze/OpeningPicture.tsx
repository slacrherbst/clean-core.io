'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { OpeningPainter, type Palette } from '@/components/analyze/opening-painter';
import { strokesOf, type OpeningScene } from '@/lib/analyze-opening-scene';
import type { OpeningPhase, OpeningRule } from '@/lib/analyze-opening';

const COLOURS: Readonly<Record<Exclude<keyof Palette, 'font'>, string>> = {
  ink: '--cc-ink',
  muted: '--cc-ink-muted',
  faint: '--cc-code-muted',
  accent: '--cc-accent',
  accentSoft: '--cc-accent-wash',
  line: '--cc-line',
  surface: '--cc-surface',
  canvas: '--cc-page',
  arrow: '--cc-field-border',
  onAccent: '--cc-on-dark',
};

function paletteOf(el: HTMLElement): Palette {
  const style = getComputedStyle(el);
  const out = { font: style.fontFamily } as Palette;
  for (const [k, name] of Object.entries(COLOURS)) out[k as Exclude<keyof Palette, 'font'>] = style.getPropertyValue(name).trim() || style.color;
  return out;
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(Math.max(a, b), x));

/**
 * The picture of the opening screen: the canvas, the lens on one real place of the code while it is read, and the note
 * on one real rule while the rules are counted. `clock` is read on every frame, so the picture moves smoothly while
 * the words around it render a few times a second.
 */
export default function OpeningPicture({
  source,
  scene,
  clock,
  still,
  at,
  phase,
  place,
  rule,
  label,
}: {
  source: string;
  scene: OpeningScene | null;
  clock: React.RefObject<number>;
  /** Nothing moves: one frame, drawn again only when it changes. */
  still: boolean;
  /** The clock as the words around the picture last read it; a still picture is drawn from it. */
  at: number;
  phase: OpeningPhase;
  place: OpeningRule | null;
  rule: OpeningRule | null;
  label: string;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const painter = useRef<OpeningPainter | null>(null);
  const hot = rule && scene ? (scene.own[rule.line - 1] ?? -1) : -1;
  const hotRef = useRef(hot);
  const lines = useMemo(() => source.split(/\r\n|\r|\n/), [source]);
  // Counts the changes of the picture's size, so that the lens and the note find their place again.
  const [sized, setSized] = useState(0);

  // The moment a frame shows: the running clock, or the one moment of a still picture.
  const momentRef = useRef(() => clock.current);
  useEffect(() => {
    hotRef.current = hot;
    momentRef.current = () => (still ? at : clock.current);
  }, [hot, still, at, clock]);

  useEffect(() => {
    const el = stage.current;
    const cv = canvas.current;
    if (!el || !cv) return undefined;
    const p = new OpeningPainter(cv, strokesOf(source), paletteOf(el));
    painter.current = p;
    const fit = () => {
      const r = el.getBoundingClientRect();
      p.resize(r.width, r.height);
      p.frame(momentRef.current(), hotRef.current);
      setSized((n) => n + 1);
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => {
      watch.disconnect();
      painter.current = null;
    };
  }, [source]);

  useEffect(() => {
    painter.current?.setScene(scene);
    painter.current?.frame(momentRef.current(), hotRef.current);
  }, [scene, source]);
  useEffect(() => {
    if (still) painter.current?.frame(at, hot);
  }, [still, at, hot]);

  useEffect(() => {
    if (still) return undefined;
    let frame = 0;
    const tick = () => {
      painter.current?.frame(clock.current, hotRef.current);
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [still, clock]);

  // The lens stands under its line, the note beside its step; both inside the picture.
  useLayoutEffect(() => {
    const p = painter.current;
    const el = lens.current;
    if (!p || !el || !place) return;
    const at = p.lineAt(place.line);
    const { width, height, small } = p.size();
    if (!at) return;
    const x = small ? (width - el.offsetWidth) / 2 : clamp(at.x + at.w / 2 - el.offsetWidth / 2, 0, width - el.offsetWidth);
    el.style.transform = `translate(${x}px, ${clamp(at.y + 26, 0, height - el.offsetHeight - 4)}px)`;
  }, [place, sized]);
  useLayoutEffect(() => {
    const p = painter.current;
    const el = note.current;
    const b = hot >= 0 ? p?.nodeAt(hot) : null;
    if (!p || !el || !b) return;
    const { width, height } = p.size();
    const above = b.cy + b.h / 2 + el.offsetHeight + 16 > height;
    const y = above ? b.cy - b.h / 2 - el.offsetHeight - 16 : b.cy + b.h / 2 + 14;
    el.style.transform = `translate(${clamp(b.cx - el.offsetWidth / 2, 0, width - el.offsetWidth)}px, ${y}px)`;
  }, [rule, hot, sized]);

  return (
    <div ref={stage} className="u3-opening-stage" data-analyze-opening-picture={phase}>
      <canvas ref={canvas} role="img" aria-label={label} />
      <div ref={lens} className="u3-lens" data-on={phase === 'read' && place ? '' : undefined} aria-hidden={true}>
        {place ? (
          <>
            <pre>
              {[place.line - 1, place.line, place.line + 1]
                .filter((n) => n >= 1 && n <= lines.length)
                .map((n) => (
                  <span key={n} data-on={n === place.line ? '' : undefined}>
                    <i>{n}</i>
                    {lines[n - 1]}
                  </span>
                ))}
            </pre>
            <p>{place.label}</p>
          </>
        ) : null}
      </div>
      <div ref={note} className="u3-callout" data-on={phase === 'rules' && hot >= 0 ? '' : undefined} aria-hidden={true}>
        {rule ? (
          <>
            <b>{rule.label}</b>
            <span>Program line {rule.line}</span>
          </>
        ) : null}
      </div>
    </div>
  );
}
