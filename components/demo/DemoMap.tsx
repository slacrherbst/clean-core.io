'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { X } from 'lucide-react';
import CcButton from '@/components/cc/Button';
import CcCard from '@/components/cc/Card';
import CcCodeSurface, { type CcCodeLine } from '@/components/cc/CodeSurface';
import { ChipButton } from '@/components/ui393';
import { codeCardLabel, codeCardLines, tokenizeAbapLine, type ProcessMapModel } from '@/lib/process-map';
import { spotlightPlane, type MapSpotlight } from '@/lib/process-map-spotlight';
import type { CatalogLookupTarget } from '@/lib/assessment-target';
import { APP_VERSION } from '@/lib/version';
import { bizLinesLabel, wt } from '@/lib/workspace-messages';

/** The map pulls bpmn-js: client only and on demand, as in a project's Analyze. Its place is kept while it loads. */
const ProcessMap = dynamic(() => import('@/components/process-map/ProcessMap'), { ssr: false, loading: () => <div aria-hidden={true} className="min-h-[34rem]" /> });

/**
 * The example's process map as a project's Analyze shows it: the same map with its tool bar, and beside it the code of
 * the step a reader picks. Nothing can be edited, stored or exported here; the levels stand above the canvas.
 */
export default function DemoMap({ model, source, catalogTarget, spotlight, onClearSpotlight, onWalk }: { model: ProcessMapModel; source: string; catalogTarget: CatalogLookupTarget; spotlight: MapSpotlight | null; onClearSpotlight: () => void; onWalk: () => void }) {
  const [plane, setPlane] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [whole, setWhole] = useState(false);
  useEffect(() => {
    if (!spotlight) return;
    const level = spotlightPlane(model, spotlight.ids);
    if (level !== undefined) setPlane(level);
  }, [spotlight, model]);

  const element = selected ? model.elements.find((e) => e.id === selected) ?? null : null;
  const marked = element?.anchor ?? null;
  const code: CcCodeLine[] = useMemo(() => {
    if (!marked) return [];
    if (!whole) return codeCardLines(source, marked, 6);
    return source.split('\n').map((text, i) => {
      const number = i + 1;
      return { number, tokens: tokenizeAbapLine(text), ...(number >= marked.lineStart && number <= marked.lineEnd ? { highlighted: true } : {}) };
    });
  }, [source, marked, whole]);
  const close = useCallback(() => {
    setSelected(null);
    setWhole(false);
  }, []);

  return (
    <div className={marked ? 'grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]' : undefined}>
      <div className="min-w-0">
        <CcCard density="compact">
          <ProcessMap
            model={model}
            source={source}
            catalogTarget={catalogTarget}
            engineVersion={APP_VERSION}
            plane={plane}
            onPlaneChange={setPlane}
            selected={selected}
            onSelectedChange={setSelected}
            defaultView="map"
            canvasControls
            layout="page"
            exportable={false}
            editable={false}
            remembers={false}
            spotlight={spotlight}
            onClearSpotlight={onClearSpotlight}
            onWalk={onWalk}
          />
        </CcCard>
      </div>
      {marked ? (
        <aside data-workspace-source-column="panel" data-analyze-code-panel="" aria-labelledby="analyze-code-panel-title" className="flex min-w-0 flex-col gap-3 self-start rounded-cc-card border border-cc-line bg-cc-surface p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="m-0 text-[13px] font-semibold text-cc-ink-muted">{`${wt('abiz.codeTitle')} · ${bizLinesLabel(marked.lineStart, marked.lineEnd)}`}</p>
              <h3 id="analyze-code-panel-title" className="m-0 mt-1 text-[15px] leading-snug font-bold break-words text-cc-ink">
                {element?.label ?? model.fileName}
              </h3>
            </div>
            <CcButton variant="ghost" onClick={close} aria-label={wt('abiz.codeClose')} data-analyze-code-close="">
              <X size={16} aria-hidden={true} />
            </CcButton>
          </div>
          <div className={whole ? 'max-h-112 overflow-y-auto' : 'overflow-x-auto'}>
            <CcCodeSurface lines={code} label={codeCardLabel(model.fileName, marked, source)} />
          </div>
          <p className="m-0">
            <ChipButton onClick={() => setWhole((v) => !v)} pressed={whole} data-workspace-source-full="">
              {whole ? wt('biz.showMarkedOnly') : wt('biz.showFullSource')}
            </ChipButton>
          </p>
        </aside>
      ) : null}
    </div>
  );
}
