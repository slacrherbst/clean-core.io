'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Compass, Link2 } from 'lucide-react';
import UiButton, { TextButton } from './Button';

/**
 * The guide's bar (3.9.3, ADR-154): docked at the foot of the window, one step of a tour in one line, never over the
 * page: the page gets the bar's height as room below it. The step is announced when it changes.
 */
export function TourBar({ step, of, title, text, onLeave, onCopy, onBack, onNext }: { step: number; of: number; title: string; text: string; onLeave: () => void; onCopy: () => Promise<boolean>; onBack: (() => void) | null; onNext: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState<number | null>(null);
  useEffect(() => {
    const root = document.documentElement;
    const bar = ref.current;
    if (!bar) return undefined;
    const read = () => root.style.setProperty('--u3-tour', `${bar.offsetHeight}px`);
    read();
    const seen = new ResizeObserver(read);
    seen.observe(bar);
    return () => {
      seen.disconnect();
      root.style.removeProperty('--u3-tour');
    };
  }, []);
  return (
    <section ref={ref} className="u3-tour cc-no-print" aria-label="Guide through the example" data-demo-guide={step}>
      <div className="u3-tour-in">
        <p className="u3-tour-n">
          {`Tour, ${step} of ${of}`}
          <span aria-hidden={true}>
            {Array.from({ length: of }, (_, i) => (
              <i key={i} data-done={i < step ? '' : undefined} />
            ))}
          </span>
        </p>
        <div aria-live="polite" className="u3-tour-say">
          <h2>{title}</h2>
          <p>{text}</p>
        </div>
        <div className="u3-tour-acts">
          <TextButton onClick={onLeave} data-demo-guide-leave="">
            Leave the tour
          </TextButton>
          <button type="button" className="u3-link" aria-label="Copy the link to this step" data-demo-guide-copy="" onClick={async () => setCopied((await onCopy()) ? step : null)}>
            <Link2 size={16} aria-hidden={true} />
            <span aria-live="polite">{copied === step ? 'Copied' : 'Copy link'}</span>
          </button>
          {onBack ? (
            <UiButton variant="secondary" onClick={onBack} data-demo-guide-back="">
              Back
            </UiButton>
          ) : null}
          <UiButton variant="primary" onClick={onNext} iconEnd={<ArrowRight size={16} aria-hidden={true} />} data-demo-guide-next="">
            {step < of ? 'Next' : 'Finish'}
          </UiButton>
        </div>
      </div>
    </section>
  );
}

/** The way into the guide, in the head of the window. */
export function TourButton({ at, of, onClick }: { at: number; of: number; onClick: () => void }) {
  return (
    <button type="button" className="u3-tourbtn" onClick={onClick} aria-label={at ? `Resume the tour, step ${at} of ${of}` : 'Take the tour'} data-demo-guide-open={at}>
      <Compass size={16} aria-hidden={true} />
      <span>{at ? `Resume the tour, ${at} of ${of}` : 'Take the tour'}</span>
    </button>
  );
}
