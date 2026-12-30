'use client';

import React from 'react';
import { ArrowRight, Check, Briefcase, CodeXml, Landmark, UserRound } from 'lucide-react';
import UiButton, { jumpTo, TextButton } from './Button';

export type UiView = 'business' | 'it' | 'management';
export const UI_VIEWS: readonly UiView[] = ['business', 'it', 'management'];
export const UI_VIEW_NAMES: Readonly<Record<UiView, string>> = { business: 'Business', it: 'IT', management: 'Management' };
const ICONS = { business: Briefcase, it: CodeXml, management: Landmark } as const;

/** Who is reading? Three large segments in the pinned head; each says what its view answers. Lower while the page scrolls. */
export function ViewSwitch({ label, value, asks, onChange }: { label: string; value: UiView; asks: Readonly<Record<UiView, string>>; onChange: (view: UiView) => void }) {
  const onKey = (event: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = UI_VIEWS[(UI_VIEWS.indexOf(value) + step + 3) % 3];
    (event.currentTarget.children[UI_VIEWS.indexOf(next)] as HTMLElement | undefined)?.focus();
    onChange(next);
  };
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKey} className="u3-views">
      {UI_VIEWS.map((v) => {
        const Icon = ICONS[v];
        return (
          <button key={v} type="button" role="radio" data-u3-view={v} aria-label={UI_VIEW_NAMES[v]} aria-description={asks[v]} aria-checked={v === value} tabIndex={v === value ? 0 : -1} onClick={() => onChange(v)}>
            <span>
              <Icon size={20} aria-hidden={true} />
            </span>
            <span>
              <b>{UI_VIEW_NAMES[v]}</b>
              <small>{asks[v]}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The short guide for a first look: one card per view, three places to look at, on to the next view. */
export function ViewGuide({
  view,
  who,
  title,
  text,
  points,
  next,
  onPoint,
  headingRef,
  nextKey,
  onNext,
  onBack,
  onEnd,
}: {
  view: UiView;
  who: string;
  title: string;
  text: string;
  /** `target` is the id of the section the point leads to. */
  points: ReadonlyArray<{ title: string; text: string; target: string }>;
  next: string;
  /** Replaces the jump to an element id: the target is then whatever the page's own jump reads. */
  onPoint?: (target: string) => void;
  /** Takes the focus when a stop is reached by its button. */
  headingRef?: React.Ref<HTMLHeadingElement>;
  nextKey?: string;
  onNext: () => void;
  onBack?: () => void;
  onEnd: () => void;
}) {
  const at = UI_VIEWS.indexOf(view);
  return (
    <section aria-label="First look: three views" data-u3-guide={view} className="u3-guide">
      <header>
        <b>First look: three views</b>
        <ol>
          {UI_VIEWS.map((v, i) => (
            <li key={v} aria-current={v === view ? 'step' : undefined} data-analyze-guide-step={i === at ? 'on' : i < at ? 'done' : 'next'}>
              <span className="u3-n" data-on={v === view ? '' : undefined}>
                {i < at ? <Check size={12} aria-hidden={true} /> : i + 1}
              </span>
              {UI_VIEW_NAMES[v]}
              {i < at ? <span className="sr-only">, seen</span> : null}
            </li>
          ))}
        </ol>
        <TextButton onClick={onEnd} data-analyze-guide-end="">
          End the guide
        </TextButton>
      </header>
      <div className="u3-guide-body">
        <div>
          <p className="u3-eyebrow">
            <UserRound size={15} aria-hidden={true} />
            {who}
          </p>
          <h2 ref={headingRef} tabIndex={-1} data-analyze-guide-title="" className="u3-h2">
            {title}
          </h2>
          <p className="u3-sub">{text}</p>
        </div>
        <ol data-analyze-guide-points="">
          {points.map((p, i) => (
            <li key={p.title}>
              <button type="button" data-analyze-guide-point={i + 1} onClick={() => (onPoint ?? jumpTo)(p.target)}>
                <span className="u3-n" data-on="">
                  {i + 1}
                </span>
                <span>
                  <b>{p.title}</b>, {p.text}
                </span>
              </button>
            </li>
          ))}
        </ol>
        <div className="u3-guide-on">
          <UiButton onClick={onNext} iconEnd={<ArrowRight size={20} aria-hidden={true} />} data-analyze-guide-next={nextKey ?? ''}>
            {next}
          </UiButton>
          {onBack ? (
            <TextButton onClick={onBack} data-analyze-guide-back="">
              Back
            </TextButton>
          ) : null}
        </div>
      </div>
    </section>
  );
}
