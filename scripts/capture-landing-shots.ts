/**
 * Takes the pictures of the landing page from the public demo, so they are the product's own screens (ADR-153).
 *
 *   npm run shots                       all pictures, from http://localhost:3000
 *   npm run shots -- decide testing     only these
 *   npm run shots -- --base=http://localhost:3651
 *   npm run shots:check                 are the files there, whole and current? Exit 1 when not. No server needed.
 *
 * Each picture is the part of a screen a view marks with `data-shot`, in the fixed sizes of `lib/landing-shots.ts`, at
 * 1x and at 2x, as WebP. The manifest keeps the version, the date and a digest of what draws the screen.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser } from '@playwright/test';
import sharp from 'sharp';
import { ALL_SHOTS, SHOT_SIZES, shotFile, type ShotSize } from '../lib/landing-shots';
import { APP_VERSION } from '../lib/version';
import { checkShots, drawnByDigest, fileDigest, MANIFEST, SCREENS_DIR, sizesOf, SOURCES, type Manifest } from './landing-shots';

/** What belongs to the page and not to the part: pinned heads, the guide, the frame of the card and every focus ring. */
const STILL = `
  *, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; outline: none !important; }
  header.sticky, .u3-pin, .u3-pin-gap, [data-demo-guide], nextjs-portal { display: none !important; }
  body { background: #fff !important; }
  [data-shot-card] { border-color: transparent !important; box-shadow: none !important; }
`;

async function take(browser: Browser, id: string, size: ShotSize, base: string): Promise<Buffer> {
  const source = SOURCES[id];
  const frame = { ...source.frame, ...(size === 'large' ? source.large : {}) };
  const { width, height } = SHOT_SIZES[size];
  const page = await browser.newPage({
    viewport: { width: frame.view ?? width + 72, height: 1000 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
  });
  try {
    await page.goto(`${base}${source.route}`, { waitUntil: 'load', timeout: 240_000 });
    const part = page.locator(`[data-shot="${frame.shot}"]`).first();
    await part.waitFor({ state: 'visible', timeout: 120_000 });
    await page.evaluate(() => document.fonts.ready);
    for (const name of frame.press ?? []) await page.getByRole('button', { name }).first().click();
    await part.evaluate((el) => {
      // Only the part itself stays visible, so no neighbour looks into the picture.
      for (let node: Element = el; node.parentElement && node !== document.body; node = node.parentElement) {
        for (const other of node.parentElement.children) if (other !== node && other instanceof HTMLElement) other.style.visibility = 'hidden';
      }
      el.closest('.u3-card')?.setAttribute('data-shot-card', '');
      (document.activeElement as HTMLElement | null)?.blur();
    });
    await page.addStyleTag({ content: STILL });
    await page.mouse.move(1, 1);
    await page.waitForTimeout(600);
    const box = await part.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x + window.scrollX, y: r.y + window.scrollY, width: r.width, height: r.height };
    });
    const clip = { x: Math.max(0, box.x + (frame.dx ?? 0)), y: Math.max(0, box.y + (frame.dy ?? 0)), width, height };
    console.log(`  ${id} ${size}: part ${Math.round(box.width)} × ${Math.round(box.height)}`);
    return await page.screenshot({ clip, fullPage: true, type: 'png' });
  } finally {
    await page.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--check')) {
    const wrong = await checkShots();
    if (wrong.length === 0) return console.log('The pictures of the landing page are whole and current.');
    console.error(`The pictures of the landing page need a new run (npm run shots):\n${wrong.map((w) => `  ${w}`).join('\n')}`);
    process.exitCode = 1;
    return;
  }
  const base = args.find((a) => a.startsWith('--base='))?.slice('--base='.length) ?? 'http://localhost:3000';
  const only = args.filter((a) => !a.startsWith('--'));
  const unknown = only.filter((id) => !SOURCES[id]);
  if (unknown.length) throw new Error(`No picture named ${unknown.join(', ')}. There are: ${Object.keys(SOURCES).join(', ')}`);

  fs.mkdirSync(SCREENS_DIR, { recursive: true });
  const before = fs.existsSync(MANIFEST) ? (JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as Manifest) : null;
  // A part of the pictures may only be renewed within the version the others were taken from.
  if (only.length && before && before.version !== APP_VERSION) throw new Error(`The other pictures are from ${before.version}; take all of them.`);
  const manifest: Manifest = { version: APP_VERSION, taken: new Date().toISOString().slice(0, 10), shots: only.length ? { ...before?.shots } : {} };

  const browser = await chromium.launch();
  try {
    for (const { id, size } of ALL_SHOTS) {
      if (only.length && !only.includes(id)) continue;
      const files: Manifest['shots'][string]['files'] = {};
      for (const s of sizesOf(size)) {
        const png = await take(browser, id, s, base);
        for (const density of [1, 2] as const) {
          const name = path.basename(shotFile(id, s, density));
          const { width } = SHOT_SIZES[s];
          const webp = await sharp(png).resize({ width: width * density, kernel: 'lanczos3' }).webp({ quality: 82, smartSubsample: true, effort: 6 }).toBuffer();
          fs.writeFileSync(path.join(SCREENS_DIR, name), webp);
          files[name] = { bytes: webp.length, sha256: fileDigest(webp) };
        }
      }
      manifest.shots[id] = { drawnBy: drawnByDigest(id), files };
    }
  } finally {
    await browser.close();
  }
  fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`Taken from ${APP_VERSION}.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
