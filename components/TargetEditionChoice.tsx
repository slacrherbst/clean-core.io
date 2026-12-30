'use client';

import { useId } from 'react';
import { FieldGap, Hint, PickCards, SelectField } from '@/components/ui393';
import { pinnedReleaseOptions } from '@/lib/assessment-profile';
import { wt } from '@/lib/workspace-messages';
import { CLOUD_ERP_PRIVATE } from '@/lib/sap-naming';

export type TargetEdition = 'public' | 'private';

/**
 * The target edition, asked on every screen that starts a project — the
 * example cards and the own-code import. The start signs the first run at once
 * in the workspace (ADR-072), and the edition is part of what that run is
 * assessed against: the same level-B object is Keep in the Private Edition and
 * Rebuild in the Public Edition (`lib/assessment-profile.ts`). From 03.10. to
 * 06.10.2026 the start signed every new project as Private without asking, and
 * routing, score, design and the management overview followed that silent
 * choice. Private stays preselected, visibly, so a one-click start still works.
 *
 * Since 3.9.3 the two answers stand open on every start screen (they were one
 * folded line from 3.0.21 on): it is the one question a start asks.
 */
export const TARGET_EDITION_OPTIONS: readonly { value: TargetEdition; title: string; text: string }[] = [
  {
    value: 'private',
    // The title is a label, so the short name (`lib/sap-naming.ts`); the former
    // name stands first in the text under it, as on the Analyze page's
    // deployment cards (owner decision 13.10.2026; QA 5a559787: 28ab38ac9d05).
    title: CLOUD_ERP_PRIVATE,
    text: 'Formerly SAP S/4HANA Cloud Private Edition; also SAP S/4HANA on-premise. Released APIs first; where SAP offers none, custom code may wrap the unreleased object, with an influence request to SAP.',
  },
  {
    value: 'public',
    title: 'SAP S/4HANA Cloud Public Edition',
    text: 'Part of SAP Cloud ERP. Released APIs only; no modification of the core.',
  },
];

/** The name a chosen edition is shown by — the same title its card carries. */
export function targetEditionTitle(value: TargetEdition): string {
  return (TARGET_EDITION_OPTIONS.find((option) => option.value === value) ?? TARGET_EDITION_OPTIONS[0]).title;
}

/**
 * The releases a start screen offers for the Private Edition — the pinned
 * lists SAP publishes, and first the moving list for "not sure" (`''`).
 */
export const START_RELEASE_OPTIONS: readonly { value: string; label: string }[] = [
  { value: '', label: wt('tgt.releaseLatest') },
  ...pinnedReleaseOptions().map((o) => ({ value: o.value, label: o.label })),
];

export default function TargetEditionChoice({
  value,
  onChange,
  disabled = false,
  release,
  onReleaseChange,
}: {
  value: TargetEdition;
  onChange: (value: TargetEdition) => void;
  disabled?: boolean;
  /**
   * The Private Edition release, asked on the start screens only: a named
   * release selects SAP's release-pinned list, so it moves the levels and the
   * findings. Optional: `''` reads SAP's latest list. Without
   * `onReleaseChange` the question is not asked (the "Change target" dialog
   * has its own release field).
   */
  release?: string;
  onReleaseChange?: (release: string) => void;
}) {
  const name = useId();
  return (
    <div data-target-edition-choice="" data-target-edition={value}>
      <PickCards<TargetEdition>
        legend={wt('tgt.question')}
        name={name}
        value={value}
        onChange={onChange}
        disabled={disabled}
        options={TARGET_EDITION_OPTIONS.map((o) => ({
          ...o,
          data: { 'data-target-edition-option': o.value, 'data-selected': o.value === value ? 'true' : 'false' },
        }))}
      />
      <Hint>{wt('tgt.questionHint')}</Hint>
      {value === 'private' && onReleaseChange ? (
        <FieldGap data-target-release-choice="" data-target-release={release ?? ''}>
          <SelectField<string>
            label={wt('tgt.releaseLabel')}
            showLabel
            options={START_RELEASE_OPTIONS}
            value={release ?? ''}
            onChange={onReleaseChange}
            disabled={disabled}
            name="target-release"
          />
          <Hint>{wt('tgt.releaseHelp')}</Hint>
        </FieldGap>
      ) : null}
    </div>
  );
}
