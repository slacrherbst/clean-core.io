import React from 'react';
import DemoAbout from '@/components/demo/DemoAbout';
import { DEMO_STRIP_NOTICE, DEMO_UNSIGNED_NOTICE } from '@/lib/demo-marks';

/** At the foot of every page of the demo: fictitious code, nothing kept, nothing signed. The head says "Demo". */
export default function DemoNote() {
  return (
    <aside className="u3 u3-demo-note cc-no-print" data-testid="demo-strip" aria-label="About this example">
      <p className="m-0">
        <span data-testid="demo-notice">{DEMO_STRIP_NOTICE}</span> <span data-testid="demo-unsigned">{DEMO_UNSIGNED_NOTICE}</span>
      </p>
      <DemoAbout />
    </aside>
  );
}
