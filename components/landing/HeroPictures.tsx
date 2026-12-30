'use client';

import React, { useState } from 'react';
import { DECIDE_ICON, TOOL_ICONS } from '@/components/ui393/tool-icons';
import type { HeroShot } from '@/lib/landing-shots';
import ProductPicture from './ProductPicture';

const ICONS = { analyze: TOOL_ICONS.analyze, decide: DECIDE_ICON, delivery: TOOL_ICONS.delivery };

/** Three screens of the example beside the headline, one at a time. The first one is in the HTML and loads at once. */
export default function HeroPictures({ shots, note }: { shots: readonly HeroShot[]; note: string }) {
  const [shown, setShown] = useState(0);
  return (
    <figure className="lp-pics">
      <div className="lp-tabs" role="group" aria-label="Three screens of the example">
        {shots.map((s, i) => {
          const Icon = ICONS[s.tool];
          return (
            <button key={s.id} type="button" aria-pressed={i === shown} onClick={() => setShown(i)}>
              <Icon size={16} aria-hidden={true} />
              {s.name}
            </button>
          );
        })}
      </div>
      {shots.map((s, i) => (
        <div key={s.id} hidden={i !== shown}>
          <ProductPicture shot={s} size="hero" eager={i === 0} />
          <p className="lp-cap">{s.caption}</p>
        </div>
      ))}
      <figcaption>{note}</figcaption>
    </figure>
  );
}
