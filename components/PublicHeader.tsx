import Link from 'next/link';
import { Menu, RotateCw } from 'lucide-react';
import HeaderAuthButton from '@/components/HeaderAuthButton';
import { GUTTER_CLASS, SHELL_WIDTH_CLASS } from '@/lib/family-frame';

/**
 * The header of every public page outside the app shell — block D, D.24, UX-082
 * ("two header patterns on public pages").
 *
 * Until D.24 the landing page had one header and the catalog and the feature
 * pages had another: a different height, a 9 px black-weight edition line, a
 * dark "Home" pill with a green hover, and no sign-in at all. A reader who went
 * from the landing page into the catalog crossed into what looked like a second
 * site. This is the landing page's header (roadmap 3.0.6), lifted out of
 * `app/page.tsx` unchanged in what it offers — logo home, the pages with search
 * reach, the sign-in button in the same place — so every public page wears it.
 *
 * The skip link comes with it: it has to be the first Tab stop, and the header
 * is the first thing on the page. The page puts `id="main"` (or `skipTo`) on
 * its content.
 *
 * Since 3.9.3 (ADR-155) it is the shell bar of the product: 56 px, the same width, logo, type and buttons, so the way
 * from the landing page into the demo or a guide does not change the frame.
 *
 * `signInHref`: the landing page opens its sign-in dialog for `?auth=signin`
 * (`components/LandingModals.tsx`). That dialog is mounted on the landing page
 * only, so elsewhere the button has to go there — `/?auth=signin`. A relative
 * `?auth=signin` on `/catalog` would be a button that does nothing.
 */

/** The pages with search reach — the desktop row and the phone menu read the same list. */
export const PUBLIC_NAV: ReadonlyArray<{ href: string; label: string }> = [
  { href: '/clean-core-explained', label: 'Clean core explained' },
  { href: '/how-it-works', label: 'How it works' },
  { href: '/sap-clean-core-object-classification', label: 'Classification A–D' },
  { href: '/catalog', label: 'SAP object catalog' },
  { href: '/knowledge', label: 'Knowledge base' },
];

const MENU_LINK = 'flex min-h-11 items-center px-3 text-[15px] font-semibold text-cc-ink underline-offset-4 hover:underline';

/** The row of public pages in the bar, from 1080 px. The app shell shows it too, on the pages a visitor reads without an account. */
export function PublicNav() {
  return (
    <nav aria-label="Main" className="ml-2 hidden items-center gap-1 min-[1080px]:flex">
      {PUBLIC_NAV.map((n) => (
        <Link key={n.href} href={n.href} className="whitespace-nowrap px-2 py-2 text-[13px] font-semibold text-cc-ink-muted no-underline underline-offset-4 hover:text-cc-ink hover:underline">
          {n.label}
        </Link>
      ))}
    </nav>
  );
}

export default function PublicHeader({
  skipTo = '#main',
  signInHref = '/?auth=signin',
}: {
  skipTo?: string;
  signInHref?: string;
}) {
  return (
    <>
      <a
        href={skipTo}
        data-skip-link=""
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:rounded-cc-row focus:outline-2 focus:outline-offset-2 focus:outline-cc-focus"
      >
        <span className="block rounded-cc-row border border-cc-line bg-cc-surface px-4 py-3 text-sm font-semibold text-cc-ink shadow-cc-dialog">
          Skip to content
        </span>
      </a>

      <header data-public-header="" className="sticky top-0 z-50 border-b border-cc-line bg-cc-surface">
        <div className={`mx-auto flex h-14 items-center gap-3 ${GUTTER_CLASS} ${SHELL_WIDTH_CLASS}`}>
          <Link href="/" className="flex shrink-0 items-center gap-2 text-cc-ink no-underline" aria-label="Clean-Core.io home">
            <span className="grid h-8 w-8 place-items-center rounded-cc-row bg-cc-brand-surface text-cc-brand">
              <RotateCw size={18} aria-hidden="true" />
            </span>
            <span className="flex flex-col">
              <span className="text-[15px] font-extrabold leading-tight tracking-[-0.02em]">
                Clean-Core<span className="text-cc-brand-strong">.io</span>
              </span>
              <span className="text-[11px] font-medium leading-tight text-cc-ink-muted max-sm:hidden">Free Community Edition</span>
            </span>
          </Link>
          <PublicNav />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <HeaderAuthButton signInHref={signInHref} />
            <details className="group relative min-[1080px]:hidden">
              <summary
                aria-label="Menu"
                className="grid h-9 w-11 cursor-pointer list-none place-items-center rounded-cc-row border border-cc-field-border bg-cc-surface text-cc-ink pointer-coarse:h-11 [&::-webkit-details-marker]:hidden"
              >
                <Menu size={18} aria-hidden="true" />
              </summary>
              <nav
                aria-label="Main"
                className="absolute right-0 top-12 hidden w-64 max-w-[calc(100vw-2rem)] rounded-cc-card group-open:block border border-cc-line bg-cc-surface p-2 shadow-cc-dialog"
              >
                {PUBLIC_NAV.map((n) => (
                  <Link key={n.href} href={n.href} className={MENU_LINK}>
                    {n.label}
                  </Link>
                ))}
                <Link href={signInHref} className={`${MENU_LINK} border-t border-cc-line min-[480px]:hidden`}>
                  Sign in
                </Link>
              </nav>
            </details>
          </div>
        </div>
      </header>
    </>
  );
}
