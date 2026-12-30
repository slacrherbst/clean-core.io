'use client';

import React, { useEffect, useRef } from 'react';
import { Play, UserRound } from 'lucide-react';
import CcButton from '@/components/cc/Button';
import { ViewGuide } from '@/components/ui393';
import { useAnalyzeGuide } from '@/hooks/useAnalyzeGuide';
import { switchStageView } from '@/lib/location-search';
import {
  ANALYZE_GUIDE_ASK_EVENT,
  ANALYZE_OPENING_ASK_EVENT,
  guideStop,
  nextGuideView,
  previousGuideView,
  type GuideFacts,
  type GuideView,
} from '@/lib/analyze-opening';

/** The attribute the numbered markers hang on; `app/globals.css` draws them. */
export const GUIDE_MARK_ATTR = 'data-guide-mark';

function reducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * The numbered markers on the page's real elements: set while the stop stands, kept on elements that render later
 * (the map arrives after the page), taken off when the stop goes. A marker is an outline and a number at the
 * element's corner — it covers nothing (plan §0).
 */
function useGuideMarks(targets: readonly string[], active: boolean): void {
  const key = targets.join('\u0000');
  useEffect(() => {
    if (!active) return undefined;
    const list = key.split('\u0000');
    const apply = () => {
      list.forEach((selector, i) => {
        let el: Element | null = null;
        try {
          el = document.querySelector(selector);
        } catch {
          el = null;
        }
        if (el && el.getAttribute(GUIDE_MARK_ATTR) !== String(i + 1)) el.setAttribute(GUIDE_MARK_ATTR, String(i + 1));
      });
    };
    apply();
    const observer = new MutationObserver(() => apply());
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      document.querySelectorAll(`[${GUIDE_MARK_ATTR}]`).forEach((el) => el.removeAttribute(GUIDE_MARK_ATTR));
    };
  }, [key, active]);
}

/**
 * The guide through the three views — one card inside the page, between the title and the answer (mockup states
 * 4–6, ADR-146). It pushes the page down and covers nothing; it says who the view is for, the question it answers
 * and where this program's answer stands, with numbered markers on those elements. *Next* moves to the next view,
 * a view chosen in the switch moves the guide too, *End the guide* ends it at every stop, and Help brings it back.
 * It replaces nothing: the coach marks retired with the workspace page stay retired (ADR-109 (5)).
 */
export default function AnalyzeGuide({ projectId, view, facts }: { projectId: string; view: GuideView; facts?: GuideFacts }) {
  const guide = useAnalyzeGuide(projectId);
  const stop = guideStop(view, facts);
  useGuideMarks(
    stop.points.map((p) => p.target),
    guide.on,
  );
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownFor = useRef<GuideView | null>(null);
  useEffect(() => {
    // A stop reached by *Next* or *Back* takes the focus, so a keyboard reader goes on from it.
    if (!guide.on) {
      shownFor.current = null;
      return;
    }
    if (shownFor.current !== null && shownFor.current !== view) headingRef.current?.focus({ preventScroll: true });
    shownFor.current = view;
  }, [guide.on, view]);

  if (!guide.on) return null;
  const next = nextGuideView(view);
  const back = previousGuideView(view);
  const jump = (selector: string) => {
    let el: HTMLElement | null = null;
    try {
      el = document.querySelector<HTMLElement>(selector);
    } catch {
      el = null;
    }
    el?.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
  };

  return (
    <div data-analyze-guide={view} className="cc-no-print">
      <ViewGuide
        view={view}
        who={stop.who}
        title={stop.title}
        text={stop.body}
        points={stop.points.map((p) => ({ title: p.title, text: p.text, target: p.target }))}
        onPoint={jump}
        headingRef={headingRef}
        next={stop.next}
        nextKey={next ?? 'finish'}
        onNext={() => {
          if (next) switchStageView(next);
          else {
            guide.end();
            switchStageView('business');
          }
        }}
        onBack={back ? () => switchStageView(back) : undefined}
        onEnd={guide.end}
      />
    </div>
  );
}

/**
 * The one line after the guide (mockup state 7): the three views were seen, the best start is the walk-through,
 * and the guide is in Help. *Close* takes it away for this tab.
 */
export function AnalyzeGuideAfter({ projectId, onWalk }: { projectId: string; onWalk?: () => void }) {
  const guide = useAnalyzeGuide(projectId);
  if (!guide.after || guide.on) return null;
  return (
    <div
      role="status"
      data-analyze-guide-after=""
      className="cc-no-print mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-cc-row border border-cc-information-border border-l-4 border-l-cc-information bg-cc-information-bg px-4 py-2"
    >
      <p className="m-0 min-w-0 flex-1 basis-80 cc-text-cell text-cc-ink">
        <span className="font-bold">You have seen the three views.</span> Best start: walk through the process along the map. The guide is in Help
        whenever you want it again.
      </p>
      <span className="flex flex-wrap items-center gap-2">
        {onWalk ? (
          <CcButton
            variant="secondary"
            icon={<Play size={14} aria-hidden={true} />}
            onClick={() => {
              guide.closeAfter();
              onWalk();
            }}
            data-analyze-guide-after-walk=""
          >
            Walk me through it
          </CcButton>
        ) : null}
        <CcButton onClick={guide.closeAfter} data-analyze-guide-after-close="">
          Close
        </CcButton>
      </span>
    </div>
  );
}

/**
 * Below `sm` the shell's Help menu is not drawn, so the two entries it holds on Analyze — the guide and the opening —
 * stand here as quiet buttons at the foot of the Business view (owner decision 13.12.2026). They send the same events
 * the Help menu sends; nothing else changes.
 */
export function AnalyzeGuidePhoneEntry() {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-cc-line pt-4 sm:hidden" data-analyze-guide-phone="">
      <CcButton variant="ghost" icon={<UserRound size={16} aria-hidden={true} />} onClick={() => window.dispatchEvent(new Event(ANALYZE_GUIDE_ASK_EVENT))} data-analyze-guide-phone-guide="">
        Guide: the three views
      </CcButton>
      <CcButton variant="ghost" icon={<Play size={16} aria-hidden={true} />} onClick={() => window.dispatchEvent(new Event(ANALYZE_OPENING_ASK_EVENT))} data-analyze-guide-phone-opening="">
        Play the opening again
      </CcButton>
    </div>
  );
}
