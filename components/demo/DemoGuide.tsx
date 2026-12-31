'use client';

import React, { useCallback, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Pill, TourBar, TourButton } from '@/components/ui393';
import { DEMO_END_ROUTE, DEMO_GUIDE, DEMO_STEPS, demoPageOf, demoShareHref, demoStepHref, guidePlaceOf, hrefOfOldFragment, withGuidePlace, type DemoGuideFacts, type GuidePlace } from '@/lib/demo-guide';
import { DEMO_ROUTE } from '@/lib/demo-marks';
import { LOCATION_SEARCH_EVENT, stageViewOf, useLocationSearch } from '@/lib/location-search';

/** `/demo` opens with the guide at its first step; every other page of the demo without it. */
function placeAt(pathname: string, search: string): GuidePlace {
  return guidePlaceOf(search) ?? (pathname === DEMO_ROUTE ? { step: 1, running: true } : { step: 0, running: false });
}

const isHere = (step: number, pathname: string): boolean => {
  const s = DEMO_GUIDE[step - 1];
  return !!s && demoPageOf(pathname) === s.path;
};

/** Writes the place into the address of the page on screen, without a new history entry. */
function setPlace(place: GuidePlace): void {
  const { pathname, search, hash } = window.location;
  window.history.replaceState(null, '', withGuidePlace(`${pathname}${search}${hash}`, place));
  window.dispatchEvent(new Event(LOCATION_SEARCH_EVENT));
}

/** Brings the step's target under the pinned head; a target taller than the window starts at its top. */
function bringIntoView(el: Element, first: boolean): void {
  const pin = document.querySelector('[data-stage-head-pin]')?.getBoundingClientRect().bottom ?? 56;
  const top = el.getBoundingClientRect().top;
  // At the first step the page keeps its head, as long as the reader sees the target below it.
  if (first && window.scrollY === 0 && top > 0 && top < window.innerHeight * 0.75) return;
  window.scrollTo({ top: window.scrollY + top - pin - 14, behavior: 'instant' });
}

/** Marks what a step shows by a rule of its own: an attribute on the element would meet React still taking the page over. */
function outline(target: string): CSSStyleSheet {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`${target} { outline: 3px solid var(--cc-information); outline-offset: ${window.innerWidth < 641 ? 1 : 4}px; }`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  return sheet;
}

/**
 * The guide through the demo (ADR-154): the bar at the foot, the mark on what the step shows, and the links of the demo
 * that keep the reader's place. All of it lives in the address (`lib/demo-guide.ts`); nothing is stored.
 */
export default function DemoGuide({ facts }: { facts: DemoGuideFacts }) {
  const router = useRouter();
  const pathname = usePathname() ?? DEMO_ROUTE;
  const search = useLocationSearch();
  const place = placeAt(pathname, search);
  const step = place.running ? DEMO_GUIDE[place.step - 1] ?? null : null;
  const here = step !== null && isHere(place.step, pathname);
  const n = place.step;

  // Links of the demo before 3.9.3 (`/demo#step=6`), and a step that stands on another page (`/demo?step=5`).
  useEffect(() => {
    const old = hrefOfOldFragment(window.location.hash);
    if (old) return router.replace(old);
    // Right after a push the page is the new one and the query still the old: that is no step to go back to, and
    // `useLocationSearch` reads again at once.
    if (window.location.search !== search || window.location.pathname !== pathname) return undefined;
    if (step && !here) return router.replace(demoStepHref(n));
    if (step?.view && here && stageViewOf(window.location.search) !== step.view && !new URLSearchParams(window.location.search).has('view')) {
      window.history.replaceState(null, '', withGuidePlace(`${window.location.pathname}?view=${step.view}`, { step: n, running: true }));
      window.dispatchEvent(new Event(LOCATION_SEARCH_EVENT));
    }
    return undefined;
  }, [router, step, here, n, search, pathname]);

  // The target: waited for, marked, brought under the head. The page may still grow above it, so it is set twice.
  const target = here ? step.target : null;
  useEffect(() => {
    if (!target) return undefined;
    let mark: CSSStyleSheet | null = null;
    let timer = 0;
    let tries = 0;
    let moved = false;
    const stop = () => {
      moved = true;
    };
    const look = () => {
      const el = document.querySelector(target);
      if (!el) {
        // Often at first; then for a minute more, for a slow connection.
        if (tries++ < 180) timer = window.setTimeout(look, tries < 60 ? 80 : 500);
        return;
      }
      mark ??= outline(target);
      bringIntoView(el, n === 1);
      timer = window.setTimeout(() => {
        if (!moved) bringIntoView(el, n === 1);
      }, 260);
    };
    timer = window.setTimeout(look, 0);
    window.addEventListener('wheel', stop, { passive: true });
    window.addEventListener('touchmove', stop, { passive: true });
    window.addEventListener('keydown', stop);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('wheel', stop);
      window.removeEventListener('touchmove', stop);
      window.removeEventListener('keydown', stop);
      if (mark) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== mark);
    };
  }, [target, n]);

  // A link to another page of the demo keeps the place: the guide is left there, and one click resumes it.
  useEffect(() => {
    const keep = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const a = (event.target as Element | null)?.closest?.('a[href]');
      const href = a?.getAttribute('href');
      if (!href?.startsWith(`${DEMO_ROUTE}/`) || href.startsWith(DEMO_END_ROUTE) || guidePlaceOf(href.split('#')[0].split('?')[1] ?? '')) return;
      const at = placeAt(window.location.pathname, window.location.search).step;
      if (!at) return;
      event.preventDefault();
      event.stopPropagation();
      router.push(withGuidePlace(href, { step: at, running: false }));
    };
    document.addEventListener('click', keep, true);
    return () => document.removeEventListener('click', keep, true);
  }, [router]);

  const go = useCallback((to: number) => router.push(to > DEMO_STEPS ? DEMO_END_ROUTE : demoStepHref(to), { scroll: false }), [router]);
  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(demoShareHref(n));
      return true;
    } catch {
      return false;
    }
  }, [n]);

  if (!here || !step) return null;
  return <TourBar step={n} of={DEMO_STEPS} title={step.title} text={step.text(facts)} onLeave={() => setPlace({ step: n, running: false })} onCopy={copy} onBack={n > 1 ? () => go(n - 1) : null} onNext={() => go(n + 1)} />;
}

/** In the shell's head on every page of the demo: what this is, and the way back into the guide. */
export function DemoHead() {
  const router = useRouter();
  const pathname = usePathname() ?? DEMO_ROUTE;
  const place = placeAt(pathname, useLocationSearch());
  if (pathname === DEMO_END_ROUTE) return null;
  return (
    <span className="u3 flex shrink-0 items-center gap-2" data-demo-head="">
      <span data-testid="demo-pill">
        <Pill tone="info">
          <span>
            Demo<span className="max-sm:hidden">, no account</span>
          </span>
        </Pill>
      </span>
      {place.running ? null : <TourButton at={place.step} of={DEMO_STEPS} onClick={() => router.push(demoStepHref(place.step || 1), { scroll: false })} />}
    </span>
  );
}
