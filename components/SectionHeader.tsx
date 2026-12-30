import React from 'react';

/**
 * The section header of the public pages. There is exactly one.
 *
 * Every section used to write its own: three eyebrow variants, four heading scales, one section with an emoji, one with
 * an `h3` where an `h2` belonged, and one with no header at all. The classes live here and nowhere else, so a new
 * section cannot drift by accident: `tests/landing-style-guard.spec.ts` reads the rendered page and compares every
 * section heading's computed style against the first one.
 *
 * Since 3.9.3 (ADR-153, DESIGN.md §1.7) it speaks the language of the tools: everything starts at the left edge of the
 * one content width, the eyebrow is a word in the accent instead of a green pill, the heading 30 px / 800 (25 px on a
 * phone), the lead 16 px. `titleId` names the heading where a section labels itself for assistive technology.
 */
export default function SectionHeader({
  eyebrow,
  title,
  titleId,
  children,
}: {
  /** The word above the heading. Omit where a section has none. */
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  titleId?: string;
  /** The lead paragraph. */
  children?: React.ReactNode;
}) {
  return (
    <div className="u3-sechead">
      {eyebrow && (
        <p data-section-eyebrow className="u3-eyebrow">
          {eyebrow}
        </p>
      )}

      {/* `data-section-heading` is what the guard measures, so a card's own heading is not compared against a
          section's and does not have to pretend to be one. */}
      <h2 id={titleId} data-section-heading className="u3-h1s">
        {title}
      </h2>

      {children && <p className="u3-seclead">{children}</p>}
    </div>
  );
}
