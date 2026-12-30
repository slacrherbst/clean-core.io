import React from 'react';
import DemoGuide from '@/components/demo/DemoGuide';
import DemoNote from '@/components/demo/DemoNote';
import { demoGuideFacts } from '@/lib/demo-guide-facts';

/** Every page of the demo: the page itself, what a demo is, and the guide at the foot of the window (ADR-154). */
export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <DemoNote />
      <DemoGuide facts={demoGuideFacts()} />
    </>
  );
}
