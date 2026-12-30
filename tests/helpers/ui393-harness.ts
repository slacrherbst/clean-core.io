import fs from 'fs';
import path from 'path';
import { build } from 'esbuild';
import { expect, type Page } from './test';

/**
 * A page of the 3.9.3 screen kit rendered in a browser without a server: the real component, the app's own Tailwind
 * build and typeface, the tool frame at 1536 px. `entry` is the module that draws into `#page`; it reads its props from
 * `window.__DATA__`. `pathname` is what `usePathname()` answers, so a demo page behaves as one.
 */
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.resolve(ROOT, 'tmp', 'ui393-harness', String(process.pid));

let css: Promise<string> | null = null;
async function tailwind(): Promise<string> {
  const { compile } = require('@tailwindcss/node') as typeof import('@tailwindcss/node');
  const { Scanner } = require('@tailwindcss/oxide') as typeof import('@tailwindcss/oxide');
  const compiler = await compile(fs.readFileSync(path.join(ROOT, 'app', 'globals.css'), 'utf8'), { base: path.join(ROOT, 'app'), onDependency: () => {} });
  const scanner = new Scanner({ sources: [{ base: path.join(ROOT, 'components'), pattern: '**/*.tsx', negated: false }] });
  return compiler.build(scanner.scan());
}

const LINK = "import React from 'react';\nexport default function Link({ href, children, ...rest }: { href: string; children?: React.ReactNode }) { return <a href={href} {...rest}>{children}</a>; }\n";
const NAVIGATION = `const w = window as unknown as { __PATH__: string };
export const usePathname = () => w.__PATH__;
export const useSearchParams = () => new URLSearchParams();
export const useParams = () => ({});
export const useRouter = () => ({ push() {}, replace() {}, prefetch() {}, back() {}, refresh() {} });
`;

const bundles = new Map<string, Promise<string>>();
async function bundle(name: string, entry: string): Promise<string> {
  const dir = path.join(OUT, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'link.tsx'), LINK);
  fs.writeFileSync(path.join(dir, 'navigation.ts'), NAVIGATION);
  await build({
    stdin: { contents: entry, resolveDir: ROOT, loader: 'tsx', sourcefile: `${name}.tsx` },
    outfile: path.join(dir, 'page.js'),
    bundle: true,
    format: 'iife',
    platform: 'browser',
    jsx: 'automatic',
    alias: { '@': ROOT, 'next/link': path.join(dir, 'link.tsx'), 'next/navigation': path.join(dir, 'navigation.ts') },
    define: { 'process.env.NODE_ENV': '"production"' },
    loader: { '.css': 'css', '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl', '.eot': 'dataurl', '.svg': 'dataurl' },
    logLevel: 'silent',
  });
  const js = fs.readFileSync(path.join(dir, 'page.js'), 'utf8').replace(/<\/script/g, '<\\/script');
  css ??= tailwind();
  const inter = fs.readFileSync(path.join(ROOT, 'app', 'fonts', 'inter-latin-variable.woff2')).toString('base64');
  const font = `@font-face{font-family:'Inter';src:url(data:font/woff2;base64,${inter}) format('woff2');font-weight:300 900;font-style:normal;font-display:block}html{font-family:'Inter',sans-serif}`;
  const frame = 'main{max-width:1536px;margin:0 auto;padding:24px 32px}@media (max-width:1024px){main{padding:24px}}@media (max-width:640px){main{padding:16px}}';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${await css}</style><style>${font}${frame}</style></head><body class="cc" style="margin:0;background:var(--cc-page)"><main><div id="page"></div></main><script>window.process={env:{}};window.__PATH__=__PATHNAME__;window.__DATA__=__PROPS__;</script><script>${js}</script></body></html>`;
}

export async function openUi(page: Page, args: { name: string; entry: string; pathname: string; props: unknown; width: number; height?: number }): Promise<void> {
  if (!bundles.has(args.name)) bundles.set(args.name, bundle(args.name, args.entry));
  const html = await bundles.get(args.name)!;
  const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');
  await page.setViewportSize({ width: args.width, height: args.height ?? 900 });
  await page.setContent(html.replace('__PATHNAME__', () => json(args.pathname)).replace('__PROPS__', () => json(args.props)), { waitUntil: 'load' });
  await expect(page.locator('[data-u3-opening]')).toBeVisible();
}

/** How far the page is wider than the screen, in px; 0 when it fits. */
export const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
