'use client';

import React, { useMemo, useState } from 'react';
import { architectDecisions, ruleBoard, type DesignWay } from '@/lib/design-view';
import type { WorkspaceView } from '@/lib/workspace-model';
import DesignBusiness from './DesignBusiness';
import DesignIt from './DesignIt';
import DesignManagement from './DesignManagement';
import type { DesignScreen } from './design-screen';

/**
 * Design, release 3.9.3 (`DESIGN.md` §2.13): one tool, three views of the same design.
 *
 *   Business     What changes?            the rules to answer, old way beside new way, what changes for the people
 *   IT           What is it built from?   the parts of the target, objects old to new, decisions for an architect
 *   Management   Can we go ahead?         what is open, what the target means, what is won and lost
 *
 * Pure: everything arrives as `screen`; the product page and the demo fill it. The way the reader looks at (rebuild,
 * SAP standard, keep, retire) lives here, so it holds across the views; it is never stored.
 */
export default function DesignView({ view, screen }: { view: WorkspaceView; screen: DesignScreen }) {
  const [picked, setPicked] = useState<DesignWay | null>(null);
  const way: DesignWay = picked ?? (screen.decision.case === 'none' ? 'rebuild' : screen.decision.case);
  const board = useMemo(() => ruleBoard(screen.rules.explanation, screen.rules.entries), [screen.rules.explanation, screen.rules.entries]);
  const decisions = useMemo(() => (screen.reading ? architectDecisions(screen.reading) : []), [screen.reading]);
  const ctx = { screen, way, setWay: (w: DesignWay) => setPicked(w) };
  return (
    <div data-design-view={view} data-design-case={screen.decision.case} data-design-way={way}>
      {view === 'it' ? <DesignIt ctx={ctx} board={board} decisions={decisions} /> : view === 'management' ? <DesignManagement ctx={ctx} board={board} decisions={decisions} /> : <DesignBusiness ctx={ctx} board={board} />}
    </div>
  );
}
