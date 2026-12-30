'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, RotateCcw } from 'lucide-react';
import CcButton from '@/components/cc/Button';
import CcMessageStrip from '@/components/cc/MessageStrip';
import DemoAbout from '@/components/demo/DemoAbout';
import { DEMO_INVITATION, DEMO_RESET_LABEL, DEMO_STRIP_NOTICE, DEMO_UNSIGNED_NOTICE } from '@/lib/demo-marks';

/**
 * The strip above every demo screen: this is a demo, nothing is kept, nothing here is signed, and the one invitation to
 * read a program of one's own (`DESIGN.md` §6.1.2). It was on the page all along, so it does not take the focus (§2.6).
 * `onReset` where the page keeps something in this browser.
 */
export default function DemoStrip({ onReset }: { onReset?: () => void }) {
  return (
    <div data-testid="demo-strip" className="mt-6 mb-4">
      <CcMessageStrip
        state="information"
        headline={<span data-testid="demo-notice">{DEMO_STRIP_NOTICE}</span>}
        actions={
          onReset ? (
            <CcButton onClick={onReset} data-testid="demo-reset" icon={<RotateCcw size={14} aria-hidden={true} />}>
              {DEMO_RESET_LABEL}
            </CcButton>
          ) : undefined
        }
      >
        {/* One line under the notice (journey review 26.11.2026, Q1): it stood in four and pushed every tool's answer
            down by a third of the screen. "About the demo" still opens below. */}
        <span data-demo-strip-line="" className="mt-1 flex flex-wrap items-start gap-x-4 gap-y-1">
          <span data-testid="demo-unsigned">{DEMO_UNSIGNED_NOTICE}</span>
          <Link
            href="/dashboard"
            data-demo-invitation
            data-testid="demo-invitation"
            className="inline-flex items-center gap-1 font-semibold text-cc-ink underline underline-offset-2"
          >
            {DEMO_INVITATION} <ArrowRight size={14} aria-hidden={true} />
          </Link>
        </span>
        <DemoAbout />
      </CcMessageStrip>
    </div>
  );
}
