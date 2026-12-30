'use client';

import { useCallback, useEffect, useState } from 'react';
import { BUSINESS_MAP_ID } from '@/lib/business-layers';
import type { ProcessMapModel } from '@/lib/process-map';
import { currentMapSpotlight, currentProcessMapModel, MAP_MODEL_EVENT, MAP_SPOTLIGHT_EVENT, requestMapSpotlight, type MapSpotlight } from '@/lib/process-map-spotlight';

/** The model the map of this project draws, the row lit on it, and the way to light one (the map comes into view). */
export function useMapLight(projectId: string): { model: ProcessMapModel | null; lit: string | null; light: (next: MapSpotlight | null) => void } {
  const [model, setModel] = useState<ProcessMapModel | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  useEffect(() => {
    const hearModel = () => setModel(currentProcessMapModel(projectId));
    const hearLight = () => setLit(currentMapSpotlight(projectId)?.key ?? null);
    hearModel();
    hearLight();
    window.addEventListener(MAP_MODEL_EVENT, hearModel);
    window.addEventListener(MAP_SPOTLIGHT_EVENT, hearLight);
    return () => {
      window.removeEventListener(MAP_MODEL_EVENT, hearModel);
      window.removeEventListener(MAP_SPOTLIGHT_EVENT, hearLight);
    };
  }, [projectId]);
  const light = useCallback(
    (next: MapSpotlight | null) => {
      requestMapSpotlight(projectId, next);
      const map = next ? document.getElementById(BUSINESS_MAP_ID) : null;
      if (!map) return;
      const box = map.getBoundingClientRect();
      if (box.bottom < 160 || box.top > window.innerHeight - 160) {
        const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        map.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
      }
    },
    [projectId],
  );
  return { model, lit, light };
}
