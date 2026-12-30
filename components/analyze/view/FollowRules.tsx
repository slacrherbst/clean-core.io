'use client';

import React, { useState } from 'react';
import { CornerDownRight, Map as MapIcon, Check } from 'lucide-react';
import { Actions, Choice, PickList, Results, Slider, Try, UiButton, Verdict, WithLines } from '@/components/ui393';
import { numberHolds, numberWords, type FollowRule } from '@/lib/analyze-business-view';

const valueNote = (r: FollowRule) => (r.control.kind === 'number' ? 'set the number' : r.control.kind === 'value' ? 'choose the value' : undefined);

/**
 * "Try a rule": one rule of the program at a time. The reader sets the value the rule looks at and sees, in the
 * program's own steps, what follows. Nothing is played that the code does not say: a rule with more parts than one says so.
 */
export default function FollowRules({ rules, onLight }: { rules: readonly FollowRule[]; onLight?: (rule: FollowRule) => void }) {
  const [id, setId] = useState(rules[0]?.id ?? '');
  const rule = rules.find((r) => r.id === id) ?? rules[0];
  const [set, setSet] = useState<Record<string, number | string>>({});
  if (!rule) return null;
  const c = rule.control;
  const put = (v: number | string) => setSet((s) => ({ ...s, [rule.id]: v }));
  const held = set[rule.id];
  let holds = true;
  let control: React.ReactNode;
  if (c.kind === 'number') {
    const v = typeof held === 'number' ? held : c.start;
    holds = numberHolds(c, v);
    control = <Slider label={c.subject} value={v} shown={`${numberWords(v)}${c.unit ? ` ${c.unit}` : ''}`} min={c.min} max={c.max} step={c.step} onChange={put} />;
  } else if (c.kind === 'value') {
    const v = typeof held === 'string' ? held : c.options[0].value;
    holds = c.options.find((o) => o.value === v)?.holds ?? false;
    control = <Choice label={c.subject} value={v} options={c.options} onChange={put} />;
  } else {
    holds = held !== 'no';
    control = (
      <Choice
        label="Is this the case?"
        value={holds ? 'yes' : 'no'}
        options={[
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' },
        ]}
        onChange={put}
      />
    );
  }
  const reach = (want: 'yes' | 'no') => {
    if (c.kind === 'holds') return put(want);
    if (c.kind === 'value') return put((c.options.find((o) => o.holds === (want === 'yes')) ?? c.options[0]).value);
    const from = c.limits[0];
    const tries = [from, from + c.step, from - c.step, ...(c.limits[1] !== undefined ? [c.limits[1] + c.step] : [])];
    const hit = tries.find((t) => t >= c.min && t <= c.max && numberHolds(c, t) === (want === 'yes'));
    if (hit !== undefined) put(hit);
  };
  const side = holds ? rule.holds : rule.otherwise;
  return (
    <Try
      side={360}
      controls={
        <>
          <PickList label="Rules of this program" value={rule.id} items={rules.map((r) => ({ value: r.id, title: r.title, note: valueNote(r) }))} onPick={setId} />
          {control}
        </>
      }
    >
      <div data-analyze-follow={rule.id} data-holds={holds ? 'yes' : 'no'}>
        <Verdict icon={holds ? <Check aria-hidden={true} /> : <CornerDownRight aria-hidden={true} />} title={holds ? 'The rule applies' : 'The rule does not apply'}>
          <WithLines text={side.text} lines={side.lines} />
        </Verdict>
        <Results
          label="Both ways of this rule"
          value={holds ? 'yes' : 'no'}
          onPick={reach}
          options={[
            { value: 'yes', title: 'Where it applies', text: rule.holds.text },
            { value: 'no', title: 'Where it does not', text: rule.otherwise.text },
          ]}
        />
        {rule.partial ? <p className="u3-sub">This rule looks at more than one thing. The rest of its condition is taken as met here.</p> : null}
        {onLight && rule.nodeIds.length ? (
          <Actions>
            <UiButton icon={<MapIcon size={20} aria-hidden={true} />} onClick={() => onLight(rule)} data-analyze-follow-map="">
              Show this rule on the map
            </UiButton>
          </Actions>
        ) : null}
      </div>
    </Try>
  );
}
