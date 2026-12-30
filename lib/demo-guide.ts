/**
 * The guide through the public demo (3.9.3, ADR-154): seven steps over the real screens of the product, told in a slim
 * bar at the foot of the window (`components/ui393/TourBar.tsx`). Everything here is pure: the steps, their addresses,
 * and where the links of the demo before it lead.
 *
 * The reader's place stands in the address and nowhere else: `?step=4` while the guide runs, `?at=4` once it was left,
 * so a link can be copied and Back works. Nothing is written to the browser's storage.
 */
import { DEMO_ANALYZE_ROUTE, DEMO_ROUTE } from '@/lib/demo-marks';
import { ANALYZE_IT_IDS } from '@/lib/analyze-it';
import { REDESIGN_DECIDE_ID } from '@/lib/redesign';
import type { WorkspaceView } from '@/lib/workspace-model';

/** What the steps say of the example, read from the example's own run (`lib/demo-guide-facts.ts`). */
export interface DemoGuideFacts {
  lines: number;
  score: number;
}

export interface DemoGuideStep {
  key: 'does' | 'map' | 'try' | 'it' | 'decide' | 'build' | 'hand-over';
  path: string;
  view?: WorkspaceView;
  /** What the step points at. */
  target: string;
  title: string;
  text: (facts: DemoGuideFacts) => string;
}

export const DEMO_GUIDE: readonly DemoGuideStep[] = [
  {
    key: 'does',
    path: DEMO_ANALYZE_ROUTE,
    view: 'business',
    target: '[data-analyze-summary]',
    title: 'This is what the program does',
    text: (f) => `A program of ${f.lines} lines, read by fixed rules and told in plain words. Everything you see was read from its code.`,
  },
  { key: 'map', path: DEMO_ANALYZE_ROUTE, view: 'business', target: '[data-analyze-map]', title: 'Its process, step by step', text: () => 'Every step carries its line. Click a line number and the program code opens.' },
  { key: 'try', path: DEMO_ANALYZE_ROUTE, view: 'business', target: '#try-a-rule', title: 'Try a rule', text: () => 'Pick a rule and change what it looks at. The result follows the rules in the code.' },
  {
    key: 'it',
    path: DEMO_ANALYZE_ROUTE,
    view: 'it',
    target: `#${ANALYZE_IT_IDS.moves}`,
    title: 'The same program for IT',
    text: (f) => `${f.score} of 100 points for a clean core. Tick a problem to see what solving it would bring.`,
  },
  { key: 'decide', path: `${DEMO_ROUTE}/redesign`, target: `#${REDESIGN_DECIDE_ID}`, title: 'Four ways, one decision', text: () => 'Keep, rebuild, SAP standard or retire, each with reasons and cost. The tool gives a hint, a person decides.' },
  {
    key: 'build',
    path: `${DEMO_ROUTE}/transformation`,
    target: '[data-demo-build]',
    title: 'What the new code has to take over',
    text: () => 'The work the findings ask for, with their lines. In your own project a language model writes a draft from it. The demo calls none.',
  },
  { key: 'hand-over', path: `${DEMO_ROUTE}/delivery`, target: '#before-go-live', title: 'What you hand over', text: () => 'The first page says what is done, what is open and what has to be decided. Then it is your turn.' },
];

export const DEMO_END_ROUTE = `${DEMO_ROUTE}/end`;
export const DEMO_STEPS = DEMO_GUIDE.length;
/** The address a reader copies: short, and the same for every step. */
export const demoShareHref = (step: number): string => `https://clean-core.io${DEMO_ROUTE}?step=${step}`;

/** `running` at a step, `left` at a step (0: not taken yet), or no place in the address. */
export interface GuidePlace {
  step: number;
  running: boolean;
}

const stepIn = (raw: string | null, from: number): number | null => {
  if (raw === null || !/^\d{1,2}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= from && n <= DEMO_STEPS ? n : null;
};

export function guidePlaceOf(search: string): GuidePlace | null {
  const q = new URLSearchParams(search);
  const step = stepIn(q.get('step'), 1);
  if (step !== null) return { step, running: true };
  const at = stepIn(q.get('at'), 0);
  return at === null ? null : { step: at, running: false };
}

/** The same address with the guide's place in it; every other parameter and the fragment stay. */
export function withGuidePlace(href: string, place: GuidePlace | null): string {
  const [beforeHash, hash] = href.split('#', 2);
  const [path, query = ''] = beforeHash.split('?', 2);
  const q = new URLSearchParams(query);
  q.delete('step');
  q.delete('at');
  if (place && (place.running || place.step > 0)) q.set(place.running ? 'step' : 'at', String(place.step));
  const text = q.toString();
  return `${path}${text ? `?${text}` : ''}${hash ? `#${hash}` : ''}`;
}

/** `/demo` is the front door of Analyze, so both addresses are one page. */
export const demoPageOf = (pathname: string): string => {
  const path = pathname.replace(/\/+$/, '') || '/';
  return path === DEMO_ROUTE ? DEMO_ANALYZE_ROUTE : path;
};

/** Where a step stands, with the guide running. */
export function demoStepHref(step: number): string {
  const s = DEMO_GUIDE[step - 1] ?? DEMO_GUIDE[0];
  return withGuidePlace(s.view ? `${s.path}?view=${s.view}` : s.path, { step: DEMO_GUIDE.indexOf(s) + 1, running: true });
}

/** The ten steps of the demo until 3.9.2 (`/demo#step=N`, `#step=end`) and the step or page that shows the same now. */
const OLD_STEPS: Readonly<Record<string, string>> = {
  1: demoStepHref(1),
  2: demoStepHref(2),
  3: demoStepHref(2),
  4: demoStepHref(3),
  5: `${DEMO_ANALYZE_ROUTE}?view=business#leaves-behind`,
  6: demoStepHref(4),
  7: demoStepHref(5),
  8: `${DEMO_ANALYZE_ROUTE}?view=management`,
  9: demoStepHref(6),
  10: demoStepHref(7),
  end: DEMO_END_ROUTE,
};

/** The new address of an old link's fragment; null for any other fragment. */
export function hrefOfOldFragment(hash: string): string | null {
  const m = /^#step=(\d{1,2}|end)\b/.exec(hash);
  return m ? OLD_STEPS[m[1]] ?? DEMO_ANALYZE_ROUTE : null;
}

/** The demo page of a tool, for the public pages that link one (`lib/how-to-content.ts`). */
export function demoHrefForTool(key: string): string {
  return key === 'analyze' ? DEMO_ANALYZE_ROUTE : `${DEMO_ROUTE}/${key}`;
}
