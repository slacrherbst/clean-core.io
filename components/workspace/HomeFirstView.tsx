'use client';

import React, { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowRight, PenTool, ScanSearch } from 'lucide-react';
import type { UserProfile } from '@/hooks/useUserProfile';
import { COMMUNITY_QUOTA_FALLBACK, starterExampleIsFree } from '@/lib/run-quota-rule';
import { exampleTiers } from '@/lib/example-catalog';
import { DEMO_STORAGE_KEY, DEMO_WORKSPACE_ROUTE } from '@/lib/demo-marks';
import { TOUR_STORAGE_KEY } from '@/lib/demo-tour';
import { useLocationSearch } from '@/lib/location-search';
import { homeAnalyseGets, homeFromDemoTitle, homeRedesignExampleMeta, homeWelcome, wt } from '@/lib/workspace-messages';
import StarterExamples, { type HomeExampleStarter } from '@/components/StarterExamples';
import { Closing, Hint, Opening, Page, Section, Strip, TextButton, UiButton, WordLink } from '@/components/ui393';
import { ADD_PROGRAM_HREF, WorkspaceFoot } from './WorkspaceTiles';
import { OwnCodeWay } from './HomeStartParts';

export { OWN_CODE_START_ROUTE } from './HomeStartParts';

/**
 * "My workspace" for an account with no program yet (3.9.3): what the product does in two steps, then "Start here" with
 * the reader's own program beside three examples, one question for both (which SAP system), and the demo at the end.
 *
 * "Re-design an example end to end" starts the recommended example through the same component and rule as its row, and
 * the intent to open Re-design once its run is signed travels in module memory (`lib/home-start-handoff.ts`), never a
 * stored field.
 *
 * A reader who has opened the demo in this browser (its own keys, already listed in the Privacy Policy, read here and
 * never written) or who arrives from the public showcase (`?from=demo`) sees the notice that continues it (W7). Closing
 * it holds for this visit; nothing is stored.
 *
 * No map is drawn here (ADR-123 (5)). The page stops being this view with the first program (`WorkspaceTiles`).
 */
export default function HomeFirstView({ userId, profile }: { userId: string; profile: UserProfile | null }) {
  const starter = useRef<HomeExampleStarter>(null);
  const recommended = useMemo(() => exampleTiers().startHere.name, []);
  // The demo's keys, read hydration-safe: a server render (and its hydration) reads "not seen", every render in the
  // browser after it reads the storage at once (14.11.2026).
  const seenInThisBrowser = useSyncExternalStore(noSubscription, seenTheDemo, notSeenOnTheServer);
  // Arrived from the public demo showcase (`/dashboard?from=demo`, lib/return-path.ts): the address is its only trace.
  const fromShowcase = new URLSearchParams(useLocationSearch()).get('from') === 'demo';
  const [closed, setClosed] = useState(false);
  const fromDemo = !closed && (seenInThisBrowser || fromShowcase);
  const free = starterExampleIsFree(profile, recommended);
  const limit = typeof profile?.transformationsLimit === 'number' ? profile.transformationsLimit : COMMUNITY_QUOTA_FALLBACK;

  return (
    <Page data-cc-workspace="" data-home-first-view="">
      {fromDemo ? (
        <Strip
          title={homeFromDemoTitle(recommended)}
          data-home-from-demo=""
          actions={
            <>
              <UiButton onClick={() => setClosed(true)}>{wt('home.close')}</UiButton>
              <UiButton variant="primary" onClick={() => starter.current?.startRecommended()} data-home-from-demo-run="">
                {wt('home.demoRunDo')}
              </UiButton>
            </>
          }
        >
          {wt('home.demoRun')}
        </Strip>
      ) : null}

      <Opening
        eyebrow={homeWelcome(profile?.firstName)}
        title={wt('home.title')}
        lead={wt('home.lead')}
        actions={
          <>
            <UiButton variant="primary" href={ADD_PROGRAM_HREF} iconEnd={<ArrowRight size={20} aria-hidden={true} />}>
              {wt('home.go')}
            </UiButton>
            <UiButton variant="secondary" jump="examples">
              {wt('home.goExample')}
            </UiButton>
          </>
        }
        factsTitle={wt('home.steps')}
        facts={[
          { icon: <ScanSearch size={20} aria-hidden={true} />, title: wt('home.analyse.mark'), text: homeAnalyseGets(limit) },
          { icon: <PenTool size={20} aria-hidden={true} />, title: wt('home.redesign.mark'), text: wt('home.redesign.gets') },
        ]}
      />

      <Section title={wt('home.start')} sub={wt('home.startSub')} data-home-start="">
        <StarterExamples
          userId={userId}
          account={profile}
          variant="home"
          starterRef={starter}
          beside={(target) => <OwnCodeWay profile={profile} target={target} />}
        />
        <Hint>
          <TextButton onClick={() => starter.current?.startRecommended('design')} data-home-redesign-example="">
            {wt('home.redesign.example')}
          </TextButton>
          {` (${homeRedesignExampleMeta(recommended, free)})`}
        </Hint>
      </Section>

      <Closing
        data-home-demo=""
        title={wt('home.demoAsk')}
        text={
          <>
            {/* The way into the portfolio stays where an account starts (3.0.21): every account sees it, and the page
                says why it is closed without an own model key. */}
            {wt('home.demoBody')} {wt('home.portfolioLead')}{' '}
            <WordLink href="/portfolio" data-workspace-portfolio="">
              {wt('portfolio.entry')}
            </WordLink>
          </>
        }
        actions={
          <UiButton variant="primary" href={DEMO_WORKSPACE_ROUTE} iconEnd={<ArrowRight size={20} aria-hidden={true} />} data-home-open-demo="">
            {wt('home.openDemo')}
          </UiButton>
        }
      />
      <WorkspaceFoot />
    </Page>
  );
}

const noSubscription = () => () => {};
const notSeenOnTheServer = () => false;

/** Whether this browser has opened the demo: its own two keys, read only. */
function seenTheDemo(): boolean {
  try {
    return window.localStorage.getItem(DEMO_STORAGE_KEY) !== null || window.localStorage.getItem(TOUR_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}
