'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Image from 'next/image';
import { Maximize2, X } from 'lucide-react';
import { PHONE_MEDIA, phoneSize, shotFile, SHOT_SIZES, type Shot } from '@/lib/landing-shots';

/**
 * One picture of the product, taken from the demo (`scripts/capture-landing-shots.ts`), and the larger one a click opens.
 *
 * The files are written in both densities, and once more as a phone shows the screen, so the browser takes the one it
 * needs (`<picture>`); the image optimiser of Next stays off (`next.config.mjs`). Width and height are fixed, so nothing moves while a picture loads; everything
 * but the first picture of the page loads when it comes near. The larger one is fetched on the click only.
 */
function Img({ shot, size, eager = false }: { shot: Shot; size: 'card' | 'hero' | 'large'; eager?: boolean }) {
  const { width, height } = SHOT_SIZES[size];
  const phone = phoneSize(size);
  return (
    <picture>
      <source media={PHONE_MEDIA} type="image/webp" srcSet={`${shotFile(shot.id, phone, 1)} 1x, ${shotFile(shot.id, phone, 2)} 2x`} {...SHOT_SIZES[phone]} />
      <source type="image/webp" srcSet={`${shotFile(shot.id, size, 1)} 1x, ${shotFile(shot.id, size, 2)} 2x`} />
      <Image src={shotFile(shot.id, size, 1)} alt={shot.alt} width={width} height={height} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} />
    </picture>
  );
}

export default function ProductPicture({ shot, size = 'card', eager = false }: { shot: Shot; size?: 'card' | 'hero'; eager?: boolean }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  return (
    <>
      <button type="button" className="lp-shot" data-landing-shot={shot.id} data-size={size} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Img shot={shot} size={size} eager={eager} />
        <span className="lp-zoom">
          <Maximize2 size={14} aria-hidden={true} />
          <span>
            Enlarge<span className="sr-only"> the picture of {shot.name}</span>
          </span>
        </span>
      </button>
      {open ? (
        // The browser's own modal layer: it holds the focus, Escape closes it and the focus returns to the picture.
        <dialog
          ref={dialog}
          className="lp-big"
          aria-labelledby={titleId}
          onClose={() => setOpen(false)}
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current?.close();
          }}
        >
          <div className="lp-bighead">
            <p id={titleId}>{shot.name} · example program</p>
            <button type="button" onClick={() => dialog.current?.close()}>
              <X size={16} aria-hidden={true} />
              Close
            </button>
          </div>
          <div className="lp-bigbody" tabIndex={0} role="group" aria-label={`The picture of ${shot.name}`}>
            <Img shot={shot} size="large" eager />
          </div>
        </dialog>
      ) : null}
    </>
  );
}
