'use client';

import { UserRoundSearch } from 'lucide-react';
import { NamedLines, Strip, Tick, WordLink } from '@/components/ui393';
import type { PersonalDataHint } from '@/lib/personal-data-hints';

/**
 * The hint about personal data, and the tick that has to be made before the
 * upload goes on.
 *
 * **The rule this panel is built around: it never claims to have found personal
 * data.** The Terms of Service and the Privacy Policy both say that not
 * uploading other people's data is *"a rule we ask you to keep, not a control
 * we exercise"*, and `tests/terms-duties-guard.spec.ts` fails the build on any
 * sentence that turns it into a claim of control. A panel here that said "we
 * detected personal data" would make both documents false in the same moment it
 * rendered. So every line below is written the other way round: these are
 * *shapes that often indicate* personal data, the product cannot tell whether
 * any of them really is, and it will miss what it has no pattern for. The
 * person reading decides.
 *
 * **Nothing is blocked.** The upload is never refused and nothing is removed.
 * What is asked for is one deliberate act — a checkbox the person has to reach
 * for — so that the decision is theirs and is made while the text is still in
 * their own browser.
 *
 * It is an inline panel rather than a dialog on purpose. A modal would be the
 * third blocking overlay on the upload screen, and the focus trap it would need
 * is exactly the failure the UX register already has findings about. Inline
 * needs no trap: real controls, a real label, a visible focus ring, and Tab
 * walks through it the way it walks through the page.
 */

export const PERSONAL_DATA_HINT_TITLE = 'Some lines look like they may hold personal data';

export const PERSONAL_DATA_HINT_UNREAD_TITLE = 'Nothing has looked inside this file';

export const PERSONAL_DATA_HINT_LEAD =
  'This is a hint, not a check. Clean-Core.io knows a handful of shapes that often indicate personal data — ' +
  'an address, an IBAN, a phone number, an ABAP field that names a person by definition. It cannot tell ' +
  'whether any of them really is personal data, and it has no pattern for most of the ways personal data can ' +
  'be written down, so it will miss things. Read the lines below and decide for yourself.';

export const PERSONAL_DATA_HINT_RULE =
  'The Terms ask you not to upload personal data of third parties. Whether this source keeps that rule is ' +
  'your call — nothing here decides it for you, and nothing is removed or refused.';

export const PERSONAL_DATA_ACK_LINES =
  'I have checked these lines myself and want to upload this anyway.';

export const PERSONAL_DATA_ACK_FILE =
  'I have checked this file myself and want to upload it anyway.';

/** Beyond this the list stops being something a person reads and becomes noise. */
const MAX_LISTED = 25;

export default function PersonalDataHints({
  hints,
  acknowledged,
  ackStale = false,
  onAcknowledge,
  id,
  unreadableNote = null,
}: {
  hints: PersonalDataHint[];
  acknowledged: boolean;
  /**
   * The tick was made for a different set of lines than the ones now shown,
   * so it has been taken back — and the box says so, instead of a checkbox
   * that is silently empty again (UX review of b88c77b, b160d0d08a81).
   */
  ackStale?: boolean;
  onAcknowledge: (next: boolean) => void;
  /** Unique per instance: two of these can stand on one page. */
  id: string;
  /**
   * Why the text could not be read at all — a spreadsheet, say. Said out loud
   * rather than passed over in silence, because "no hints" and "nothing looked"
   * are very different things to show somebody.
   */
  unreadableNote?: string | null;
}) {
  if (hints.length === 0 && !unreadableNote) return null;

  const listed = hints.slice(0, MAX_LISTED);
  const title = hints.length > 0 ? PERSONAL_DATA_HINT_TITLE : PERSONAL_DATA_HINT_UNREAD_TITLE;

  return (
    <section data-personal-data-hints={id} aria-label={title}>
      <Strip tone="warning" icon={<UserRoundSearch size={24} aria-hidden={true} />} title={title}>
        <p>{hints.length > 0 ? PERSONAL_DATA_HINT_LEAD : unreadableNote}</p>
        {listed.length > 0 ? (
          <NamedLines
            data-personal-data-hint-list=""
            items={listed.map((hint, index) => ({
              key: `${hint.kind}-${hint.line}-${index}`,
              line: hint.line,
              excerpt: hint.excerpt,
              why: hint.why,
              data: { 'data-personal-data-hint': hint.kind },
            }))}
          />
        ) : null}
        {hints.length > listed.length ? (
          <p data-personal-data-hint-more="">
            <b>
              …and {hints.length - listed.length} more lines of the same kinds. Open the source and read them there.
            </b>
          </p>
        ) : null}
        <p>
          {PERSONAL_DATA_HINT_RULE}{' '}
          <WordLink href="/terms" external newTab data-personal-data-terms-link="">
            Read the Terms
          </WordLink>
        </p>
        {/* A real checkbox named by its label; it waits for no Save, ticking it is the whole act. */}
        <Tick
          data-personal-data-ack=""
          label={hints.length > 0 ? PERSONAL_DATA_ACK_LINES : PERSONAL_DATA_ACK_FILE}
          checked={acknowledged}
          onChange={onAcknowledge}
        />
        {ackStale ? (
          <p data-personal-data-ack-stale="">
            <b>
              The source changed after you ticked this, so the tick was taken back. Read the lines above again, then tick it again.
            </b>
          </p>
        ) : null}
      </Strip>
    </section>
  );
}
