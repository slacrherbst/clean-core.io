/**
 * The pictures of the product on the landing page (release 3.9.3, ADR-155; owner 30.12.2026: "aktuelle perfekte
 * Screenshots von den neuesten Screens").
 *
 * Here stands what the page says about a picture. How it is taken, from which demo screen and which part of it, stands
 * in `scripts/capture-landing-shots.ts`; the files and the state they were taken from in `public/screens/`
 * (`manifest.json`). An alt text describes what is to be seen and names no figure of the example: figures come from the
 * engine and move with it.
 */
export interface Shot {
  id: string;
  /** The tool the picture shows, as the enlarged picture is titled. */
  name: string;
  alt: string;
}

export interface HeroShot extends Shot {
  tool: 'analyze' | 'decide' | 'delivery';
  /** One line under the picture. */
  caption: string;
}

/**
 * Sizes in CSS pixels; every file exists once at 1x and once at 2x. A phone gets pictures of its own, taken from the
 * demo at the width of a phone: a wide screen scaled down to one is either unreadable or cut off.
 */
export const SHOT_SIZES = {
  card: { width: 480, height: 300 },
  hero: { width: 720, height: 450 },
  large: { width: 1120, height: 700 },
  phone: { width: 360, height: 400 },
  'phone-large': { width: 360, height: 760 },
} as const;

export type ShotSize = keyof typeof SHOT_SIZES;

/** Up to this width the page shows the phone pictures; the same number stands in `landing-393.css`. */
export const PHONE_MEDIA = '(max-width: 560px)';
export const phoneSize = (size: 'card' | 'hero' | 'large'): 'phone' | 'phone-large' => (size === 'large' ? 'phone-large' : 'phone');

export const shotFile = (id: string, size: ShotSize, density: 1 | 2): string =>
  `/screens/${id}${size === 'card' || size === 'hero' ? '' : `-${size}`}${density === 2 ? '@2x' : ''}.webp`;

export const HERO_SHOTS: readonly HeroShot[] = [
  {
    id: 'hero-analyze',
    tool: 'analyze',
    name: 'Analyze',
    alt: 'The process map of the example: check the permission, read the request, and the steps that follow. Every step carries its program lines.',
    caption: 'The process as a map. Every step carries its line.',
  },
  {
    id: 'hero-decide',
    tool: 'decide',
    name: 'Decide',
    alt: 'Four ways side by side, each with its cost: keep, rebuild, move to SAP standard, retire. Each has its reasons for and against.',
    caption: 'Four ways, with their reasons and their cost.',
  },
  {
    id: 'hero-delivery',
    tool: 'delivery',
    name: 'Delivery',
    alt: 'The first page of the handover package: what is done, what is still open and what has to be decided.',
    caption: 'One package that says openly what is missing.',
  },
];

export const CARD_SHOTS = {
  decide: {
    id: 'decide',
    name: 'Decide',
    alt: 'Four cards: keep, rebuild, move to SAP standard and retire, each with its cost and its reasons for and against.',
  },
  economics: {
    id: 'economics',
    name: 'Economics',
    alt: 'A chart of what each way costs over ten years, with the point from which a rebuild is cheaper than keeping the program.',
  },
  design: {
    id: 'design',
    name: 'Design',
    alt: 'A question to the department: is the limit in this rule still right? The answers are keep, change and drop.',
  },
  transformation: {
    id: 'transformation',
    name: 'Transformation',
    alt: 'One routine of today’s ABAP program: where it comes from, what has to change, and its old code.',
  },
  testing: {
    id: 'testing',
    name: 'Testing',
    alt: 'A test case: what to take, what should happen with its program line, and a question to the department.',
  },
  delivery: {
    id: 'delivery',
    name: 'Delivery',
    alt: 'The first folder of the package: the first page, a guide, and the list of all files with a fingerprint for each.',
  },
} as const satisfies Record<string, Shot>;

export const ALL_SHOTS: ReadonlyArray<Shot & { size: 'card' | 'hero' }> = [
  ...HERO_SHOTS.map((s) => ({ ...s, size: 'hero' as const })),
  ...Object.values(CARD_SHOTS).map((s) => ({ ...s, size: 'card' as const })),
];
