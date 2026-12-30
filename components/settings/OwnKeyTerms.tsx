'use client';

import React from 'react';
import { FieldGap, Hint, SwitchLine } from '@/components/ui393/Forms';
import { Segmented } from '@/components/ui393/Filters';
import { Strip, WordLink } from '@/components/ui393/Page';
import { Tick } from '@/components/ui393/NamedLines';
import {
  AUTO_STEPS_SWITCH_LABEL,
  BYOK_ADDENDUM_ACCEPT_TEXT,
  BYOK_ADDENDUM_LANGUAGES,
  BYOK_ADDENDUM_LANGUAGE_LABEL,
  BYOK_ADDENDUM_PATH,
  OWN_KEY_NOTICES,
  autoStepsNotice,
  type ByokAddendumLanguage,
} from '@/lib/byok-addendum';
import { PROVIDER_LABEL, providerSuspendedMessage, type ModelKeyProvider } from '@/lib/model-providers';

/**
 * The parts of the own-key card that the legal texts of 3.0.21 ask for
 * (legal review 22.10.2026, E26/E27; owner decision B6). Presentational: the
 * settings page holds the state and the calls, so a server-free render can
 * read every sentence.
 */

/** C3/C4 — what the reader is told before a key of this provider is stored. */
export function OwnKeyNotices({ provider }: { provider: ModelKeyProvider }) {
  const notices = OWN_KEY_NOTICES[provider];
  return (
    <div data-own-key-notices={provider}>
      {notices.field ? (
        <Hint>
          <b>{notices.field}</b>
        </Hint>
      ) : null}
      {notices.points.map((point) => (
        <Hint key={point.title}>
          <b>{point.title}:</b> {point.text}
        </Hint>
      ))}
    </div>
  );
}

/**
 * E26 — the acceptance of the Additional Agreement on Own Model Keys, in the
 * language version the reader chooses. The language recorded is the one whose
 * text was ticked, not the interface's.
 */
export function ByokAddendumAcceptance({
  checked,
  language,
  onChange,
  onLanguage,
  disabled,
}: {
  checked: boolean;
  language: ByokAddendumLanguage;
  onChange: (checked: boolean) => void;
  onLanguage: (language: ByokAddendumLanguage) => void;
  disabled?: boolean;
}) {
  const text = BYOK_ADDENDUM_ACCEPT_TEXT[language];
  const shown = language === 'de' ? 'clean-core.io/terms/byok-addendum/de' : 'clean-core.io/terms/byok-addendum';
  const [before, after] = text.split(shown);
  return (
    <FieldGap data-byok-addendum={language}>
      <Segmented
        label="Language version of the agreement"
        dataName="byok-addendum-language"
        options={BYOK_ADDENDUM_LANGUAGES.map((l) => ({ value: l, label: BYOK_ADDENDUM_LANGUAGE_LABEL[l] }))}
        value={language}
        disabled={disabled}
        onChange={(l) => {
          if (l === language) return;
          onLanguage(l);
          // A tick belongs to the wording it was given for.
          onChange(false);
        }}
      />
      <Tick
        data-byok-addendum-accept=""
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        required
        label={
          <span lang={language}>
            {before}
            <WordLink external newTab href={BYOK_ADDENDUM_PATH[language]}>
              {shown}
            </WordLink>
            {after}
          </span>
        }
      />
    </FieldGap>
  );
}

/** C3/C4 "Automatic steps" — the switch per own key, off by default (owner decision B6). */
export function OwnKeyAutoSteps({
  provider,
  checked,
  tested,
  busy,
  onChange,
}: {
  provider: ModelKeyProvider;
  checked: boolean;
  /** Only a key that passed its test may run automatic steps. */
  tested: boolean;
  busy?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <FieldGap data-own-key-auto-steps={checked ? 'on' : 'off'}>
      <SwitchLine label={<b>{AUTO_STEPS_SWITCH_LABEL}</b>} checked={checked} onChange={onChange} disabled={busy || (!tested && !checked)} />
      <Hint>{autoStepsNotice(PROVIDER_LABEL[provider])}</Hint>
      {tested ? null : <Hint>Test your key first: automatic steps can be switched on only for a key that passed its test.</Hint>}
    </FieldGap>
  );
}

/** The stored key has not passed a test: it does not count as configured. */
export function OwnKeyUntested() {
  return (
    <Strip tone="warning" title="The key has not passed a test yet">
      Your key is stored, but it counts as configured only once it passes a test — until then, the free-run limit applies and automatic steps
      stay off. Choose “Test the key”.
    </Strip>
  );
}

/** T01 — the operator switched the key's provider off. */
export function OwnKeyProviderSuspended({ provider, notice }: { provider: ModelKeyProvider; notice?: string | null }) {
  return (
    <Strip tone="warning" title={`Calls to ${PROVIDER_LABEL[provider]} are switched off`}>
      {notice || providerSuspendedMessage(provider)}
    </Strip>
  );
}
