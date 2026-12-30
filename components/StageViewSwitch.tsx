'use client';

import React, { useEffect, useRef } from 'react';
import { ViewSwitch } from '@/components/ui393/ViewSwitch';
import type { PhaseKey } from '@/lib/workflow-steps';
import { stageViewOf, switchStageView } from '@/lib/location-search';
import { wt } from '@/lib/workspace-messages';
import { VIEW_ASKS } from '@/lib/family-frame';
import type { WorkspaceView } from '@/lib/workspace-model';

/**
 * A switch made from the switch itself (arrow keys, or a click on a segment) hands the focus on to the switch of the
 * view it opened. Analyze draws its Management view as a page of its own, so the switch there is a new element and the
 * focus would otherwise fall back to the page: a keyboard reader pressing the arrow again would move nothing. Held for a
 * minute at most (a slow line may take that long to draw the next view), so a switch that never appears does not take
 * the focus later.
 */
let focusHandOff: { view: WorkspaceView; at: number } | null = null;
const HAND_OFF_MS = 60_000;

/**
 * Who is reading? The switch between the three views of a tool, in the pinned head under the tool bar (owner decision
 * 30.12.2026: as prominent as the tools). Each view says under its name what it answers on this tool (`VIEW_ASKS`).
 *
 * One click changes the view and stays on the same tool, every other parameter of the address kept
 * (`switchStageView`). A view is a view only: it lives in the address and nowhere else, never on an artefact, a run or
 * a signature.
 */
export default function StageViewSwitch({ search, tool = 'analyze' }: { search: string; tool?: PhaseKey }) {
  const view = stageViewOf(search);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handOff = focusHandOff;
    if (!handOff || handOff.view !== view) return;
    focusHandOff = null;
    if (Date.now() - handOff.at > HAND_OFF_MS) return;
    const box = ref.current;
    if (!box || box.contains(document.activeElement)) return;
    box.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus({ preventScroll: true });
  }, [view]);
  const onChange = (next: WorkspaceView) => {
    focusHandOff = ref.current?.contains(document.activeElement) ? { view: next, at: Date.now() } : null;
    switchStageView(next);
  };
  return (
    <div ref={ref} data-stage-view-switch={view} className="cc-no-print">
      <ViewSwitch label={wt('page.view')} value={view} asks={tool === 'design' ? VIEW_ASKS.design : VIEW_ASKS.analyze} onChange={onChange} />
    </div>
  );
}
