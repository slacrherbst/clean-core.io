import React from 'react';
import Link from 'next/link';
import SapTrademarkNotice from '@/components/SapTrademarkNotice';
import { GUTTER_CLASS, SHELL_WIDTH_CLASS } from '@/lib/family-frame';
import { SECURITY_MODEL_URL } from '@/lib/trust-claims';
import { APP_RELEASE_DATE, APP_VERSION } from '@/lib/version';

/**
 * The one footer of the public pages: the landing page, the pages in the app shell a visitor reads without an account,
 * the catalog, the feature and the legal pages. Since 3.9.3 (ADR-155) also the same look: until then the landing page
 * had a dark footer of its own and the other pages a centred light one.
 *
 * - The full link map gives every indexable page a crawl-depth-1 path to the core pages.
 * - The name links to `/#site-footer`, the same spot on the landing page.
 * - The two legal lines (a generated output is a draft; the trademark notice) stand on every page that carries it.
 */
/** The link map, also read by the landing page's footer (roadmap 3.0.6), so the two cannot differ. */
export const SITE_FOOTER_COLUMNS: { heading: string; links: { href: string; label: string }[] }[] = [
  {
    heading: 'Product',
    links: [
      { href: '/how-it-works', label: 'How it works' },
      { href: '/knowledge', label: 'Knowledge base' },
      { href: '/catalog', label: 'SAP object catalog' },
      { href: '/clean-core-score', label: 'Clean Core Score' },
      { href: '/sap-clean-core-object-classification', label: 'Object classification (A–D)' },
      { href: '/abap-custom-code-analysis', label: 'ABAP code analysis' },
      { href: '/sap-cloudification', label: 'SAP Cloudification' },
      { href: '/method/levels', label: 'How levels A–D are derived' },
    ],
  },
  {
    heading: 'Resources',
    links: [
      { href: '/about', label: 'About' },
      { href: '/clean-core-explained', label: 'Clean core explained' },
      { href: '/first-run', label: 'Your first run' },
      { href: '/how-to', label: 'How-to guide' },
      { href: '/whitepaper', label: 'Whitepaper' },
      { href: '/reference-analysis', label: 'Reference analysis' },
      // `/facts` had no internal link at all — only the sitemap knew it, and it
      // is the page an answer engine should cite a number from.
      { href: '/facts', label: 'Facts and figures' },
      { href: '/verify-pack', label: 'Verify an audit pack' },
      { href: '/trust', label: 'Trust and transparency' },
      { href: '/tenant-security', label: 'Tenant security' },
    ],
  },
  {
    heading: 'Legal',
    links: [
      { href: '/impressum', label: 'Legal Notice' },
      { href: '/datenschutz', label: 'Privacy Policy' },
      { href: '/terms', label: 'Terms of Service' },
      { href: '/report', label: 'Report illegal content' },
      { href: '/licenses', label: 'Licenses' },
    ],
  },
];

export default function SiteFooter({ children }: { /** A line of the page's own, above the legal lines (the shell's contract link). */ children?: React.ReactNode }) {
  return (
    <div className={`mx-auto text-[13px] leading-normal font-medium text-cc-ink-muted ${GUTTER_CLASS} ${SHELL_WIDTH_CLASS}`}>
      <nav aria-label="Footer" className="grid grid-cols-2 gap-x-8 gap-y-6 pb-6 md:grid-cols-[1.3fr_repeat(3,1fr)]">
        <div className="col-span-2 md:col-span-1">
          <Link href="/#site-footer" aria-label="Clean-Core.io home" className="inline-flex min-h-6 items-center text-[15px] font-extrabold tracking-[-0.02em] text-cc-ink no-underline">
            Clean-Core<span className="text-cc-brand-strong">.io</span>
          </Link>
          <p className="m-0 mt-2 max-w-[46ch]">
            A free community project for the SAP community: from a custom ABAP program nobody can explain to a decision
            with evidence. Complementary to SAP tooling.
          </p>
        </div>
        {SITE_FOOTER_COLUMNS.map((col) => (
          <div key={col.heading}>
            <h3 className="m-0 mb-2 text-[13px] font-bold text-cc-ink">{col.heading}</h3>
            <ul className="m-0 list-none p-0">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="block py-1 text-cc-ink-muted no-underline underline-offset-4 hover:text-cc-ink hover:underline">
                    {l.label}
                  </Link>
                </li>
              ))}
              {col.heading === 'Legal' ? (
                <li>
                  <a href={SECURITY_MODEL_URL} rel="noopener noreferrer" target="_blank" className="block py-1 text-cc-ink-muted no-underline underline-offset-4 hover:text-cc-ink hover:underline">
                    SECURITY.md on GitHub
                  </a>
                </li>
              ) : null}
            </ul>
          </div>
        ))}
      </nav>
      {children}
      <p className="m-0 border-t border-cc-line py-3 text-[12px]">
        Generated output is a draft that you review, test and approve before any productive use (
        <Link href="/terms" className="text-cc-ink underline underline-offset-4">
          Terms of Service
        </Link>
        ). The platform is provided free of charge and without warranty.
      </p>
      <div className="border-t border-cc-line py-3">
        <SapTrademarkNotice />
      </div>
      <p className="m-0 border-t border-cc-line pt-3 text-[12px]">
        © 2026 Clean-Core.io · Version {APP_VERSION} · {APP_RELEASE_DATE}
      </p>
    </div>
  );
}

/** The footer element of the public pages outside the app shell; the shell draws the same one (`app/(app)/layout.tsx`). */
export function PublicFooter() {
  return (
    <footer id="site-footer" className="mt-16 border-t border-cc-line bg-cc-surface py-8">
      <SiteFooter />
    </footer>
  );
}
