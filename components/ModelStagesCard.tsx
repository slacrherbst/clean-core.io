'use client';

import { useState } from 'react';
import { Hint, Pill, SavedNote, Strip, Switch, SwitchLine, SwitchRows } from '@/components/ui393';
import { getAuth } from '@/lib/firebase';
import {
  MODEL_STAGE_LABELS,
  MODEL_STAGE_DESCRIPTIONS,
  offeredModelStages,
  type ModelStage,
} from '@/lib/model-stages';
import { useModelAvailability } from '@/hooks/useModelAvailability';
import { PLATFORM_PROVIDER, PROVIDER_LABEL, answeredByLine } from '@/lib/model-providers';
import { NAMING_ASKED_IN_THIS_BUILD, NAMING_PAUSED_REASON, NAMING_STAGE } from '@/lib/process-naming';
import { CONSENT_TEXTS, consentText } from '@/lib/legal/consent-texts';
import { autoModelStepsHelp } from '@/lib/messages/model-consent';

/** Spelled out, because the sentence starts with it. */
const COUNT_WORDS: Record<number, string> = { 5: 'Five', 6: 'Six', 7: 'Seven' };

/**
 * The model stages, switchable one at a time — roadmap 1.2.
 *
 * All five were previously one decision: either a key existed and every stage
 * called the model, or none did and the workflow stopped at the first one. An
 * account that wants the evidence but not the prose, or the design but not the
 * generated code, had no way to say so; and a key-less account was told nothing
 * about which of the two facts — no key, or a switch — was in its way.
 *
 * The switch is written by the server (`POST /api/model-stages`) because
 * `firestore.rules` allows a client to write only the fields in
 * `userClientUpdateKeys()`, and `modelStages` is deliberately not one of them.
 * That is also why no rules deploy was needed to add it.
 *
 * Turning a stage off never affects the Analyze stage's evidence: findings, the
 * extensibility route and the Clean Core Score are computed by the deterministic
 * engine and the run is signed either way.
 *
 * Every stage is offered to every account, the workspace's own (roadmap 2.4's
 * business names, 17.10's business sentences) included (roadmap 3.0.1).
 */
export default function ModelStagesCard() {
  const model = useModelAvailability();
  const stages = offeredModelStages();
  // 3.0.21: a stage that sends nothing in this build is not counted as sending a prompt.
  const paused = (stage: ModelStage) => stage === NAMING_STAGE && !NAMING_ASKED_IN_THIS_BUILD;
  const sending = stages.filter((stage) => !paused(stage)).length;
  const [saving, setSaving] = useState<ModelStage | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<ModelStage | null>(null);
  const [mainSaving, setMainSaving] = useState(false);
  const [mainSaved, setMainSaved] = useState(false);

  /**
   * The main switch "Automatic AI steps" (legal review 06.11.2026, item 2):
   * the same stored setting the first-upload notice writes
   * (`users/{uid}.autoModelSteps`, `lib/auto-model-steps.ts`). Off stops every
   * call the product would start by itself, on every key; the stage switches
   * below apply beside it.
   */
  const toggleMain = async () => {
    setError('');
    setMainSaved(false);
    setMainSaving(true);
    try {
      const user = getAuth().currentUser;
      if (!user) throw new Error('Sign in again to change this setting.');
      const idToken = await user.getIdToken();
      const res = await fetch('/api/model-stages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ autoModelSteps: !model.autoModelSteps }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'The setting could not be saved.');
      await model.refresh();
      setMainSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setMainSaving(false);
    }
  };

  const toggle = async (stage: ModelStage) => {
    setError('');
    setSaved(null);
    setSaving(stage);
    try {
      const user = getAuth().currentUser;
      if (!user) throw new Error('Sign in again to change this setting.');
      const idToken = await user.getIdToken();
      const res = await fetch('/api/model-stages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ stages: { [stage]: !model.stages[stage] } }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'The setting could not be saved.');
      await model.refresh();
      setSaved(stage);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(null);
    }
  };

  // A switch, not a checkbox: each one is saved the moment it is flipped (`POST /api/model-stages`), which is the switch
  // contract of DESIGN.md §2.7.
  return (
    <>
      {error ? (
        <Strip tone="error" title="The setting was not saved." announce>
          {error}
        </Strip>
      ) : null}
      <SwitchRows
        data-model-stages-card=""
        title="Where the AI model is used"
        text={
          <>
            <p>
              {COUNT_WORDS[sending] ?? sending} stages send a prompt to {PROVIDER_LABEL[model.provider ?? PLATFORM_PROVIDER]}
              {model.keySource === 'byok' ? ' on your own key' : model.keySource === 'community' ? ' on the platform key' : ''}. Switch any of them off and that stage says
              &ldquo;not generated&rdquo; instead of asking for a key. The Analyze stage&rsquo;s evidence — the findings, the
              extensibility route and the Clean Core Score — is computed without a model, and the analysis run is signed
              either way.
            </p>
            <p>{autoModelStepsHelp()}</p>
          </>
        }
        side={
          <div data-auto-model-steps={model.autoModelSteps ? 'on' : 'off'}>
            <SwitchLine
              label={consentText(CONSENT_TEXTS.autoStepsNotice.switchLabel, 'en')}
              checked={model.autoModelSteps}
              onChange={() => void toggleMain()}
              disabled={mainSaving || saving !== null || model.loading}
              data-auto-model-steps-switch=""
            />
            <SavedNote saving={mainSaving} saved={mainSaved} on={model.autoModelSteps} />
            {model.known && !model.keyAvailable ? (
              <span data-no-model-key>
                <Pill>No key available</Pill>
              </span>
            ) : null}
          </div>
        }
        rows={stages.map((stage) => {
          const on = model.stages[stage];
          return {
            key: stage,
            title: MODEL_STAGE_LABELS[stage],
            text: MODEL_STAGE_DESCRIPTIONS[stage],
            data: { 'data-model-stage': stage, 'data-model-stage-on': on ? 'true' : 'false' },
            control: <Switch label={MODEL_STAGE_LABELS[stage]} checked={on} onChange={() => void toggle(stage)} disabled={saving !== null || model.loading} />,
            note: (
              <>
                {paused(stage) ? (
                  <Hint>
                    <span data-model-stage-paused={stage}>{NAMING_PAUSED_REASON}</span>
                  </Hint>
                ) : null}
                {/* 3.0.15 — who answered this stage last: provider, model, whose key. */}
                {model.answers[stage] ? (
                  <Hint>
                    <span data-model-stage-answered-by={stage}>Last answered by {answeredByLine(model.answers[stage]!)}</span>
                  </Hint>
                ) : null}
                <SavedNote saving={saving === stage} saved={saved === stage} on={on} />
              </>
            ),
          };
        })}
      />
    </>
  );
}
