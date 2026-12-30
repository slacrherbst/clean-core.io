'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import {
  Ban,
  ChevronDown,
  EyeOff,
  FileCheck2,
  HeartHandshake,
  Lock,
  MapPin,
  Server,
  ShieldCheck,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import {
  TRUST_CARD_DISCLOSURE,
  TRUST_CARD_HIDE,
  TRUST_CARD_SHOW,
  TRUST_CARD_TITLE,
  TRUST_CLAIMS,
  TRUST_PLEDGE,
  type TrustClaim,
} from '@/lib/trust-claims';
import { Fold, PointList, WordLink } from '@/components/ui393';
import { trustFoldTitle } from '@/lib/workspace-messages';

/**
 * Trust before uploading — roadmap step 0.11, `DESIGN.md` §6.1.3.
 *
 * Uploading your own ABAP is handing over something valuable, so the upload
 * screen says what applies and what we do, in a calm voice, next to the drop
 * zone. Two parts: the one line you confirm by uploading (no checkbox — the
 * Terms were accepted at sign-up), and the card "Your code and your trust".
 *
 * This component renders text; it does not write any. Every sentence comes from
 * `lib/trust-claims.ts`, where it sits beside the sentence in the Terms, the
 * Privacy Policy or `SECURITY.md` that backs it, and
 * `tests/trust-card-guard.spec.ts` fails the build when the card shows a line
 * that no document in this repository carries. Do not add prose here.
 */

const ICONS: Record<TrustClaim['icon'], LucideIcon> = {
  residency: MapPin,
  access: Lock,
  proxy: Server,
  seal: FileCheck2,
  tracking: EyeOff,
  erasure: Trash2,
  training: Ban,
  security: ShieldCheck,
  free: HeartHandshake,
};

function SourceLinks({ claim }: { claim: TrustClaim }) {
  return (
    <>
      {claim.sources.map((source, i) => {
        const external = source.href.startsWith('http');
        const shared = 'text-cc-brand-strong underline decoration-cc-brand underline-offset-2 hover:text-cc-brand-deep hover:decoration-cc-brand-deep font-semibold';
        return (
          <span key={source.href + source.label} className="whitespace-nowrap">
            {i > 0 && <span aria-hidden="true"> · </span>}
            {external ? (
              <a
                data-trust-source={claim.id}
                href={source.href}
                target="_blank"
                rel="noopener noreferrer"
                className={shared}
              >
                {source.label}
              </a>
            ) : (
              <Link data-trust-source={claim.id} href={source.href} className={shared}>
                {source.label}
              </Link>
            )}
          </span>
        );
      })}
    </>
  );
}

/** The links of one claim, in the look of the 3.9.3 screens. */
function ClaimLinks({ claim }: { claim: TrustClaim }) {
  return (
    <>
      {claim.sources.map((source, i) => (
        <React.Fragment key={source.href + source.label}>
          {i > 0 ? ', ' : null}
          <WordLink href={source.href} external={source.href.startsWith('http')} data-trust-source={claim.id}>
            {source.label}
          </WordLink>
        </React.Fragment>
      ))}
    </>
  );
}

/** What the reader confirms by uploading: a line, not a tick box. "Add a program" puts it beside its start button. */
export function TrustPledge() {
  return (
    <span data-trust-pledge="">
      <span data-trust-claim={TRUST_PLEDGE.id}>{TRUST_PLEDGE.text}</span> <ClaimLinks claim={TRUST_PLEDGE} />
    </span>
  );
}

/** The claims with their sources as one folded line. Closed on every size (Sonny, 30.09.2026). */
export function TrustFold() {
  return (
    <Fold title={trustFoldTitle(TRUST_CLAIMS.length)} data-trust-fold="">
      <PointList
        items={TRUST_CLAIMS.map((claim) => {
          const Icon = ICONS[claim.icon];
          return {
            key: claim.id,
            icon: <Icon size={18} aria-hidden={true} />,
            text: <span data-trust-claim={claim.id}>{claim.text}</span>,
            side: <ClaimLinks claim={claim} />,
          };
        })}
      />
    </Fold>
  );
}

/** Pledge and card together, on the upload path of Analyze. The card opens collapsed on every size. */
export default function TrustBeforeUpload() {
  const [open, setOpen] = useState(false);

  const pledge = (
    <p
      data-trust-pledge
      className="text-cc-ink-muted leading-relaxed text-xs sm:text-sm text-center max-w-2xl mx-auto"
    >
      <span data-trust-claim={TRUST_PLEDGE.id}>{TRUST_PLEDGE.text}</span>{' '}
      <SourceLinks claim={TRUST_PLEDGE} />
    </p>
  );

  const card = (
    <div
      data-trust-card
      className="bg-cc-surface rounded-cc-card border border-cc-line p-6 sm:p-8"
    >
      <div className="flex gap-4 items-center justify-between">
        <h3
          data-trust-title
          className="m-0 font-bold text-cc-ink text-base tracking-tight"
        >
          {TRUST_CARD_TITLE}
        </h3>
        <button
          type="button"
          data-trust-toggle
          aria-expanded={open}
          aria-controls="trust-claim-list"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-1 text-xs font-semibold text-cc-brand-strong hover:text-cc-brand-deep"
        >
          {TRUST_CARD_DISCLOSURE} · {open ? TRUST_CARD_HIDE : TRUST_CARD_SHOW}
          <ChevronDown
            size={14}
            className={clsx('transition-transform', open && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
      </div>

      <ul
        id="trust-claim-list"
        className={clsx('mt-5 space-y-3', open ? 'block' : 'hidden')}
      >
        {TRUST_CLAIMS.map((claim) => {
          const Icon = ICONS[claim.icon];
          return (
            <li key={claim.id} className="flex items-start gap-3">
              <Icon size={15} className="text-cc-brand-strong mt-0.5 shrink-0" aria-hidden="true" />
              <p className="text-cc-ink-muted leading-relaxed text-xs sm:text-sm">
                <span data-trust-claim={claim.id}>{claim.text}</span>{' '}
                <SourceLinks claim={claim} />
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <div data-trust-block className="space-y-4">
      {/* What you confirm by uploading — a line, not a second tick box. */}
      {pledge}
      {card}
    </div>
  );
}
