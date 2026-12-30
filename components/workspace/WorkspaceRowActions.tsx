'use client';

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Copy, FileJson, FolderOpen, Trash2, UserPlus } from 'lucide-react';
import { wt } from '@/lib/workspace-messages';
import { MenuButton, MenuItem, MenuPanel } from '@/components/ui393';

/**
 * What an owner can do with one program besides opening it: invite, duplicate, export, the deliverables, delete
 * (ADR-052: nothing is removed instead of rebuilt). One click deep, behind the three dots of its card or row. A program
 * shared for reading has no menu: every item is the owner's.
 *
 * The menu is a disclosure of buttons, not an ARIA `menu`: Tab moves through it, Escape closes it and gives the focus
 * back, and a click outside closes it.
 */
export interface RowActionHandlers {
  onInvite: () => void;
  onDuplicate: () => void;
  onExport: () => void;
  onDelete: () => void;
}

export default function WorkspaceRowActions({ id, name, handlers }: { id: string; name: string; handlers: RowActionHandlers }) {
  const [open, setOpen] = useState(false);
  // Placed against the viewport, under the button: no card or row can clip it, and it moves with the page.
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);
  const wrap = useRef<HTMLSpanElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLSpanElement>(null);
  const panelId = useId();
  // Under the button when the panel fits there, else above it. A fixed panel cannot be scrolled to: opened from a row
  // near the foot of the screen it hung "Delete…" below the edge, out of reach (CI 38051799180).
  const place = useCallback(() => {
    const box = toggleRef.current?.getBoundingClientRect();
    if (!box) return;
    const height = panelRef.current?.offsetHeight ?? 0;
    const below = box.bottom + 4;
    const top = below + height <= window.innerHeight - 8 ? below : Math.max(8, box.top - 4 - height);
    setAt({ top, right: Math.max(8, window.innerWidth - box.right) });
  }, []);
  // Measured once the panel is in the page, before it is painted.
  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    const onDown = (event: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(event.target as Node)) setOpen(false);
    };
    // Follow the button when the page scrolls or resizes, rather than closing on the first scroll event: focus moves
    // and smooth scrolling fire them.
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, place]);

  const run = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  return (
    <span ref={wrap} data-workspace-row-actions={id}>
      <MenuButton
        ref={toggleRef}
        label={`${wt('myWorkspace.moreActions')} ${name}`}
        open={open}
        controls={panelId}
        onClick={() => {
          place();
          setOpen((v) => !v);
        }}
        data-workspace-more={id}
      />
      {open ? (
        <MenuPanel ref={panelRef} id={panelId} at={at} data-workspace-more-panel={id}>
          <MenuItem icon={<UserPlus size={17} aria-hidden={true} />} onClick={run(handlers.onInvite)} data-invite-open="">
            {wt('myWorkspace.invite')}
          </MenuItem>
          <MenuItem icon={<Copy size={17} aria-hidden={true} />} onClick={run(handlers.onDuplicate)} data-workspace-duplicate={id}>
            {wt('myWorkspace.duplicate')}
          </MenuItem>
          <MenuItem icon={<FileJson size={17} aria-hidden={true} />} onClick={run(handlers.onExport)} data-workspace-export={id}>
            {wt('myWorkspace.exportJson')}
          </MenuItem>
          <MenuItem icon={<FolderOpen size={17} aria-hidden={true} />} href={`/project/${encodeURIComponent(id)}/delivery`} onClick={() => setOpen(false)}>
            {wt('myWorkspace.deliverables')}
          </MenuItem>
          <MenuItem danger icon={<Trash2 size={17} aria-hidden={true} />} onClick={run(handlers.onDelete)} data-workspace-delete={id}>
            {wt('myWorkspace.delete')}
          </MenuItem>
        </MenuPanel>
      ) : null}
    </span>
  );
}
