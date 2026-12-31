/**
 * Where each picture of the landing page comes from, and whether the files in `public/screens/` still are those pictures
 * (ADR-155). No browser in here: `scripts/capture-landing-shots.ts` takes them, `tests/landing-pictures.spec.ts` checks.
 *
 * Out of date means: another version than the pictures were taken from, and a file the screen is drawn from has changed
 * since. A release that does not touch a screen needs no new picture of it.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ALL_SHOTS, SHOT_SIZES, shotFile, type ShotSize } from '../lib/landing-shots';
import { APP_VERSION } from '../lib/version';

const ROOT = path.resolve(__dirname, '..');
export const SCREENS_DIR = path.join(ROOT, 'public', 'screens');
export const MANIFEST = path.join(SCREENS_DIR, 'manifest.json');

export interface Frame {
  /** `[data-shot="…"]` in the view; the picture starts at its top left corner. */
  shot: string;
  /** The element in that part the picture is of, where it is not the whole part. */
  inside?: string;
  /** Moves the start, in CSS pixels. */
  dx?: number;
  dy?: number;
  /** The picture shows this many times its size and is drawn smaller; 1 when left out. */
  zoom?: number;
  /** Width of the window, where the default (picture width × zoom + 72) does not show the part whole. */
  view?: number;
  /** A map: the zoom it is taken at, as its bar writes it. */
  mapAt?: string;
  /** Clicks before the picture is taken: accessible names of buttons, in order. */
  press?: readonly RegExp[];
  /** A folding group that is closed before the picture is taken, by its heading. */
  close?: RegExp;
}

export interface ShotSource {
  route: string;
  /** What draws the screen: files or folders, relative to the repository. */
  drawnBy: readonly string[];
  frame: Frame;
  /** The enlarged picture; what it leaves out comes from `frame`. */
  large?: Partial<Frame>;
  /** The picture for a phone, from the demo in a window of a phone's width; and its enlarged one, which starts from it. */
  phone: Frame;
  phoneLarge?: Partial<Frame>;
}

const KIT = 'components/ui393';

export const SOURCES: Record<string, ShotSource> = {
  'hero-analyze': {
    route: '/demo/analyze?view=business',
    drawnBy: [KIT, 'components/analyze/view', 'components/process-map'],
    frame: { shot: 'analyze-map', inside: '[data-process-map-canvas]', view: 1236, dx: 101, dy: 112, zoom: 0.68, mapAt: '67 %' },
    large: { inside: undefined, dx: 0, dy: -10, zoom: 1 },
    phone: { shot: 'analyze-map', inside: '[data-process-map-canvas]', dx: 22, dy: 62, zoom: 0.62, mapAt: '45 %' },
  },
  'hero-decide': {
    route: '/demo/redesign',
    drawnBy: [KIT, 'components/decide'],
    frame: { shot: 'decide-ways', inside: '.u3-weigh', dx: 12, dy: 8 },
    large: { dx: 0, dy: 0, zoom: 1.1 },
    phone: { shot: 'decide-ways', inside: '.u3-weigh' },
  },
  'hero-delivery': {
    route: '/demo/delivery',
    drawnBy: [KIT, 'components/delivery'],
    frame: { shot: 'delivery-page-one', inside: '.u3-foldtable', dx: 12 },
    large: { dx: 0, zoom: 1.1 },
    phone: { shot: 'delivery-page-one', inside: '.u3-foldtable', dx: 4, zoom: 0.975, close: /^Done/ },
  },
  decide: {
    route: '/demo/redesign',
    drawnBy: [KIT, 'components/decide'],
    frame: { shot: 'decide-ways', inside: '.u3-waylist', zoom: 1.27, view: 652 },
    large: { inside: '.u3-weigh', zoom: 1.1, view: undefined },
    phone: { shot: 'decide-ways', inside: '.u3-waylist' },
    phoneLarge: { inside: '.u3-weigh' },
  },
  economics: {
    route: '/demo/tco',
    drawnBy: [KIT, 'components/economics'],
    frame: { shot: 'economics-chart', inside: '.u3-chart' },
    large: { inside: '.u3-try', zoom: 1.03 },
    phone: { shot: 'economics-chart', inside: '.u3-chart', dx: -21, dy: -91 },
  },
  design: {
    route: '/demo/design',
    drawnBy: [KIT, 'components/design'],
    frame: { shot: 'design-question', inside: 'article.u3-qq > div', dx: -14, dy: -8, zoom: 1.06, view: 552 },
    large: { inside: '.u3-qs', dx: 0, dy: 0, zoom: 1, view: undefined },
    phone: { shot: 'design-question', inside: 'article.u3-qq > div', dx: -22, dy: -10, zoom: 1.01 },
  },
  transformation: {
    route: '/demo/transformation',
    drawnBy: [KIT, 'components/transformation'],
    frame: { shot: 'transformation-compare', inside: '.u3-words', press: [/^Check cost center/], dy: 10, zoom: 1.235, view: 632 },
    large: { inside: '.u3-compare', dy: 0, zoom: 1, view: undefined },
    phone: { shot: 'transformation-compare', inside: '.u3-words', press: [/^Check cost center/] },
    phoneLarge: { inside: '.u3-compare' },
  },
  testing: {
    route: '/demo/testing',
    drawnBy: [KIT, 'components/testing'],
    frame: { shot: 'testing-case', inside: '.u3-case h3', dx: -10, dy: -3, zoom: 1.04, view: 552 },
    large: { inside: '.u3-bench', dx: 0, dy: 0, zoom: 1.15, view: undefined },
    phone: { shot: 'testing-case', inside: '.u3-case h3', dx: -20, dy: -5 },
    phoneLarge: { dy: -34 },
  },
  delivery: {
    route: '/demo/delivery',
    drawnBy: [KIT, 'components/delivery'],
    frame: { shot: 'delivery-parts', inside: '.u3-folder:not([hidden])', zoom: 1.04, view: 550 },
    large: { inside: '.u3-bench', zoom: 1, view: undefined },
    phone: { shot: 'delivery-parts', inside: '.u3-folder:not([hidden])', dy: -14 },
    phoneLarge: { inside: '.u3-bench', dy: 0 },
  },
};

export interface Manifest {
  version: string;
  taken: string;
  shots: Record<string, { drawnBy: string; files: Record<string, { bytes: number; sha256: string }> }>;
}

function filesOf(rel: string): string[] {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) throw new Error(`landing shots: ${rel} does not exist`);
  if (fs.statSync(full).isFile()) return [rel];
  return fs
    .readdirSync(full)
    .sort()
    .flatMap((name) => filesOf(`${rel}/${name}`))
    .filter((f) => /\.(tsx?|css)$/.test(f));
}

/** A digest over everything that draws a screen; line endings do not count, so Windows and CI read the same. */
export function drawnByDigest(id: string): string {
  const hash = crypto.createHash('sha256');
  for (const rel of SOURCES[id].drawnBy.flatMap(filesOf)) {
    hash.update(rel).update('\0').update(fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n')).update('\0');
  }
  return hash.digest('hex').slice(0, 16);
}

export const sizesOf = (size: 'card' | 'hero'): readonly ShotSize[] => [size, 'large', 'phone', 'phone-large'];
export const fileDigest = (buf: Buffer): string => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);

/** Every reason why the pictures are not what they claim to be; empty when all is well. */
export async function checkShots(): Promise<string[]> {
  if (!fs.existsSync(MANIFEST)) return ['public/screens/manifest.json is missing'];
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as Manifest;
  const out: string[] = [];
  const known = new Set(['manifest.json']);
  for (const { id, size } of ALL_SHOTS) {
    const entry = manifest.shots[id];
    if (!SOURCES[id]) out.push(`${id}: no source in scripts/landing-shots.ts`);
    if (!entry) {
      out.push(`${id}: not in the manifest`);
      continue;
    }
    if (manifest.version !== APP_VERSION && SOURCES[id] && entry.drawnBy !== drawnByDigest(id)) {
      out.push(`${id}: taken from ${manifest.version}, and its screen has changed since`);
    }
    for (const s of sizesOf(size)) {
      for (const density of [1, 2] as const) {
        const name = path.basename(shotFile(id, s, density));
        known.add(name);
        const file = path.join(SCREENS_DIR, name);
        if (!fs.existsSync(file)) {
          out.push(`${name}: missing`);
          continue;
        }
        const buf = fs.readFileSync(file);
        const meta = await sharp(buf).metadata();
        const want = SHOT_SIZES[s];
        if (meta.format !== 'webp') out.push(`${name}: ${meta.format}, not webp`);
        if (meta.width !== want.width * density || meta.height !== want.height * density) {
          out.push(`${name}: ${meta.width} × ${meta.height}, not ${want.width * density} × ${want.height * density}`);
        }
        if (entry.files[name]?.sha256 !== fileDigest(buf)) out.push(`${name}: not the file the manifest was written for`);
      }
    }
  }
  for (const name of fs.readdirSync(SCREENS_DIR)) if (!known.has(name)) out.push(`${name}: in public/screens but shown nowhere`);
  return out;
}
